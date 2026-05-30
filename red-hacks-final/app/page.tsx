import { DataPanel } from "@/components/landing/DataPanel";
import { Hero } from "@/components/landing/Hero";
import { Navbar } from "@/components/landing/Navbar";
import { ParticleGlobe } from "@/components/landing/ParticleGlobe";

export default function Page() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-black text-text-secondary">
      <div className="pointer-events-none absolute inset-0 z-0">
        <ParticleGlobe />
        <div className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-black via-black/85 to-transparent" />
      </div>

      <div className="relative z-10 flex min-h-screen flex-col">
        <Navbar />

        <div className="flex flex-1 items-end px-8 pb-16 lg:items-center lg:pb-0">
          <div className="flex w-full flex-col gap-12 lg:max-w-[560px]">
            <Hero />
            <DataPanel />
          </div>
        </div>
      </div>
    </main>
  );
}
