"use client"

import { useEffect, useRef } from "react"
import createGlobe, { type COBEOptions } from "cobe"

import type { FinalAssembly, SupplierPart } from "@/lib/purchaser/types"
import {
  arcPoints,
  focusAngles,
  projectGeo,
  projectVec3,
  shortestAngleDelta,
} from "@/lib/purchaser/globe-projection"

// Camera behaviour requested by the workflow orchestrator.
export type GlobeFocusMode = "whole" | "part" | "assembly"

type SupplierGlobeProps = {
  parts: SupplierPart[]
  finalAssembly: FinalAssembly
  // Markers are revealed one-by-one — never shown before the signature step passes.
  revealedPartIds: string[]
  activePartId: string | null
  showFinalAssembly: boolean
  focusMode: GlobeFocusMode
  // Fired once when the camera has finished flying to the given part.
  onFocusSettled?: (partId: string) => void
  className?: string
}

// Tunable so the overlay sphere radius matches cobe's rendered globe.
const GLOBE_RADIUS_SCALE = 0.92
const CYAN: [number, number, number] = [34, 211, 238]

// Base cobe config — dark, premium defense-dashboard look.
// NOTE: markers are intentionally empty; supplier markers are drawn on the
// overlay so we control the cyan glow / blink and tooltips.
const GLOBE_CONFIG: Omit<COBEOptions, "onRender" | "width" | "height"> = {
  devicePixelRatio: 2,
  phi: 0,
  theta: 0.18,
  dark: 1,
  diffuse: 1.1,
  mapSamples: 16000,
  mapBrightness: 5,
  baseColor: [0.26, 0.28, 0.33],
  markerColor: [0.133, 0.827, 0.933],
  glowColor: [0.06, 0.07, 0.1],
  markers: [],
}

export function SupplierGlobe({
  parts,
  finalAssembly,
  revealedPartIds,
  activePartId,
  showFinalAssembly,
  focusMode,
  onFocusSettled,
  className,
}: SupplierGlobeProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const baseCanvasRef = useRef<HTMLCanvasElement>(null)
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null)

  // Live render state, mutated by onRender without triggering React re-renders.
  const phiRef = useRef(0)
  const thetaRef = useRef(0.18)
  const sizeRef = useRef(0)

  // Tracks which active part the camera has already reported as settled, so the
  // onFocusSettled callback fires exactly once per fly-to.
  const settledForRef = useRef<string | null>(null)
  // Latest callback, read by the render loop without re-subscribing.
  const onSettledRef = useRef(onFocusSettled)
  useEffect(() => {
    onSettledRef.current = onFocusSettled
  }, [onFocusSettled])

  // Latest props snapshot for the render loop to read each frame.
  const liveRef = useRef({
    parts,
    finalAssembly,
    revealedPartIds,
    activePartId,
    showFinalAssembly,
    focusMode,
  })

  useEffect(() => {
    liveRef.current = {
      parts,
      finalAssembly,
      revealedPartIds,
      activePartId,
      showFinalAssembly,
      focusMode,
    }
    // A new (or cleared) active part should be allowed to fire settled again.
    if (settledForRef.current !== activePartId) {
      settledForRef.current = null
    }
  }, [parts, finalAssembly, revealedPartIds, activePartId, showFinalAssembly, focusMode])

  useEffect(() => {
    const container = containerRef.current
    const baseCanvas = baseCanvasRef.current
    const overlay = overlayCanvasRef.current
    if (!container || !baseCanvas || !overlay) return

    const overlayCtx = overlay.getContext("2d")
    if (!overlayCtx) return

    let width = 0
    const onResize = () => {
      width = container.offsetWidth
      sizeRef.current = width
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      overlay.width = width * dpr
      overlay.height = width * dpr
      overlay.style.width = `${width}px`
      overlay.style.height = `${width}px`
      overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    window.addEventListener("resize", onResize)
    onResize()

    const drawMarker = (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      depth: number,
      pulse: number,
      active: boolean,
    ) => {
      const front = Math.max(0.2, depth) // fade markers near the horizon
      const baseR = active ? 6 : 4
      const glowR = (active ? 26 : 16) * (0.85 + pulse * 0.4)
      const [r, g, b] = CYAN

      const grad = ctx.createRadialGradient(x, y, 0, x, y, glowR)
      grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.55 * front})`)
      grad.addColorStop(0.4, `rgba(${r}, ${g}, ${b}, ${0.22 * front})`)
      grad.addColorStop(1, "rgba(34, 211, 238, 0)")
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(x, y, glowR, 0, Math.PI * 2)
      ctx.fill()

      // Solid core.
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${front})`
      ctx.beginPath()
      ctx.arc(x, y, baseR, 0, Math.PI * 2)
      ctx.fill()

      // Bright center.
      ctx.fillStyle = `rgba(200, 245, 255, ${front})`
      ctx.beginPath()
      ctx.arc(x, y, baseR * 0.4, 0, Math.PI * 2)
      ctx.fill()

      if (active) {
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(1 - pulse) * 0.7})`
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.arc(x, y, 6 + pulse * 22, 0, Math.PI * 2)
        ctx.stroke()
      }
    }

    const drawAssemblyMarker = (ctx: CanvasRenderingContext2D, x: number, y: number, depth: number) => {
      const front = Math.max(0.2, depth)
      const grad = ctx.createRadialGradient(x, y, 0, x, y, 22)
      grad.addColorStop(0, `rgba(255, 255, 255, ${0.5 * front})`)
      grad.addColorStop(1, "rgba(255,255,255,0)")
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(x, y, 22, 0, Math.PI * 2)
      ctx.fill()

      // Diamond core for the final assembly hub.
      ctx.fillStyle = `rgba(255, 255, 255, ${front})`
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(Math.PI / 4)
      ctx.fillRect(-4, -4, 8, 8)
      ctx.restore()
    }

    const drawLabel = (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      lines: { text: string; muted?: boolean }[],
    ) => {
      ctx.font = "600 12px ui-sans-serif, system-ui, sans-serif"
      let maxW = 0
      for (const l of lines) maxW = Math.max(maxW, ctx.measureText(l.text).width)
      const padX = 10
      const padY = 8
      const lineH = 16
      const boxW = maxW + padX * 2
      const boxH = lines.length * lineH + padY * 2 - 2
      const w = sizeRef.current
      // Flip the label to the left if it would overflow the right edge.
      const flip = x + 18 + boxW > w
      const bx = flip ? x - 18 - boxW : x + 18
      const by = Math.min(Math.max(y - boxH / 2, 4), w - boxH - 4)

      ctx.fillStyle = "rgba(10, 11, 13, 0.82)"
      ctx.strokeStyle = "rgba(255,255,255,0.14)"
      ctx.lineWidth = 1
      const r = 8
      ctx.beginPath()
      ctx.moveTo(bx + r, by)
      ctx.arcTo(bx + boxW, by, bx + boxW, by + boxH, r)
      ctx.arcTo(bx + boxW, by + boxH, bx, by + boxH, r)
      ctx.arcTo(bx, by + boxH, bx, by, r)
      ctx.arcTo(bx, by, bx + boxW, by, r)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()

      // Connector line from marker to label box.
      ctx.strokeStyle = "rgba(34, 211, 238, 0.5)"
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(flip ? bx + boxW : bx, y)
      ctx.stroke()

      lines.forEach((l, i) => {
        ctx.fillStyle = l.muted ? "rgba(180,184,190,0.85)" : "rgba(245,246,248,0.98)"
        ctx.font = l.muted
          ? "400 11px ui-sans-serif, system-ui, sans-serif"
          : "600 12px ui-sans-serif, system-ui, sans-serif"
        ctx.fillText(l.text, bx + padX, by + padY + lineH * i + 11)
      })
    }

    const drawArc = (
      ctx: CanvasRenderingContext2D,
      from: SupplierPart,
      to: FinalAssembly,
      now: number,
      active: boolean,
      cx: number,
      radius: number,
    ) => {
      const pts = arcPoints(from.lat, from.lng, to.lat, to.lng, 50)
      const projected = pts.map((p) =>
        projectVec3(p, phiRef.current, thetaRef.current, cx, cx, radius),
      )
      ctx.lineWidth = active ? 2 : 1.1
      for (let i = 0; i < projected.length - 1; i++) {
        const a = projected[i]
        const b = projected[i + 1]
        if (a.z <= 0 || b.z <= 0) continue
        const alpha = (active ? 0.6 : 0.28) * Math.max(0.25, (a.z + b.z) / 2)
        ctx.strokeStyle = `rgba(34, 211, 238, ${alpha})`
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        ctx.stroke()
      }
      // Travelling pulse along the arc.
      const t = (now / 1400) % 1
      const idx = Math.floor(t * (projected.length - 1))
      const p = projected[idx]
      if (p && p.z > 0) {
        ctx.fillStyle = `rgba(200, 245, 255, ${active ? 0.95 : 0.6})`
        ctx.beginPath()
        ctx.arc(p.x, p.y, active ? 2.6 : 1.8, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    const renderOverlay = (now: number) => {
      const w = sizeRef.current
      if (!w) return
      const cx = w / 2
      const radius = (w / 2) * GLOBE_RADIUS_SCALE
      const ctx = overlayCtx
      ctx.clearRect(0, 0, w, w)

      const {
        parts: livParts,
        finalAssembly: livAssembly,
        revealedPartIds: livRevealed,
        activePartId: livActive,
        showFinalAssembly: livShowAssembly,
      } = liveRef.current

      const revealed = livParts.filter((p) => livRevealed.includes(p.id))
      const pulse = (Math.sin(now / 320) + 1) / 2

      // Arcs first (behind markers).
      if (livShowAssembly) {
        for (const part of revealed) {
          drawArc(ctx, part, livAssembly, now, part.id === livActive, cx, radius)
        }
      }

      // Final assembly hub marker.
      if (livShowAssembly) {
        const ap = projectGeo(livAssembly.lat, livAssembly.lng, phiRef.current, thetaRef.current, cx, cx, radius)
        if (ap.visible) drawAssemblyMarker(ctx, ap.x, ap.y, ap.z)
      }

      // Supplier markers + active label.
      let activeProjection: { x: number; y: number; part: SupplierPart } | null = null
      for (const part of revealed) {
        const p = projectGeo(part.lat, part.lng, phiRef.current, thetaRef.current, cx, cx, radius)
        if (!p.visible) continue
        const isActive = part.id === livActive
        drawMarker(ctx, p.x, p.y, p.z, pulse, isActive)
        if (isActive) activeProjection = { x: p.x, y: p.y, part }
      }

      if (activeProjection) {
        const { part } = activeProjection
        drawLabel(ctx, activeProjection.x, activeProjection.y, [
          { text: part.partName },
          { text: part.supplierName, muted: true },
          { text: `${part.city}, ${part.country}`, muted: true },
        ])
      }
    }

    // Camera fly-to logic, run every frame inside cobe's render loop.
    const stepCamera = () => {
      const { focusMode: mode, parts: livParts, finalAssembly: livAssembly, activePartId: livActive } =
        liveRef.current

      if (mode === "whole") {
        phiRef.current += 0.0024
        thetaRef.current += (0.2 - thetaRef.current) * 0.06
        return
      }

      let target: { lat: number; lng: number } | null = null
      if (mode === "assembly") {
        target = { lat: livAssembly.lat, lng: livAssembly.lng }
      } else if (mode === "part" && livActive) {
        const part = livParts.find((p) => p.id === livActive)
        if (part) target = { lat: part.lat, lng: part.lng }
      }
      if (!target) {
        phiRef.current += 0.0024
        return
      }
      const { phi, theta } = focusAngles(target.lat, target.lng)
      const clampedTheta = Math.max(-1.0, Math.min(1.0, theta))
      phiRef.current += shortestAngleDelta(phiRef.current, phi) * 0.1
      thetaRef.current += (clampedTheta - thetaRef.current) * 0.1

      // Once the camera has converged on the active part, signal the workflow
      // exactly once so the marker is revealed in sync with the fly-to.
      if (mode === "part" && livActive) {
        const dPhi = Math.abs(shortestAngleDelta(phiRef.current, phi))
        const dTheta = Math.abs(clampedTheta - thetaRef.current)
        if (dPhi < 0.02 && dTheta < 0.02 && settledForRef.current !== livActive) {
          settledForRef.current = livActive
          onSettledRef.current?.(livActive)
        }
      }
    }

    const globe = createGlobe(baseCanvas, {
      ...GLOBE_CONFIG,
      width: width * 2,
      height: width * 2,
      onRender: (state) => {
        stepCamera()
        state.phi = phiRef.current
        state.theta = thetaRef.current
        state.width = width * 2
        state.height = width * 2
        renderOverlay(performance.now())
      },
    })

    requestAnimationFrame(() => {
      baseCanvas.style.opacity = "1"
    })

    return () => {
      globe.destroy()
      window.removeEventListener("resize", onResize)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div ref={containerRef} className={className} style={{ position: "relative", aspectRatio: "1 / 1" }}>
      <canvas
        ref={baseCanvasRef}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          opacity: 0,
          transition: "opacity 0.8s ease",
          contain: "layout paint size",
        }}
      />
      <canvas
        ref={overlayCanvasRef}
        style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      />
    </div>
  )
}
