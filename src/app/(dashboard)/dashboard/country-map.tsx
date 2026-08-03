import Link from "next/link";

const number = new Intl.NumberFormat("es-MX");

export interface CountryStat {
  country: string;
  total: number;
  withPhone: number;
  withEmail: number;
  avgScore: number;
}

const NAME: Record<string, string> = {
  US: "Estados Unidos",
  CA: "Canadá",
  GB: "Reino Unido",
  UNK: "Otros / Desconocido",
};

/** Coordenadas (lat, lon) del centroide urbano de cada mercado. */
const CENTROID: Record<string, [number, number]> = {
  CA: [52.1, -92.0],
  US: [39.8, -98.5],
  GB: [53.6, -2.0],
};

function project(lat: number, lon: number, W: number, H: number) {
  return { x: ((lon + 180) / 360) * W, y: ((90 - lat) / 180) * H };
}

/** Índice de leads = 40% participación de volumen + 35% contactabilidad + 25% email. */
function countryIndex(c: CountryStat, maxTotal: number, maxEmail: number) {
  const baseShare = maxTotal > 0 ? c.total / maxTotal : 0;
  const contactShare = c.total > 0 ? c.withPhone / c.total : 0;
  const emailShare = maxEmail > 0 ? Math.min(1, c.withEmail / maxEmail) : 0;
  return Math.round(100 * (0.45 * baseShare + 0.35 * contactShare + 0.2 * emailShare));
}

function WorldDot({ code, total, W, H }: { code: string; total: number; W: number; H: number }) {
  const [lat, lon] = CENTROID[code] ?? [30, 0];
  const { x, y } = project(lat, lon, W, H);
  const r = Math.min(24, 9 + Math.sqrt(total) / 18);
  return (
    <g className="origin-center">
      <circle cx={x} cy={y} r={r + 14} fill="none" stroke="hsla(151,42%,28%,0.3)" strokeDasharray="2 4" strokeWidth="0.75" />
      <circle cx={x} cy={y} r={r} fill="hsla(79,36%,86%,0.16)" />
      <circle cx={x} cy={y} r={Math.max(3, r - 2)} fill="#cfe0b8" />
      <circle cx={x - r / 3.2} cy={y - r / 3.2} r={r * 0.26} fill="#eaf2d8" />
      <text x={x} y={y + 3.5} textAnchor="middle" fill="#17231c" fontSize="9" fontWeight="700" letterSpacing="0.05em">
        {code}
      </text>
      <text x={x} y={y + r + 16} textAnchor="middle" fill="rgba(255,255,255,0.3)" fontSize="8.5" fontFamily="ui-monospace, monospace">
        {number.format(total)}
      </text>
    </g>
  );
}

export function CountryIndexMap({ countries }: { countries: CountryStat[] }) {
  const W = 680;
  const H = 300;
  const meaningful = countries.filter((c) => c.total > 0);
  const maxTotal = Math.max(1, ...meaningful.map((c) => c.total));
  const maxEmail = Math.max(1, ...meaningful.map((c) => c.withEmail));
  const totalAll = meaningful.reduce((s, c) => s + c.total, 0);
  const ranked = [...meaningful]
    .map((c) => ({ ...c, index: countryIndex(c, maxTotal, maxEmail) }))
    .sort((a, b) => b.index - a.index);

  const longitudes = Array.from({ length: 13 }, (_, i) => -180 + i * 30);
  const latitudes = Array.from({ length: 7 }, (_, i) => 90 - i * 30);

  return (
    <div className="grid lg:grid-cols-[1.55fr_1fr]">
      <div className="relative p-5 sm:p-6">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Mapa mundial con el índice de leads por país">
          <rect x="0" y="0" width={W} height={H} rx="14" fill="url(#map-fade)" />
          <radialGradient id="map-fade" cx="50%" cy="40%" r="70%">
            <stop offset="0%" stopColor="hsla(79,36%,86%,0.05)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0)" />
          </radialGradient>
          {latitudes.map((lat) => {
            const { y } = project(lat, 0, W, H);
            return <line key={`h${lat}`} x1="0" y1={y} x2={W} y2={y} stroke="rgba(255,255,255,0.04)" strokeWidth="0.6" />;
          })}
          {longitudes.map((lon) => {
            const { x } = project(0, lon, W, H);
            return <line key={`v${lon}`} x1={x} y1="0" x2={x} y2={H} stroke="rgba(255,255,255,0.04)" strokeWidth="0.6" />;
          })}
          {meaningful.map((c) => (
            <WorldDot key={c.country} code={c.country} total={c.total} W={W} H={H} />
          ))}
        </svg>
        <p className="mt-1 px-1 text-[10px] font-medium tracking-[0.14em] text-white/[0.2] uppercase">Densidad · leads capturados por mercado activo</p>
      </div>

      <div className="border-t border-white/[0.06] p-6 lg:border-l lg:border-t-0 lg:p-7">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[10px] font-semibold tracking-[0.16em] text-white/[0.28] uppercase">Índice de leads</p>
          <p className="font-mono text-xs text-white/[0.35]">{number.format(totalAll)} total</p>
        </div>
        <ol className="mt-5 space-y-4">
          {ranked.map((row, i) => (
            <li key={row.country} className="group/row cursor-pointer">
              <div className="flex items-baseline justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="w-4 font-mono text-[11px] tabular-nums text-white/25">{String(i + 1).padStart(2, "0")}</span>
                  <span className="truncate text-sm font-medium text-white/[0.78]">{NAME[row.country] ?? row.country}</span>
                </div>
                <div className="flex flex-shrink-0 items-baseline gap-3">
                  <span className="font-mono text-sm tabular-nums text-[#cfe0b8]">{row.index}</span>
                  <span className="hidden w-16 text-right font-mono text-[11px] tabular-nums text-white/30 sm:block">{number.format(row.total)}</span>
                </div>
              </div>
              <div className="mt-2 ml-8 h-1 overflow-hidden rounded-full bg-white/[0.08]">
                <div className="h-full rounded-full bg-gradient-to-r from-[#58a06c] to-[#cfe0b8]" style={{ width: `${row.index}%` }} />
              </div>
              <p className="mt-1.5 ml-8 text-[10px] leading-tight text-white/25">
                {Math.round((row.withPhone / Math.max(1, row.total)) * 100)}% con teléfono · score medio {row.avgScore}
              </p>
            </li>
          ))}
        </ol>
        <div className="mt-6 border-t border-white/[0.06] pt-4">
          <Link href="/markets" className="group inline-flex items-center gap-2 text-xs font-semibold text-[#cfe0b8]/70 transition-colors hover:text-[#cfe0b8]">
            Ver mercados prioritarios
            <span className="transition-transform duration-300 group-hover:translate-x-0.5">→</span>
          </Link>
        </div>
      </div>
    </div>
  );
}