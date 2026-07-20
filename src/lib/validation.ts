import { z } from "zod";
import { INDUSTRIES } from "@/lib/industry/map";

const industrySlugs = INDUSTRIES.map((i) => i.slug) as [string, ...string[]];

export const createCampaignSchema = z
  .object({
    name: z.string().min(1).optional(),
    industry: z.enum(industrySlugs),
    country: z.enum(["US", "GB"]).default("US"),
    state: z.string().min(1).max(100).optional(),
    city: z.string().min(1).optional(),
    zip: z.string().max(10).optional(),
    county: z.string().optional(),
    radiusKm: z.number().int().positive().max(200).optional(),
    centerLat: z.number().min(-90).max(90).optional(),
    centerLon: z.number().min(-180).max(180).optional(),
    requirePhone: z.boolean().default(false),
    provider: z.enum(["overpass", "latino_construction"]).default("overpass"),
  })
  .superRefine((d, context) => {
    if (d.country === "US" && d.state && d.state.length !== 2) context.addIssue({ code: z.ZodIssueCode.custom, path: ["state"], message: "invalid US state" });
    if (d.country === "US" && d.zip && !/^\d{5}$/.test(d.zip)) context.addIssue({ code: z.ZodIssueCode.custom, path: ["zip"], message: "invalid US ZIP" });
    if (d.country === "GB" && d.zip && !/^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i.test(d.zip)) context.addIssue({ code: z.ZodIssueCode.custom, path: ["zip"], message: "invalid UK postcode" });
    if (!(d.city || d.zip || (d.centerLat != null && d.centerLon != null && d.radiusKm != null))) context.addIssue({ code: z.ZodIssueCode.custom, message: "Provide a city, a zip, or center+radiusKm to bound the search." });
  });

export type CreateCampaignInput = z.infer<typeof createCampaignSchema>;

export const leadsQuerySchema = z.object({
  state: z.string().optional(),
  zip: z.string().optional(),
  industry: z.string().optional(),
  source: z.string().optional(),
  task: z.string().uuid().optional(),
  priority: z.enum(["hot", "warm", "cold"]).optional(),
  minScore: z.coerce.number().int().min(0).max(100).optional(),
  service: z.enum(["website", "ads"]).optional(),
  take: z.coerce.number().int().min(1).max(200).default(50),
  skip: z.coerce.number().int().min(0).default(0),
});
