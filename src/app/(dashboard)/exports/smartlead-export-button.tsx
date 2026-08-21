"use client";

import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock3,
  DatabaseZap,
  LoaderCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useState } from "react";

interface SmartleadQueueState {
  activeRuns: number;
  queuedLeads: number;
  readyLeads: number;
  maxActiveRuns: number;
  maxQueuedLeads: number;
  availableLeads: number;
  blocked: boolean;
  reason: string | null;
}

interface SmartleadRun {
  id: string;
  campaignId: string;
  campaignName: string | null;
  requestedCount: number;
  selectedCount: number;
  enrichedCount: number;
  enrichmentFailedCount: number;
  sentCount: number;
  status: "queued" | "enriching" | "sending" | "completed" | "partial" | "failed" | "untracked";
  error: string | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

interface SmartleadDashboard {
  queue: SmartleadQueueState;
  automation: {
    enabled: boolean;
    targetReadyLeads: number;
    batchSize: number;
    intervalMinutes: number;
  };
  totals: {
    pendingLeads: number;
    enrichingNow: number;
    readyToSend: number;
    enriched24h: number;
    sent24h: number;
    failed24h: number;
    sentTotal: number;
  };
  chart: Array<{
    day: string;
    enriched: number;
    sent: number;
    failed: number;
  }>;
  runs: SmartleadRun[];
  updatedAt: string;
}

interface SmartleadResponse {
  error?: string;
  notice?: string;
  queue?: SmartleadQueueState;
}

interface SmartleadCampaignSummary {
  id: string;
  name: string;
  status: string;
}

interface CampaignsResponse {
  campaigns?: SmartleadCampaignSummary[];
  error?: string;
}

interface SmartleadSegmentOption {
  id: string;
  label: string;
  language: "en" | "es";
  expectedCampaignName: string;
  painPatterns: string[];
  pendingCount: number;
}

interface SegmentsResponse {
  segments?: SmartleadSegmentOption[];
  error?: string;
}

const BATCH_PRESETS = [25, 50, 100, 200, 400];
const NUMBER_FORMATTER = new Intl.NumberFormat("es");
const DATE_FORMATTER = new Intl.DateTimeFormat("es", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const WEEKDAY_FORMATTER = new Intl.DateTimeFormat("es", { weekday: "short" });

const STATUS_DETAILS: Record<SmartleadRun["status"], { label: string; className: string }> = {
  queued: { label: "En cola", className: "bg-warning/15 text-warning" },
  enriching: { label: "Enriqueciendo", className: "bg-accent/15 text-accent" },
  sending: { label: "Enviando", className: "bg-primary/25 text-ink-foreground" },
  completed: { label: "Completado", className: "bg-success/20 text-success" },
  partial: { label: "Parcial", className: "bg-warning/15 text-warning" },
  failed: { label: "Falló", className: "bg-danger/25 text-danger-soft" },
  untracked: { label: "Sin telemetría", className: "bg-white/[0.08] text-ink-muted" },
};

function formatNumber(value: number) {
  return NUMBER_FORMATTER.format(value);
}

function formatDate(value: string) {
  return DATE_FORMATTER.format(new Date(value));
}

function normalizeCampaignName(name: string) {
  return name.trim().toLowerCase();
}

function findCampaignForSegment(
  campaigns: SmartleadCampaignSummary[],
  expectedCampaignName: string,
) {
  const expected = normalizeCampaignName(expectedCampaignName);
  return campaigns.find(
    (campaign) => normalizeCampaignName(campaign.name) === expected,
  );
}

function runProgress(run: SmartleadRun) {
  if (["completed", "partial", "failed"].includes(run.status)) return 100;
  const total = run.selectedCount || run.requestedCount;
  if (!total) return 0;
  return Math.min(100, Math.round(
    ((run.enrichedCount + run.enrichmentFailedCount) / total) * 100,
  ));
}

function ActivityChart({ data }: { data: SmartleadDashboard["chart"] }) {
  const width = 660;
  const height = 210;
  const chartTop = 20;
  const chartBottom = 160;
  const maxValue = Math.max(1, ...data.flatMap((point) => [point.enriched, point.sent, point.failed]));
  const groupWidth = (width - 64) / Math.max(data.length, 1);
  const barWidth = Math.min(22, groupWidth * 0.28);
  const barHeight = (value: number) => (value / maxValue) * (chartBottom - chartTop);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-2xs text-ink-muted">
        <span className="flex items-center gap-2"><i className="h-2 w-2 rounded-full bg-accent" /> Enriquecidos</span>
        <span className="flex items-center gap-2"><i className="h-2 w-2 rounded-full bg-white/75" /> Enviados</span>
        <span className="flex items-center gap-2"><i className="h-2 w-2 rounded-full bg-warning" /> Fallidos</span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label="Actividad de enriquecimientos, envíos y fallos durante los últimos siete días"
      >
        {[0, 0.5, 1].map((ratio) => {
          const y = chartBottom - ratio * (chartBottom - chartTop);
          return (
            <g key={ratio}>
              <line x1="32" x2={width - 16} y1={y} y2={y} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
              <text x="0" y={y + 4} fill="rgba(255,255,255,0.35)" fontSize="10">
                {Math.round(maxValue * ratio)}
              </text>
            </g>
          );
        })}
        {data.map((point, index) => {
          const x = 42 + index * groupWidth;
          const enrichedHeight = barHeight(point.enriched);
          const sentHeight = barHeight(point.sent);
          const failedHeight = barHeight(point.failed);
          const day = WEEKDAY_FORMATTER.format(new Date(`${point.day}T12:00:00`))
            .replace(".", "");
          return (
            <g key={point.day}>
              <rect x={x} y={chartBottom - enrichedHeight} width={barWidth} height={enrichedHeight} rx="4" fill="hsl(var(--accent))" />
              <rect x={x + barWidth + 5} y={chartBottom - sentHeight} width={barWidth} height={sentHeight} rx="4" fill="rgba(255,255,255,0.72)" />
              {point.failed > 0 ? (
                <circle
                  cx={x + barWidth}
                  cy={Math.max(chartTop + 3, chartBottom - failedHeight)}
                  r="4"
                  fill="hsl(var(--warning))"
                />
              ) : null}
              <text x={x + barWidth} y="190" textAnchor="middle" fill="rgba(255,255,255,0.42)" fontSize="11">
                {day}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
}: {
  label: string;
  value: number;
  detail: string;
  icon: typeof Sparkles;
}) {
  return (
    <article className="rounded-xl border border-white/[0.08] bg-black/20 p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-2xs font-semibold uppercase tracking-[0.1em] text-ink-muted">{label}</p>
        <Icon className="h-4 w-4 text-accent" strokeWidth={1.7} />
      </div>
      <p className="metric mt-4">{formatNumber(value)}</p>
      <p className="mt-1 text-2xs text-ink-muted">{detail}</p>
    </article>
  );
}

function RunRow({ run }: { run: SmartleadRun }) {
  const status = STATUS_DETAILS[run.status];
  const progress = runProgress(run);
  const processed = run.enrichedCount + run.enrichmentFailedCount;

  return (
    <li className="grid gap-4 border-t border-white/7 py-4 first:border-t-0 first:pt-0 sm:grid-cols-[minmax(0,1fr)_minmax(180px,0.65fr)_auto] sm:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-sm font-semibold text-white">
            {run.campaignName || `Campaña ${run.campaignId}`}
          </p>
          <span className={`rounded-full px-2 py-1 text-[0.62rem] font-semibold ${status.className}`}>
            {status.label}
          </span>
        </div>
        <p className="mt-1 text-[0.68rem] text-white/36">
          {formatDate(run.createdAt)} · lote de {formatNumber(run.requestedCount)}
        </p>
        {run.error ? (
          <p className="mt-2 line-clamp-1 text-2xs text-warning" title={run.error}>{run.error}</p>
        ) : null}
      </div>
      <div>
        <div className="mb-2 flex items-center justify-between gap-3 text-[0.65rem] text-white/40">
          <span>{formatNumber(processed)} listos validados</span>
          <span>{progress}%</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-white/8">
          <div className="h-full rounded-full bg-accent" style={{ width: `${progress}%` }} />
        </div>
      </div>
      <div className="flex gap-5 sm:justify-end">
        <div>
          <p className="text-[0.62rem] uppercase tracking-[0.08em] text-white/30">Enviados</p>
          <p className="mt-1 font-mono text-lg font-semibold tabular-nums">{formatNumber(run.sentCount)}</p>
        </div>
        <div>
          <p className="text-[0.62rem] uppercase tracking-[0.08em] text-white/30">Fallos</p>
          <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-warning">{formatNumber(run.enrichmentFailedCount)}</p>
        </div>
      </div>
    </li>
  );
}

function LoadingPanel() {
  return (
    <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]" aria-label="Cargando estado de Smartlead">
      <div className="h-44 animate-pulse rounded-[1rem] bg-white/5" />
      <div className="grid grid-cols-2 gap-4">
        {[0, 1, 2, 3].map((item) => <div key={item} className="animate-pulse rounded-[1rem] bg-white/5" />)}
      </div>
    </div>
  );
}

export function SmartleadExportButton() {
  const [campaignId, setCampaignId] = useState("");
  const [segmentId, setSegmentId] = useState("");
  const [limit, setLimit] = useState(200);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeIsError, setNoticeIsError] = useState(false);
  const [campaigns, setCampaigns] = useState<SmartleadCampaignSummary[]>([]);
  const [campaignsError, setCampaignsError] = useState("");
  const [loadingCampaigns, setLoadingCampaigns] = useState(true);
  const [segments, setSegments] = useState<SmartleadSegmentOption[]>([]);
  const [segmentsError, setSegmentsError] = useState("");
  const [loadingSegments, setLoadingSegments] = useState(true);
  const [manualEntry, setManualEntry] = useState(false);
  const [manualBatchSize, setManualBatchSize] = useState(false);
  const [dashboard, setDashboard] = useState<SmartleadDashboard | null>(null);
  const [dashboardError, setDashboardError] = useState("");
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadDashboard = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const response = await fetch("/api/export/smartlead/status", { cache: "no-store" });
      const payload = (await response.json()) as SmartleadDashboard & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "No se pudo cargar el estado de Smartlead.");
      setDashboard(payload);
      setDashboardError("");
    } catch (error) {
      setDashboardError(error instanceof Error ? error.message : "No se pudo cargar el estado de Smartlead.");
    } finally {
      setLoadingDashboard(false);
      if (!silent) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadCampaigns() {
      try {
        const response = await fetch("/api/export/smartlead/campaigns", { cache: "no-store" });
        const payload = (await response.json()) as CampaignsResponse;
        if (cancelled) return;
        if (!response.ok || !payload.campaigns) {
          throw new Error(payload.error ?? "No se pudieron cargar las campañas de Smartlead.");
        }
        setCampaigns(payload.campaigns);
        setCampaignsError("");
      } catch (error) {
        if (!cancelled) {
          setCampaigns([]);
          setCampaignsError(error instanceof Error ? error.message : "No se pudieron cargar las campañas.");
        }
      } finally {
        if (!cancelled) setLoadingCampaigns(false);
      }
    }
    loadCampaigns();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadSegments() {
      try {
        const response = await fetch("/api/export/smartlead/segments", { cache: "no-store" });
        const payload = (await response.json()) as SegmentsResponse;
        if (cancelled) return;
        if (!response.ok || !payload.segments) {
          throw new Error(payload.error ?? "No se pudieron cargar los segmentos.");
        }
        setSegments(payload.segments);
        setSegmentId((current) => current || payload.segments?.[0]?.id || "");
        setSegmentsError("");
      } catch (error) {
        if (!cancelled) {
          setSegments([]);
          setSegmentsError(error instanceof Error ? error.message : "No se pudieron cargar los segmentos.");
        }
      } finally {
        if (!cancelled) setLoadingSegments(false);
      }
    }
    loadSegments();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    loadDashboard();
    const intervalId = window.setInterval(() => loadDashboard(true), 5_000);
    return () => window.clearInterval(intervalId);
  }, [loadDashboard]);

  const selectedSegment = segments.find((segment) => segment.id === segmentId) ?? null;
  const matchedCampaign = selectedSegment
    ? findCampaignForSegment(campaigns, selectedSegment.expectedCampaignName)
    : undefined;

  useEffect(() => {
    if (!selectedSegment) return;
    if (matchedCampaign) {
      setCampaignId(matchedCampaign.id);
      setManualEntry(false);
      return;
    }
    setCampaignId("");
  }, [selectedSegment, matchedCampaign]);

  useEffect(() => {
    const availableLeads = selectedSegment?.pendingCount ?? dashboard?.queue.availableLeads;
    if (!availableLeads || availableLeads < 1) return;
    setLimit((current) => Math.min(current, availableLeads));
  }, [selectedSegment?.pendingCount, dashboard?.queue.availableLeads]);

  const queue = dashboard?.queue;
  const selectedCampaign = campaigns.find((campaign) => campaign.id === campaignId);
  const segmentPending = selectedSegment?.pendingCount ?? 0;
  const availableForSegment = Math.min(queue?.availableLeads ?? 0, segmentPending);
  const campaignMismatch = Boolean(selectedSegment && !matchedCampaign && !loadingCampaigns);
  const limitTooLarge = availableForSegment < 1 || limit > availableForSegment;
  const submissionBlocked = running
    || loadingDashboard
    || loadingSegments
    || !dashboard
    || !segmentId
    || !campaignId.trim()
    || campaignMismatch
    || Boolean(queue?.blocked)
    || limitTooLarge;
  const blockingReason = campaignMismatch && selectedSegment
    ? `No hay una campaña Smartlead llamada «${selectedSegment.expectedCampaignName}». Creala o renombrala antes de enviar.`
    : queue?.reason
      ?? (limitTooLarge && selectedSegment
        ? `Este lote no cabe: hay ${formatNumber(availableForSegment)} leads listos en este segmento.`
        : null);

  async function queueSync(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submissionBlocked) return;

    setRunning(true);
    setNotice("");
    setNoticeIsError(false);
    try {
      const response = await fetch("/api/export/smartlead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaignId: campaignId.trim(),
          campaignName: selectedCampaign?.name ?? selectedSegment?.expectedCampaignName,
          segmentId,
          limit,
        }),
      });
      const payload = (await response.json()) as SmartleadResponse;
      if (!response.ok) throw new Error(payload.error ?? "No se pudo agregar el lote a la cola.");
      setNotice(payload.notice ?? "Lote agregado a la cola.");
      await loadDashboard(true);
    } catch (error) {
      setNoticeIsError(true);
      setNotice(error instanceof Error ? error.message : "No se pudo agregar el lote a la cola.");
      await loadDashboard(true);
    } finally {
      setRunning(false);
    }
  }

  return (
    <section className="card-ink overflow-hidden">
      <header className="flex flex-col gap-5 border-b border-white/8 px-6 py-6 sm:px-8 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-2xs font-semibold uppercase tracking-[0.14em] text-accent">Centro de operaciones Smartlead</p>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.65rem] font-semibold ${
              queue?.blocked ? "bg-warning/15 text-warning" : "bg-accent/15 text-accent"
            }`}>
              <span className={`h-1.5 w-1.5 rounded-full ${queue?.blocked ? "bg-warning" : "bg-accent"}`} />
              {queue?.blocked
                ? queue.readyLeads <= queue.queuedLeads
                  ? "Reponiendo inventario"
                  : "Cola protegida"
                : "Abastecimiento automático"}
            </span>
          </div>
          <h2 className="mt-3 max-w-3xl font-display text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">
            Enriquece primero. Envía solo cuando está listo.
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-white/50">
            El sistema repone el inventario en segundo plano. Cada envío usa únicamente leads enriquecidos, verificados y listos para Smartlead.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadDashboard()}
          disabled={refreshing}
          className="inline-flex min-h-10 shrink-0 items-center gap-2 self-start rounded-[0.7rem] border border-white/10 bg-white/5 px-3 text-xs font-semibold text-white/60 hover:border-white/20 hover:text-white disabled:opacity-50 lg:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Actualizar
        </button>
      </header>

      <div className="space-y-6 p-6 sm:p-8">
        {loadingDashboard && !dashboard ? <LoadingPanel /> : null}

        {dashboardError ? (
          <div className="flex flex-col gap-3 rounded-xl border border-warning/20 bg-warning/10 px-4 py-3 text-sm text-warning sm:flex-row sm:items-center sm:justify-between" role="alert">
            <span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 shrink-0" /> {dashboardError}</span>
            <button type="button" onClick={() => loadDashboard()} className="text-xs font-semibold underline underline-offset-4">Reintentar</button>
          </div>
        ) : null}

        {dashboard ? (
          <>
            <div className="grid gap-4 lg:grid-cols-[1.25fr_0.75fr]">
              <article className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-ink-raised p-5 sm:p-6">
                <div className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-accent/[0.08] blur-2xl" />
                <div className="relative flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-white/48">
                      <Activity className="h-4 w-4 text-accent" /> Inventario enriquecido
                    </div>
                    <p className="mt-4 font-display text-5xl font-semibold tracking-[-0.065em]">
                      {formatNumber(queue?.readyLeads ?? 0)}
                      <span className="ml-2 text-xl tracking-[-0.02em] text-white/28">/ {formatNumber(dashboard.automation.targetReadyLeads)}</span>
                    </p>
                    <p className="mt-2 text-xs text-white/42">leads completos y disponibles antes de cualquier envío</p>
                  </div>
                  <div className={`rounded-[0.85rem] border px-4 py-3 ${
                    queue?.blocked
                      ? "border-warning/20 bg-warning/10"
                      : "border-accent/20 bg-accent/10"
                  }`}>
                    <p className="text-[0.62rem] uppercase tracking-[0.1em] text-white/36">Ejecuciones activas</p>
                    <p className="mt-1 font-display text-2xl font-semibold">
                      {queue?.activeRuns ?? 0}<span className="text-sm text-white/30"> / {queue?.maxActiveRuns ?? 0}</span>
                    </p>
                    <p className="mt-1 text-[0.62rem] text-white/34">{formatNumber(queue?.queuedLeads ?? 0)} leads reservados</p>
                  </div>
                </div>
                <div className="relative mt-6">
                  <div className="h-2 overflow-hidden rounded-full bg-black/25">
                    <div
                      className={`h-full rounded-full ${queue?.blocked ? "bg-warning" : "bg-accent"}`}
                      style={{ width: `${Math.min(100, ((queue?.readyLeads ?? 0) / Math.max(dashboard.automation.targetReadyLeads, 1)) * 100)}%` }}
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[0.68rem]">
                    <span className={queue?.blocked ? "text-warning" : "text-accent"}>
                      {queue?.blocked
                        ? queue.reason
                        : `Reposición automática cada ${dashboard.automation.intervalMinutes} minutos.`}
                    </span>
                    <span className="text-white/34">{formatNumber(queue?.availableLeads ?? 0)} listos sin reservar</span>
                  </div>
                </div>
              </article>

              <div className="grid grid-cols-2 gap-4">
                <MetricCard label="Enriquecidos" value={dashboard.totals.enriched24h} detail="últimas 24 horas" icon={Sparkles} />
                <MetricCard label="En Smartlead" value={dashboard.totals.sent24h} detail="últimas 24 horas" icon={Send} />
                <MetricCard label="Pendientes" value={dashboard.totals.pendingLeads} detail="por enriquecer" icon={DatabaseZap} />
                <MetricCard label="Fallidos" value={dashboard.totals.failed24h} detail="últimas 24 horas" icon={XCircle} />
              </div>
            </div>

            <div className="rounded-[1rem] border border-white/8 bg-black/10 px-4 py-5 sm:px-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <p className="text-xs font-semibold text-white/60">Flujo actual</p>
                <p className="text-[0.65rem] text-white/30">Total histórico enviado: {formatNumber(dashboard.totals.sentTotal)}</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                {[
                  { label: "Pendientes", value: dashboard.totals.pendingLeads, icon: DatabaseZap },
                  { label: "Enriqueciendo", value: dashboard.totals.enrichingNow, icon: Sparkles },
                  { label: "Listos para enviar", value: dashboard.totals.readyToSend, icon: ShieldCheck },
                  { label: "En cola", value: dashboard.queue.queuedLeads, icon: Clock3 },
                  { label: "Enviados · 24h", value: dashboard.totals.sent24h, icon: CheckCircle2 },
                ].map(({ label, value, icon: Icon }, index, items) => (
                  <div key={label} className="flex items-center gap-3">
                    <div className="flex min-h-16 flex-1 items-center gap-3 rounded-[0.8rem] border border-white/7 bg-white/[0.025] px-3">
                      <Icon className="h-4 w-4 shrink-0 text-accent" strokeWidth={1.6} />
                      <div>
                        <p className="font-display text-xl font-semibold">{formatNumber(value)}</p>
                        <p className="text-[0.62rem] text-white/36">{label}</p>
                      </div>
                    </div>
                    {index < items.length - 1 ? <ArrowRight className="hidden h-3.5 w-3.5 shrink-0 text-white/15 xl:block" /> : null}
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.65fr)]">
              <article className="rounded-[1rem] border border-white/8 bg-black/10 p-5 sm:p-6">
                <div className="mb-1 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-white/62">Actividad de 7 días</p>
                    <p className="mt-1 text-[0.68rem] text-white/34">Volumen enriquecido, enviado y rechazado por día.</p>
                  </div>
                </div>
                <div className="mt-6">
                  <ActivityChart data={dashboard.chart} />
                </div>
              </article>

              <form className="rounded-2xl border border-white/[0.08] bg-ink-raised p-5 sm:p-6" onSubmit={queueSync}>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-white">Enviar desde inventario</p>
                    <p className="mt-1 text-[0.68rem] text-white/36">
                      Solo leads del segmento elegido (dolor + idioma). Este envío no ejecuta enriquecimiento.
                    </p>
                  </div>
                  <Send className="h-5 w-5 text-accent" />
                </div>

                <label className="mt-6 block text-[0.68rem] font-semibold text-white/55">
                  Segmento
                  {loadingSegments ? (
                    <div className="mt-2 flex min-h-11 items-center gap-2 rounded-[0.7rem] border border-white/8 bg-black/20 px-3 text-sm text-white/45">
                      <LoaderCircle className="h-4 w-4 animate-spin" /> Cargando segmentos...
                    </div>
                  ) : (
                    <select
                      value={segmentId}
                      onChange={(event) => setSegmentId(event.target.value)}
                      required
                      className="mt-2 h-10 w-full rounded-lg border border-white/[0.08] bg-black/25 px-3 text-sm text-ink-foreground outline-none focus:border-accent"
                    >
                      {segments.map((segment) => (
                        <option key={segment.id} value={segment.id}>
                          {segment.label} · {formatNumber(segment.pendingCount)} listos
                        </option>
                      ))}
                    </select>
                  )}
                </label>
                {segmentsError ? <p className="mt-2 text-2xs text-warning">{segmentsError}</p> : null}
                {selectedSegment ? (
                  <p className="mt-2 text-[0.65rem] leading-5 text-white/34">
                    Campaña esperada: {selectedSegment.expectedCampaignName}. Los leads se filtran por señal de dolor e idioma ({selectedSegment.language.toUpperCase()}).
                  </p>
                ) : null}

                <label className="mt-5 block text-[0.68rem] font-semibold text-white/55">
                  Campaña de Smartlead
                  {loadingCampaigns ? (
                    <div className="mt-2 flex min-h-11 items-center gap-2 rounded-[0.7rem] border border-white/8 bg-black/20 px-3 text-sm text-white/45">
                      <LoaderCircle className="h-4 w-4 animate-spin" /> Cargando campañas...
                    </div>
                  ) : !manualEntry && matchedCampaign ? (
                    <select
                      value={campaignId}
                      onChange={(event) => setCampaignId(event.target.value)}
                      required
                      className="mt-2 h-10 w-full rounded-lg border border-white/[0.08] bg-black/25 px-3 text-sm text-ink-foreground outline-none focus:border-accent"
                    >
                      <option value={matchedCampaign.id}>
                        {matchedCampaign.name} · {matchedCampaign.status}
                      </option>
                    </select>
                  ) : (
                    <input
                      value={campaignId}
                      onChange={(event) => setCampaignId(event.target.value)}
                      placeholder="ID de campaña"
                      required
                      disabled={campaignMismatch}
                      className="mt-2 h-10 w-full rounded-lg border border-white/[0.08] bg-black/25 px-3 text-sm text-ink-foreground placeholder:text-ink-muted outline-none focus:border-accent disabled:opacity-40"
                    />
                  )}
                </label>
                {campaignsError ? <p className="mt-2 text-2xs text-warning">{campaignsError}</p> : null}
                {campaignMismatch ? (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-warning/20 bg-warning/10 px-3 py-2.5 text-2xs leading-5 text-warning">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    No se encontró la campaña «{selectedSegment?.expectedCampaignName}» en Smartlead. El envío está bloqueado hasta que exista con ese nombre.
                  </div>
                ) : null}
                {!loadingCampaigns && matchedCampaign ? (
                  <button
                    type="button"
                    onClick={() => setManualEntry((value) => !value)}
                    className="mt-2 text-[0.65rem] text-white/38 underline decoration-dotted underline-offset-4 hover:text-white/65"
                  >
                    {manualEntry ? "Usar campaña emparejada" : "Escribir ID manualmente"}
                  </button>
                ) : null}

                <div className="mt-5 text-[0.68rem] font-semibold text-white/55">
                  Tamaño del lote
                  {manualBatchSize ? (
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, Math.min(400, availableForSegment || 400))}
                      value={limit}
                      onChange={(event) => setLimit(Math.min(
                        Math.max(1, Math.min(400, availableForSegment || 400)),
                        Math.max(1, Number(event.target.value) || 1),
                      ))}
                      className="mt-2 h-10 w-full rounded-lg border border-white/[0.08] bg-black/25 px-3 text-sm text-ink-foreground outline-none focus:border-accent"
                    />
                  ) : (
                    <div className="mt-2 grid grid-cols-5 gap-2">
                      {BATCH_PRESETS.map((preset) => {
                        const disabled = preset > availableForSegment;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setLimit(preset)}
                            disabled={disabled}
                            aria-pressed={limit === preset}
                            className={`min-h-9 rounded-[0.6rem] border px-2 text-xs font-medium ${
                              limit === preset
                                ? "border-accent bg-accent text-ink"
                                : "border-white/8 bg-black/20 text-white/55 hover:border-white/16 hover:text-white disabled:cursor-not-allowed disabled:opacity-25"
                            }`}
                          >
                            {preset}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setManualBatchSize((value) => !value)}
                      className="text-[0.65rem] font-normal text-white/38 underline decoration-dotted underline-offset-4 hover:text-white/65"
                    >
                      {manualBatchSize ? "Usar tamaños rápidos" : "Cantidad personalizada"}
                    </button>
                    <span className="text-[0.65rem] font-normal text-white/32">
                      {formatNumber(availableForSegment)} en este segmento
                    </span>
                  </div>
                </div>

                {blockingReason ? (
                  <div className="mt-5 flex items-start gap-2 rounded-lg border border-warning/20 bg-warning/10 px-3 py-2.5 text-2xs leading-5 text-warning">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {blockingReason}
                  </div>
                ) : null}

                <button
                  type="submit"
                  disabled={submissionBlocked}
                  className="btn-on-ink mt-5 w-full"
                >
                  {running ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  {running ? "Agregando a la cola..." : "Enviar leads listos"}
                </button>
                {notice ? (
                  <p className={`mt-3 text-xs leading-5 ${noticeIsError ? "text-warning" : "text-accent"}`} aria-live="polite">
                    {notice}
                  </p>
                ) : null}
              </form>
            </div>

            <article className="rounded-[1rem] border border-white/8 bg-black/10 p-5 sm:p-6">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-xs font-semibold text-white/62">Ejecuciones recientes</p>
                  <p className="mt-1 text-[0.68rem] text-white/34">Progreso, enviados y fallos de cada lote.</p>
                </div>
                <p className="text-[0.65rem] text-white/28">Actualizado {formatDate(dashboard.updatedAt)}</p>
              </div>
              {dashboard.runs.length ? (
                <ul className="mt-5">
                  {dashboard.runs.slice(0, 8).map((run) => <RunRow key={run.id} run={run} />)}
                </ul>
              ) : (
                <div className="mt-5 flex min-h-32 flex-col items-center justify-center rounded-[0.8rem] border border-dashed border-white/10 text-center">
                  <Clock3 className="h-5 w-5 text-white/25" />
                  <p className="mt-3 text-sm text-white/55">Todavía no hay ejecuciones registradas.</p>
                  <p className="mt-1 text-[0.68rem] text-white/30">El próximo lote aparecerá aquí en tiempo real.</p>
                </div>
              )}
            </article>
          </>
        ) : null}
      </div>
    </section>
  );
}
