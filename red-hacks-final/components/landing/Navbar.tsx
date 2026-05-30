import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

interface NavbarProps {
  demoHref?: string;
  purchaserHref?: string;
  supplierHref?: string;
}

export function Navbar({
  demoHref = "/globe",
  purchaserHref = "/scan",
  supplierHref = "/supplier?view=supplier",
}: Readonly<NavbarProps>) {
  return (
    <header className="pointer-events-auto flex items-center justify-between px-8 py-8">
      <Link
        href="/"
        className="inline-flex items-center transition-opacity duration-300 hover:opacity-80"
      >
        <Image
          src="/main-logo.png"
          alt="SOVRN"
          height={205}
          width={1000}
          priority
          className="h-7 w-auto sm:h-8"
        />
      </Link>

      <div className="flex items-center gap-3">
        <Link
          href={demoHref}
          className="group inline-flex items-center gap-2 rounded-full border border-brand/40 bg-brand/10 px-4 py-2 font-mono text-label-md uppercase tracking-[0.18em] text-brand transition-all duration-300 hover:border-brand hover:bg-brand/20 hover:shadow-glow"
        >
          Demo
          <ArrowRight className="size-3.5 transition-transform duration-300 group-hover:translate-x-0.5" />
        </Link>

        <Link
          href={supplierHref}
          className="inline-flex items-center rounded-full border border-white/10 px-4 py-2 font-mono text-label-md uppercase tracking-[0.18em] text-text-secondary transition-all duration-300 hover:border-brand/40 hover:text-brand"
        >
          Supplier
        </Link>

        <Link
          href={purchaserHref}
          className="inline-flex items-center rounded-full border border-white/10 px-4 py-2 font-mono text-label-md uppercase tracking-[0.18em] text-text-secondary transition-all duration-300 hover:border-brand/40 hover:text-brand"
        >
          Purchaser
        </Link>

        <button
          type="button"
          aria-label="Open menu"
          className="group flex h-8 w-8 items-center justify-center text-white transition-colors duration-300 hover:text-brand"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          >
            <path d="M4 8h16" />
            <path d="M4 16h16" />
          </svg>
        </button>
      </div>
    </header>
  );
}

export default Navbar;
