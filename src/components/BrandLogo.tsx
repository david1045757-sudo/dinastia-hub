import animatedLogo from "@/assets/impacto-logo-new.gif.asset.json";
import staticLogo from "@/assets/impacto-logo-new-static.png.asset.json";
import { cn } from "@/lib/utils";

export function BrandLogo({ className, decorative = false, animated = false }: {
  className?: string;
  decorative?: boolean;
  animated?: boolean;
}) {
  return (
    <span className={cn("relative block aspect-[457/333] overflow-hidden", className)} aria-hidden={decorative || undefined}>
      <picture>
        {animated && <source media="(prefers-reduced-motion: reduce)" srcSet={staticLogo.url} />}
        <img src={animated ? animatedLogo.url : staticLogo.url} width={500} height={500}
          alt={decorative ? "" : "IMPACTO RP"} className="brand-logo-image" />
      </picture>
    </span>
  );
}