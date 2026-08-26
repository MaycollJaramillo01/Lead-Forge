/** Compact Lead Forge signal/refinement mark. */

export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <rect x="0.75" y="0.75" width="30.5" height="30.5" rx="7.25" fill="var(--lf-bg-surface-2)" stroke="var(--lf-border-strong)" strokeWidth="1.5" />
      <path
        d="M8.5 7.5v16h7"
        fill="none"
        stroke="var(--lf-brand-ember)"
        strokeWidth="2.5"
        strokeLinecap="square"
      />
      <path
        d="m13 22 4.4-5.1 3 2.2 4.1-6.1"
        fill="none"
        stroke="var(--lf-text-primary)"
        strokeWidth="2"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <rect x="22.5" y="11" width="4" height="4" rx="1" fill="var(--lf-signal-mint)" />
    </svg>
  );
}

/**
 * Full wordmark. Text inherits the host surface for reliable contrast.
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
        <span className="block font-display text-[1.0625rem] font-semibold tracking-[-0.03em]">
          Lead <span className="text-primary">Forge</span>
        </span>
        {subtitle ? (
          <span className="mt-1 block text-[9px] font-semibold uppercase tracking-[0.16em] opacity-55">
            {subtitle}
          </span>
        ) : null}
      </span>
      <span className="sr-only">Lead Forge</span>
    </span>
  );
}
