interface HeroProps {
  title?: string;
  description?: string;
}

export function Hero({
  title = "Verifiable\nOrigin",
  description = "Cryptographic provenance for Canadian supply chains. Northwatch records supplier contributions as signed attestations, verifies chain integrity, and computes trusted Canadian content for procurement decisions.",
}: HeroProps) {
  const lines = title.split("\n");

  return (
    <section className="max-w-[520px]">
      <h1 className="font-sans font-semibold tracking-[-0.025em] text-white text-[64px] leading-[1] sm:text-[80px] lg:text-[96px] lg:leading-[96px]">
        {lines.map((line, idx) => (
          <span key={`${line}-${idx}`} className="block">
            {line}
          </span>
        ))}
      </h1>

      <p className="mt-8 max-w-[420px] text-body-md text-text-secondary/85">
        {description}
      </p>
    </section>
  );
}

export default Hero;
