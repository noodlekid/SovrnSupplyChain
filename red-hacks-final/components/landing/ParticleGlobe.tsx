"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

interface ParticleGlobeProps {
  className?: string;
}

const PARTICLE_COUNT = 24000;
const SPHERE_RADIUS = 2.2;
const RING_COUNT = 6;
// Candidate dots tested against the land mask; ~LAND_FRACTION of these survive.
const CANDIDATE_COUNT = 65000;
const LAND_FRACTION = 0.29;
const MARKER_COUNT = 6;
const MAP_URL = "https://unpkg.com/three-globe/example/img/earth-dark.jpg";

function fibonacciSphere(samples: number, radius: number): Float32Array {
  const positions = new Float32Array(samples * 3);
  const phi = Math.PI * (Math.sqrt(5) - 1);

  for (let i = 0; i < samples; i++) {
    const y = 1 - (i / (samples - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const theta = phi * i;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;

    positions[i * 3] = x * radius;
    positions[i * 3 + 1] = y * radius;
    positions[i * 3 + 2] = z * radius;
  }

  return positions;
}

function createGreatCircle(
  radius: number,
  segments: number,
  tilt: THREE.Euler,
): THREE.LineLoop {
  const positions = new Float32Array(segments * 3);
  for (let i = 0; i < segments; i++) {
    const t = (i / segments) * Math.PI * 2;
    positions[i * 3] = Math.cos(t) * radius;
    positions[i * 3 + 1] = 0;
    positions[i * 3 + 2] = Math.sin(t) * radius;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));

  const material = new THREE.LineBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.18,
  });

  const ring = new THREE.LineLoop(geometry, material);
  ring.rotation.copy(tilt);
  return ring;
}

function createNodeMarker(position: THREE.Vector3): THREE.Group {
  const group = new THREE.Group();

  const coreGeometry = new THREE.SphereGeometry(0.04, 16, 16);
  const coreMaterial = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 1,
  });
  const core = new THREE.Mesh(coreGeometry, coreMaterial);
  group.add(core);

  const haloGeometry = new THREE.SphereGeometry(0.1, 16, 16);
  const haloMaterial = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
  });
  const halo = new THREE.Mesh(haloGeometry, haloMaterial);
  group.add(halo);

  group.position.copy(position);
  return group;
}

// Projects a sphere point to equirectangular UV coordinates.
function sphereToUv(
  x: number,
  y: number,
  z: number,
  radius: number,
): [number, number] {
  const lat = Math.asin(y / radius);
  const lon = Math.atan2(z, x);
  const u = (lon + Math.PI) / (2 * Math.PI);
  const v = (Math.PI / 2 - lat) / Math.PI;
  return [u, v];
}

// Samples an equirectangular Earth image and keeps only dots that fall on land,
// using an area-weighted brightness threshold so continents read clearly.
function landPositionsFromImage(
  image: HTMLImageElement,
  candidates: number,
  radius: number,
): Float32Array {
  const width = 512;
  const height = 256;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D context unavailable");
  ctx.drawImage(image, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);

  const brightnessAt = (u: number, v: number): number => {
    const px = Math.min(width - 1, Math.max(0, Math.floor(u * width)));
    const py = Math.min(height - 1, Math.max(0, Math.floor(v * height)));
    const i = (py * width + px) * 4;
    return (data[i] + data[i + 1] + data[i + 2]) / 3;
  };

  const sampleCount = 8000;
  const samplePositions = fibonacciSphere(sampleCount, radius);
  const brightnessSamples = new Array<number>(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    const [u, v] = sphereToUv(
      samplePositions[i * 3],
      samplePositions[i * 3 + 1],
      samplePositions[i * 3 + 2],
      radius,
    );
    brightnessSamples[i] = brightnessAt(u, v);
  }
  brightnessSamples.sort((a, b) => a - b);
  const thresholdIndex = Math.floor((1 - LAND_FRACTION) * sampleCount);
  const threshold = Math.max(10, brightnessSamples[thresholdIndex]);

  const candidatePositions = fibonacciSphere(candidates, radius);
  const kept: number[] = [];
  for (let i = 0; i < candidates; i++) {
    const x = candidatePositions[i * 3];
    const y = candidatePositions[i * 3 + 1];
    const z = candidatePositions[i * 3 + 2];
    const [u, v] = sphereToUv(x, y, z, radius);
    if (brightnessAt(u, v) >= threshold) {
      kept.push(x, y, z);
    }
  }
  if (kept.length === 0) throw new Error("No land sampled from map");
  return new Float32Array(kept);
}

export function ParticleGlobe({ className }: ParticleGlobeProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      45,
      container.clientWidth / container.clientHeight,
      0.1,
      1000,
    );
    camera.position.set(0, 0, 6.5);
    camera.lookAt(0, 0, 0);

    const globeGroup = new THREE.Group();
    scene.add(globeGroup);

    const particleMaterial = new THREE.PointsMaterial({
      color: 0xef4444,
      size: 0.013,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    let particleGeometry: THREE.BufferGeometry | null = null;
    let particles: THREE.Points | null = null;
    const nodeMarkers: THREE.Group[] = [];

    const rings: THREE.LineLoop[] = [];
    for (let i = 0; i < RING_COUNT; i++) {
      const tilt = new THREE.Euler(
        (i / RING_COUNT) * Math.PI * 0.9 - 0.4,
        (i / RING_COUNT) * Math.PI * 0.6,
        (i / RING_COUNT) * Math.PI * 0.3,
      );
      const ringRadius = SPHERE_RADIUS * (1.02 + i * 0.06);
      const ring = createGreatCircle(ringRadius, 256, tilt);
      rings.push(ring);
      globeGroup.add(ring);
    }

    function buildGlobe(positions: Float32Array) {
      particleGeometry = new THREE.BufferGeometry();
      particleGeometry.setAttribute(
        "position",
        new THREE.BufferAttribute(positions, 3),
      );
      particles = new THREE.Points(particleGeometry, particleMaterial);
      globeGroup.add(particles);

      const count = positions.length / 3;
      if (count === 0) return;

      const markerCount = Math.min(MARKER_COUNT, count);
      const used = new Set<number>();
      while (nodeMarkers.length < markerCount) {
        const idx = Math.floor(Math.random() * count);
        if (used.has(idx)) continue;
        used.add(idx);
        const marker = createNodeMarker(
          new THREE.Vector3(
            positions[idx * 3],
            positions[idx * 3 + 1],
            positions[idx * 3 + 2],
          ),
        );
        globeGroup.add(marker);
        nodeMarkers.push(marker);
      }
    }

    const mapImage = new Image();
    mapImage.crossOrigin = "anonymous";
    mapImage.onload = () => {
      try {
        buildGlobe(
          landPositionsFromImage(mapImage, CANDIDATE_COUNT, SPHERE_RADIUS),
        );
      } catch {
        buildGlobe(fibonacciSphere(PARTICLE_COUNT, SPHERE_RADIUS));
      }
    };
    mapImage.onerror = () => {
      buildGlobe(fibonacciSphere(PARTICLE_COUNT, SPHERE_RADIUS));
    };
    mapImage.src = MAP_URL;

    const pointer = { x: 0, y: 0 };
    const target = { x: 0, y: 0 };

    function handlePointerMove(event: PointerEvent) {
      const rect = container!.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
    }
    window.addEventListener("pointermove", handlePointerMove, { passive: true });

    function applyLayoutOffset() {
      const isWide = container!.clientWidth >= 1024;
      globeGroup.position.x = isWide ? 1.6 : 0;
      globeGroup.position.y = isWide ? 0 : -0.4;
    }
    applyLayoutOffset();

    function handleResize() {
      if (!container) return;
      const width = container.clientWidth;
      const height = container.clientHeight;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      applyLayoutOffset();
    }
    window.addEventListener("resize", handleResize);

    const startTime = performance.now();
    let frameId = 0;

    function animate() {
      const elapsed = (performance.now() - startTime) / 1000;

      if (!prefersReducedMotion) {
        globeGroup.rotation.y += 0.0015;
        globeGroup.rotation.x = Math.sin(elapsed * 0.12) * 0.05;

        target.x += (pointer.x * 0.12 - target.x) * 0.04;
        target.y += (pointer.y * 0.08 - target.y) * 0.04;
        globeGroup.rotation.y += target.x * 0.0015;
        globeGroup.rotation.x += target.y * 0.0015;

        const breathe = 0.7 + Math.sin(elapsed * (Math.PI / 1)) * 0.08;
        particleMaterial.opacity = breathe;

        nodeMarkers.forEach((marker, idx) => {
          const phase = elapsed * 1.4 + idx * 1.7;
          const scale = 1 + Math.sin(phase) * 0.18;
          marker.scale.setScalar(scale);
        });
      }

      renderer.render(scene, camera);
      frameId = requestAnimationFrame(animate);
    }
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("pointermove", handlePointerMove);

      if (particleGeometry) particleGeometry.dispose();
      particleMaterial.dispose();

      rings.forEach((ring) => {
        ring.geometry.dispose();
        (ring.material as THREE.Material).dispose();
      });

      nodeMarkers.forEach((marker) => {
        marker.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            (obj.material as THREE.Material).dispose();
          }
        });
      });

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden
      className={className}
      style={{ position: "absolute", inset: 0 }}
    />
  );
}

export default ParticleGlobe;
