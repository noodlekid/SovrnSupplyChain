"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Loader2, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { useCamera } from "@/hooks/use-camera";
import {
  TAMPERED_PRODUCT_ID,
  VERIFIED_PRODUCT_ID,
} from "@/lib/purchaser/seal-demo-data";
import { QrSeal } from "./QrSeal";

const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0 },
};

// How long the camera stays open before we simulate a successful QR capture.
const CAPTURE_DELAY_MS = 2600;

// DEMO ONLY: which sample the simulated scan resolves to. Remove once a real QR
// decode supplies the scanned product attestation id.
type DemoSample = "verified" | "tampered";

export function SupplierScanExperience() {
  const router = useRouter();
  const { setVideoRef, isActive, error, start, stop } = useCamera();
  const [capturing, setCapturing] = useState(false);
  const [sample, setSample] = useState<DemoSample>("verified");
  const hasCapturedRef = useRef(false);

  const selectedProductId =
    sample === "tampered" ? TAMPERED_PRODUCT_ID : VERIFIED_PRODUCT_ID;

  // Once the camera is live, simulate reading the seal and route into the
  // verification flow. (For the real build, replace the timeout with an actual
  // QR decode callback that yields the scanned product attestation id.)
  useEffect(() => {
    if (!isActive) {
      setCapturing(false);
      return;
    }

    setCapturing(true);
    hasCapturedRef.current = false;
    const timeout = setTimeout(() => {
      hasCapturedRef.current = true;
      stop();
      router.push(`/verify/${selectedProductId}`);
    }, CAPTURE_DELAY_MS);

    return () => clearTimeout(timeout);
  }, [isActive, router, stop, selectedProductId]);

  return (
    <main className="relative flex h-screen flex-col overflow-hidden bg-black text-text-secondary">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_18%,rgba(239,68,68,0.08),transparent_55%)]"
      />

      <header className="relative z-10 flex items-center justify-between px-8 py-8">
        <Link href="/" className="inline-flex items-center transition-opacity duration-300 hover:opacity-80">
          <Image
            src="/main-logo.png"
            alt="SOVRN"
            height={205}
            width={1000}
            priority
            className="h-7 w-auto sm:h-8"
          />
        </Link>

        <Link
          href="/"
          className="font-mono text-label-md uppercase tracking-[0.18em] text-text-primary transition-colors duration-300 hover:text-brand"
        >
          Back
        </Link>
      </header>

      <div className="relative z-10 flex flex-1 flex-col items-center justify-start px-6 pt-6 text-center">
        <motion.span
          initial="hidden"
          animate="visible"
          variants={fadeUp}
          transition={{ duration: 0.3, ease: "easeOut" }}
          className="font-mono text-label-md uppercase tracking-[0.42em] text-text-primary"
        >
          Cryptographic Provenance
        </motion.span>

        <motion.h1
          initial="hidden"
          animate="visible"
          variants={fadeUp}
          transition={{ duration: 0.3, ease: "easeOut", delay: 0.05 }}
          className="mt-3 max-w-[14ch] font-sans text-[44px] font-semibold leading-[1.04] tracking-[-0.025em] text-white sm:text-[64px] sm:leading-[1.02]"
        >
          Verify where it was really made
        </motion.h1>

        <motion.p
          initial="hidden"
          animate="visible"
          variants={fadeUp}
          transition={{ duration: 0.3, ease: "easeOut", delay: 0.1 }}
          className="mt-4 max-w-[44ch] text-body-md text-text-secondary/75"
        >
          Scan the product seal. We trace its signed supply chain and issue a
          country-of-origin verdict you can trust.
        </motion.p>

        {/* Viewfinder */}
        <div className="my-8 flex size-[260px] items-center justify-center sm:size-[300px]">
          <AnimatePresence mode="wait" initial={false}>
            {isActive ? (
              <motion.div
                key="viewfinder"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1] }}
                className="relative size-full overflow-hidden rounded-full ring-1 ring-white/10 shadow-glow"
              >
                <video
                  ref={setVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="size-full object-cover"
                />
              </motion.div>
            ) : (
              <motion.div
                key="seal"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1] }}
                className="size-full"
              >
                <QrSeal scanning />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Actions / status */}
        <div className="flex min-h-[120px] flex-col items-center justify-start">
          {error ? (
            <motion.div
              key="error"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="flex flex-col items-center gap-4"
            >
              <p className="max-w-[34ch] font-mono text-[13px] tracking-[0.04em] text-brand">
                {error}
              </p>
              <button
                type="button"
                onClick={start}
                className={cn(
                  "rounded-full bg-[#f4f1ea] px-9 py-4 text-[15px] font-semibold text-black",
                  "transition-all duration-300 hover:shadow-glow hover:brightness-105",
                )}
              >
                Try again
              </button>
            </motion.div>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              {isActive ? (
                <motion.div
                  key="scanning"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.3, ease: "easeOut" }}
                  className="flex flex-col items-center gap-4"
                >
                  <span className="inline-flex items-center gap-2 font-mono text-label-md uppercase tracking-[0.18em] text-brand">
                    <Loader2 className="size-3.5 animate-spin" />
                    {capturing ? "Reading seal…" : "Aligning…"}
                  </span>
                  <button
                    type="button"
                    onClick={stop}
                    className="group inline-flex items-center gap-1.5 font-mono text-label-md uppercase tracking-[0.18em] text-text-primary transition-colors duration-300 hover:text-brand"
                  >
                    <X className="size-3.5 transition-transform duration-300 group-hover:rotate-90" />
                    Cancel
                  </button>
                </motion.div>
              ) : (
                <motion.div
                  key="scan"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.3, ease: "easeOut", delay: 0.1 }}
                  className="flex flex-col items-center gap-5"
                >
                  <button
                    type="button"
                    onClick={start}
                    className={cn(
                      "rounded-full bg-[#f4f1ea] px-9 py-4 text-[15px] font-semibold text-black",
                      "transition-all duration-300 hover:shadow-glow hover:brightness-105",
                    )}
                  >
                    Scan a product
                  </button>

                  <SampleToggle sample={sample} onChange={setSample} />
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </div>
      </div>
    </main>
  );
}

interface SampleToggleProps {
  sample: DemoSample;
  onChange: (sample: DemoSample) => void;
}

// DEMO ONLY control — lets you preview the verified vs tampered (void) result
// without a real seal. Drop this once QR decoding supplies the product id.
function SampleToggle({ sample, onChange }: SampleToggleProps) {
  const options: { id: DemoSample; label: string }[] = [
    { id: "verified", label: "Verified sample" },
    { id: "tampered", label: "Tampered sample" },
  ];

  const activeClass = (id: DemoSample): string =>
    id === "tampered" ? "bg-brand/15 text-brand" : "bg-white/10 text-white";

  return (
    <div className="flex flex-col items-center gap-2">
      <span className="font-mono text-[10px] uppercase tracking-[0.28em] text-text-primary/70">
        Demo sample
      </span>
      <div className="inline-flex rounded-full border border-white/12 bg-white/[0.03] p-1">
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={cn(
              "rounded-full px-4 py-1.5 font-mono text-[11px] tracking-[0.04em] transition-colors duration-200",
              sample === opt.id
                ? activeClass(opt.id)
                : "text-text-primary hover:text-text-secondary",
            )}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default SupplierScanExperience;
