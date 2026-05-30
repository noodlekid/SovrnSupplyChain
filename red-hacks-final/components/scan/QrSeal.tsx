"use client";

import { useEffect, useMemo } from "react";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from "motion/react";

import { cn } from "@/lib/utils";

interface QrSealProps {
  scanning?: boolean;
  className?: string;
}

interface MatrixCellProps {
  scanProgress: MotionValue<number>;
  rowFraction: number;
  reduced: boolean;
  intensity: number;
}

const GRID_SIZE = 13;
const FINDER_SIZE = 7;

// How wide (in normalized grid height) the beam's glow band reaches.
const BEAM_BAND = 0.18;

const SCAN_EASE = [0.45, 0, 0.55, 1] as const;
const DRAW_EASE = [0.4, 0, 0.2, 1] as const;

const IDLE_COLOR = "#e2e8f0";
const HOT_COLOR = "#ef4444";

type CellMatrix = boolean[][];

// Deterministic seedable PRNG so the matrix is stable across renders / SSR.
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// True when (row, col) sits inside one of the three QR finder-pattern blocks.
function finderOrigin(row: number, col: number): [number, number] | null {
  const last = GRID_SIZE - FINDER_SIZE;
  if (row < FINDER_SIZE && col < FINDER_SIZE) return [0, 0];
  if (row < FINDER_SIZE && col >= last) return [0, last];
  if (row >= last && col < FINDER_SIZE) return [last, 0];
  return null;
}

// Replicates a QR finder eye: filled outer ring + filled 3x3 core.
function finderCell(localRow: number, localCol: number): boolean {
  const onBorder =
    localRow === 0 ||
    localRow === FINDER_SIZE - 1 ||
    localCol === 0 ||
    localCol === FINDER_SIZE - 1;
  const inCore = localRow >= 2 && localRow <= 4 && localCol >= 2 && localCol <= 4;
  return onBorder || inCore;
}

function buildMatrix(): CellMatrix {
  const random = mulberry32(0xc0ffee);
  const matrix: CellMatrix = [];

  for (let row = 0; row < GRID_SIZE; row++) {
    const cells: boolean[] = [];
    for (let col = 0; col < GRID_SIZE; col++) {
      const origin = finderOrigin(row, col);
      if (origin) {
        cells.push(finderCell(row - origin[0], col - origin[1]));
      } else {
        cells.push(random() > 0.52);
      }
    }
    matrix.push(cells);
  }

  return matrix;
}

// A single filled QR module that reacts to the passing scan beam: it warms to
// the brand color, brightens, and lifts as the beam crosses its row, settling
// back to a muted resting state once the beam moves on.
function MatrixCell({
  scanProgress,
  rowFraction,
  reduced,
  intensity,
}: Readonly<MatrixCellProps>) {
  const proximity = useTransform(scanProgress, (p) => {
    const distance = Math.abs(p - rowFraction);
    if (distance >= BEAM_BAND) return 0;
    const eased = 1 - distance / BEAM_BAND;
    return eased * eased;
  });

  const opacity = useTransform(proximity, [0, 1], [0.5, 1]);
  const scale = useTransform(proximity, [0, 1], [1, 1 + 0.22 * intensity]);
  const backgroundColor = useTransform(proximity, [0, 1], [IDLE_COLOR, HOT_COLOR]);
  const boxShadow = useTransform(
    proximity,
    [0, 1],
    ["0 0 0 rgba(239,68,68,0)", `0 0 ${6 + 6 * intensity}px rgba(239,68,68,0.9)`],
  );

  if (reduced) {
    return <span className="rounded-[1px] bg-text-secondary" />;
  }

  return (
    <motion.span
      className="rounded-[1px] will-change-transform"
      style={{ opacity, scale, backgroundColor, boxShadow }}
    />
  );
}

export function QrSeal({ scanning = false, className }: Readonly<QrSealProps>) {
  const prefersReducedMotion = useReducedMotion();
  const matrix = useMemo(buildMatrix, []);
  const reduced = Boolean(prefersReducedMotion);
  const intensity = scanning ? 1 : 0.6;

  // Single source of truth: normalized vertical position of the scan beam
  // (0 = top of the matrix, 1 = bottom). Every reactive layer derives from it.
  const scanProgress = useMotionValue(reduced ? 0.5 : 0);

  useEffect(() => {
    if (reduced) {
      scanProgress.set(0.5);
      return;
    }

    const controls = animate(scanProgress, [0, 1, 0], {
      duration: scanning ? 1.7 : 3.1,
      ease: SCAN_EASE,
      times: [0, 0.46, 1],
      repeat: Infinity,
      repeatDelay: 0.18,
    });

    return () => controls.stop();
  }, [reduced, scanning, scanProgress]);

  const beamY = useTransform(scanProgress, [0, 1], ["0%", "100%"]);
  // The lock-on accent flashes when the beam is parked at either extreme.
  const lockGlow = useTransform(scanProgress, (p) => {
    const edge = Math.min(p, 1 - p);
    return edge > 0.08 ? 0 : 1 - edge / 0.08;
  });
  const lockOpacity = useTransform(lockGlow, [0, 1], [0, 0.7]);
  const lockScale = useTransform(lockGlow, [0, 1], [0.96, 1.06]);

  return (
    <div className={cn("relative aspect-square w-full", className)}>
      {/* Breathing depth field behind the seal */}
      <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_center,rgba(239,68,68,0.12),transparent_62%)]" />

      {/* Slow counter-rotating dashed calibration ring */}
      <motion.div
        aria-hidden
        className="absolute inset-[9%] rounded-full border border-dashed border-white/10"
        animate={reduced ? undefined : { rotate: 360 }}
        transition={{ duration: 26, ease: "linear", repeat: Infinity }}
      />

      {/* Breathing rings */}
      <motion.div
        aria-hidden
        className="absolute inset-[6%] rounded-full border border-white/10"
        animate={
          reduced ? undefined : { scale: [1, 1.04, 1], opacity: [0.45, 0.85, 0.45] }
        }
        transition={{ duration: 2.4, ease: "easeInOut", repeat: Infinity }}
      />
      <motion.div
        aria-hidden
        className={cn(
          "absolute inset-[2%] rounded-full border",
          scanning ? "border-brand/50" : "border-white/[0.06]",
        )}
        animate={
          reduced ? undefined : { opacity: scanning ? [0.4, 1, 0.4] : [0.3, 0.55, 0.3] }
        }
        transition={{
          duration: scanning ? 1.1 : 2.4,
          ease: "easeInOut",
          repeat: Infinity,
        }}
      />

      {/* Lock-on accent: pulses as the beam parks at the top/bottom of a pass */}
      {reduced ? null : (
        <motion.div
          aria-hidden
          className="absolute inset-[14%] rounded-full border border-brand/70"
          style={{
            opacity: lockOpacity,
            scale: lockScale,
            boxShadow: "0 0 24px rgba(239,68,68,0.35)",
          }}
        />
      )}

      {/* Reticle: four corner brackets framing the matrix */}
      <Reticle reduced={reduced} scanning={scanning} />

      {/* Matrix + scan beam */}
      <div className="absolute inset-[24%] overflow-hidden rounded-[2px]">
        <motion.div
          className="grid h-full w-full gap-[3px]"
          style={{ gridTemplateColumns: `repeat(${GRID_SIZE}, minmax(0, 1fr))` }}
          initial={reduced ? false : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, ease: DRAW_EASE }}
        >
          {matrix.map((cellRow, rowIndex) =>
            cellRow.map((filled, colIndex) => {
              if (!filled) {
                return (
                  <span
                    key={`cell-${rowIndex}-${colIndex}`}
                    className="rounded-[1px] bg-transparent"
                  />
                );
              }
              return (
                <MatrixCell
                  key={`cell-${rowIndex}-${colIndex}`}
                  scanProgress={scanProgress}
                  rowFraction={rowIndex / (GRID_SIZE - 1)}
                  reduced={reduced}
                  intensity={intensity}
                />
              );
            }),
          )}
        </motion.div>

        {/* Sweeping scan beam: a soft glow band centered on a crisp line */}
        <motion.div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-full"
          style={reduced ? { y: "50%" } : { y: beamY }}
        >
          <div className="absolute inset-x-0 top-0 -translate-y-1/2">
            <span className="block h-12 w-full bg-[radial-gradient(ellipse_at_center,rgba(239,68,68,0.32),transparent_72%)]" />
            <span className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 bg-gradient-to-r from-transparent via-brand to-transparent shadow-[0_0_16px_3px_rgba(239,68,68,0.85)]" />
          </div>
        </motion.div>
      </div>
    </div>
  );
}

interface ReticleProps {
  reduced: boolean;
  scanning: boolean;
}

const RETICLE_CORNERS = [
  "left-0 top-0 border-l-2 border-t-2 rounded-tl-md",
  "right-0 top-0 border-r-2 border-t-2 rounded-tr-md",
  "left-0 bottom-0 border-l-2 border-b-2 rounded-bl-md",
  "right-0 bottom-0 border-r-2 border-b-2 rounded-br-md",
] as const;

function Reticle({ reduced, scanning }: Readonly<ReticleProps>) {
  return (
    <div aria-hidden className="absolute inset-[19%]">
      {RETICLE_CORNERS.map((corner, index) => (
        <motion.span
          key={corner}
          className={cn(
            "absolute size-5 border-brand/80 sm:size-6",
            corner,
          )}
          initial={reduced ? false : { opacity: 0, scale: 0.6 }}
          animate={
            reduced
              ? { opacity: 0.8 }
              : { opacity: scanning ? [0.55, 1, 0.55] : [0.4, 0.7, 0.4], scale: 1 }
          }
          transition={{
            opacity: {
              duration: scanning ? 1.6 : 2.6,
              ease: "easeInOut",
              repeat: Infinity,
            },
            scale: { duration: 0.5, ease: DRAW_EASE, delay: index * 0.06 },
          }}
        />
      ))}
    </div>
  );
}

export default QrSeal;
