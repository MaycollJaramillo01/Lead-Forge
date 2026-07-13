import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { getIndustry } from "@/lib/industry/map";
import {
  googlePlacesEnabled,
  googlePlacesProvider,
} from "@/lib/providers/googlePlaces";

export const dynamic = "force-dynamic";

const SearchSchema = z.object({
  industry: z.string().min(1).max(80),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(2).optional(),
  zip: z.string().trim().regex(/^\d{5}(?:-\d{4})?$/).optional(),
}).refine((data) => data.city || data.state || data.zip, {
  message: "city, state, or zip is required",
});

export async function POST(req: Request) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!googlePlacesEnabled()) {
    return NextResponse.json(
      { error: "GOOGLE_PLACES_API_KEY is not configured" },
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
    const results = await googlePlacesProvider.discover({
      ...parsed.data,
      state: parsed.data.state?.toUpperCase(),
    });
    return NextResponse.json(
      {
        results,
        transient: true,
        notice: "Google Maps content is displayed live and is not saved or exported.",
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { error: message },
      { status: message.includes("safety limit") ? 429 : 502 },
    );
  }
}
