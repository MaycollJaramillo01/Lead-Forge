/**
 * Identidad de LeadForge.
 *
 * El símbolo es un eje en "L" (la L de Lead) con una línea de tendencia que
 * sube y remata en un nodo: medición + crecimiento, que es exactamente lo que
 * hace el producto. Funciona a 16 px porque son solo tres trazos gruesos.
 */

export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="lf-mark-gradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="hsl(var(--primary))" />
          <stop offset="100%" stopColor="hsl(var(--accent))" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#lf-mark-gradient)" />
      <path
        d="M9.5 7.5v15h14"
        fill="none"
        stroke="#fff"
        strokeOpacity="0.4"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12.4 19.1 16 14.3l2.9 2.4 4.3-6"
        fill="none"
        stroke="#fff"
        strokeWidth="2.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="23.2" cy="10.5" r="2.9" fill="#fff" />
    </svg>
  );
}

/**
 * Marca completa. El color del texto lo hereda del contenedor, así sirve igual
 * sobre lienzo claro y sobre los paneles oscuros.
 */
export function Logo({
  className = "",
  markClassName = "h-9 w-9",
  subtitle,
}: {
  className?: string;
  markClassName?: string;
  subtitle?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark className={markClassName} />
      <span className="leading-none">
        {/* Monocromo a propósito: el color lo pone el símbolo, así el
            logotipo funciona sobre cualquier fondo sin perder contraste. */}
        <span className="block font-display text-[1.0625rem] tracking-[-0.03em]">
          Lead<span className="font-normal opacity-80">Forge</span>
        </span>
        {subtitle ? (
          <span className="mt-1 block text-[9px] font-semibold uppercase tracking-[0.16em] opacity-55">
            {subtitle}
          </span>
        ) : null}
      </span>
      <span className="sr-only">LeadForge</span>
    </span>
  );
}
