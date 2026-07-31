import { NextResponse } from "next/server";
import { z } from "zod";
import { getIndustry } from "@/lib/industry/map";
import { isSmallBusinessLead } from "@/lib/markets/chains";
import {
  googlePlacesEnabled,
  googlePlacesProvider,
} from "@/lib/providers/googlePlaces";
import { rateLimit } from "@/lib/security/rate-limit";
import { requireApprovedSession } from "@/lib/security/session";

export const dynamic = "force-dynamic";

type GooglePlacesErrorCode =
  | "GOOGLE_PLACES_NOT_CONFIGURED"
  | "GOOGLE_PLACES_KEY_RESTRICTED"
  | "GOOGLE_PLACES_BILLING_REQUIRED"
  | "GOOGLE_PLACES_BUDGET_REACHED"
  | "GOOGLE_PLACES_PROVIDER_ERROR";

function classifyProviderError(error: unknown): {
  code: GooglePlacesErrorCode;
  message: string;
  status: number;
} {
  const message = error instanceof Error ? error.message : String(error);
  if (/safety limit/i.test(message)) {
    return {
      code: "GOOGLE_PLACES_BUDGET_REACHED",
      message: "Google Places alcanzó el límite mensual configurado.",
      status: 429,
    };
  }
  if (/billing/i.test(message)) {
    return {
      code: "GOOGLE_PLACES_BILLING_REQUIRED",
      message: "Google Places requiere facturación activa en Google Cloud.",
      status: 503,
    };
  }
  if (/referer|API_KEY_HTTP_REFERRER_BLOCKED|permission denied|forbidden|api key/i.test(message)) {
    return {
      code: "GOOGLE_PLACES_KEY_RESTRICTED",
      message: "Google rechazó la clave de servidor o sus restricciones para Places API (New).",
      status: 503,
    };
  }
  return {
    code: "GOOGLE_PLACES_PROVIDER_ERROR",
    message: "Google Places no pudo completar la búsqueda.",
    status: 502,
  };
}

const SearchSchema = z.object({
  industry: z.string().min(1).max(80),
  country: z.enum(["US", "GB"]).default("US"),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  zip: z.string().trim().max(10).optional(),
}).superRefine((data, context) => {
  if (!data.city && !data.state && !data.zip) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "city, state, or zip is required" });
  }
  if (data.country === "US" && data.zip && !/^\d{5}(?:-\d{4})?$/.test(data.zip)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["zip"], message: "invalid US ZIP code" });
  }
  if (data.country === "GB" && data.zip && !/^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i.test(data.zip)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["zip"], message: "invalid UK postcode" });
  }
});

export async function POST(req: Request) {
  const session = await requireApprovedSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rl = await rateLimit(`google-places:${session.user?.id ?? "anon"}`, 20, 60);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Demasiadas búsquedas seguidas. Intenta en un minuto." }, { status: 429 });
  }
  if (!googlePlacesEnabled()) {
    return NextResponse.json(
      {
        code: "GOOGLE_PLACES_NOT_CONFIGURED",
        error: "Google Places no está configurado. Agrega una clave de servidor válida y vuelve a desplegar.",
      },
      { status: 503 },
    );
  }

  const parsed = SearchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }
  if (!getIndustry(parsed.data.industry)) {
    return NextResponse.json({ error: "unknown industry" }, { status: 400 });
  }

  try {
    const discovered = await googlePlacesProvider.discover({
      ...parsed.data,
      state: parsed.data.country === "US" ? parsed.data.state?.toUpperCase() : parsed.data.state,
    });
    const results = discovered.filter((lead) => isSmallBusinessLead(lead));
    return NextResponse.json(
      {
        results,
        transient: true,
        notice: "Google Maps content is displayed live and is not saved or exported.",
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    const classified = classifyProviderError(error);
    return NextResponse.json(
      { code: classified.code, error: classified.message },
      { status: classified.status },
    );
  }
}
