import axios from "axios";
import { logUsage } from "@/lib/usage/log";
import { withinDailyBudget } from "@/lib/usage/log";

const URL = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed";

export interface PageSpeedResult {
  perfScore: number | null; // 0..1
  seoScore: number | null; // 0..1
  accessibilityScore: number | null; // 0..1
  lcpMs: number | null;
  cls: number | null;
  fidMs: number | null;
  tbtMs: number | null;
  isMobileFriendly: boolean | null;
}

/** Pure: extract the fields we score on from a Lighthouse v5 payload. */
export function parsePageSpeed(data: any): PageSpeedResult {
  const lr = data?.lighthouseResult;
  const cats = lr?.categories ?? {};
  const audits = lr?.audits ?? {};
  const lcp = audits["largest-contentful-paint"]?.numericValue;
  const cls = audits["cumulative-layout-shift"]?.numericValue;
  const tbt = audits["total-blocking-time"]?.numericValue;
  const fid = data?.loadingExperience?.metrics?.FIRST_INPUT_DELAY_MS?.percentile;
  const viewport = audits["viewport"]?.score; // 1 = has a proper viewport meta
  return {
    perfScore: cats.performance?.score ?? null,
    seoScore: cats.seo?.score ?? null,
    accessibilityScore: cats.accessibility?.score ?? null,
    lcpMs: lcp != null ? Math.round(lcp) : null,
    cls: cls != null ? Number(cls.toFixed(3)) : null,
    fidMs: fid != null ? Math.round(Number(fid)) : null,
    tbtMs: tbt != null ? Math.round(Number(tbt)) : null,
    isMobileFriendly: viewport != null ? viewport === 1 : null,
  };
}

const MAX_ATTEMPTS = 3;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runPageSpeed(
  websiteUrl: string,
): Promise<PageSpeedResult | null> {
  if (!(await withinDailyBudget("pagespeed", "BUDGET_PAGESPEED_DAILY"))) {
    return null; // budget guard: degrade rather than burn the free tier
  }
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const res = await axios.get(URL, {
        params: {
          url: websiteUrl,
          strategy: "mobile",
          category: ["performance", "seo", "accessibility"],
          key: process.env.PAGESPEED_API_KEY || undefined,
        },
        // axios serializes array params as category=performance&category=seo
        paramsSerializer: { indexes: null },
        // Lighthouse regularly takes ~60 s on heavy pages; 60 s timed out real sites
        timeout: 95_000,
      });
      await logUsage({ provider: "pagespeed", endpoint: "runPagespeed", httpStatus: res.status });
      return parsePageSpeed(res.data);
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status ?? 0 : 0;
      await logUsage({ provider: "pagespeed", endpoint: "runPagespeed", httpStatus: status });
      // 429 = per-minute quota; back off and retry instead of dropping the audit
      if (status === 429 && attempt < MAX_ATTEMPTS) {
        await sleep(attempt * 5_000 + Math.random() * 2_000);
        continue;
      }
      return null; // a failed audit shouldn't kill the pipeline; score with what we have
    }
  }
  return null;
}
