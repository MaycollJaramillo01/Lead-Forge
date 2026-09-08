import { z } from "zod";
import { INDUSTRIES } from "@/lib/industry/map";

const industrySlugs = INDUSTRIES.map((i) => i.slug) as [string, ...string[]];

export const createCampaignSchema = z
  .object({
    name: z.string().min(1).optional(),
    industry: z.enum(industrySlugs),
    country: z.enum(["US", "GB", "CA", "ES"]).default("US"),
    state: z.string().min(1).max(100).optional(),
    city: z.string().min(1).optional(),
    zip: z.string().max(10).optional(),
    county: z.string().optional(),
    radiusKm: z.number().int().positive().max(200).optional(),
    centerLat: z.number().min(-90).max(90).optional(),
    centerLon: z.number().min(-180).max(180).optional(),
    requirePhone: z.boolean().default(false),
    requireLatinoAudienceSignal: z.boolean().default(false),
    dailyNicheKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    provider: z.enum(["overpass", "latino_construction"]).default("overpass"),
  })
  .superRefine((d, context) => {
    if (d.country === "US" && d.state && d.state.length !== 2) context.addIssue({ code: z.ZodIssueCode.custom, path: ["state"], message: "invalid US state" });
    if (d.country === "US" && d.zip && !/^\d{5}$/.test(d.zip)) context.addIssue({ code: z.ZodIssueCode.custom, path: ["zip"], message: "invalid US ZIP" });
    if (d.country === "GB" && d.zip && !/^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i.test(d.zip)) context.addIssue({ code: z.ZodIssueCode.custom, path: ["zip"], message: "invalid UK postcode" });
    // Provincia canadiense: código de 2 letras (ON, QC, BC...), igual que US.
    if (d.country === "CA" && d.state && d.state.length !== 2) context.addIssue({ code: z.ZodIssueCode.custom, path: ["state"], message: "invalid Canadian province" });
    if (d.country === "CA" && d.zip && !/^[A-Z]\d[A-Z]\s*\d[A-Z]\d$/i.test(d.zip)) context.addIssue({ code: z.ZodIssueCode.custom, path: ["zip"], message: "invalid Canadian postal code" });
    // España: el "state" es la provincia por nombre (Illes Balears, Málaga...),
    // no un código de 2 letras. El CP son 5 dígitos y los dos primeros son el
    // código de provincia: 01-52, así que 00xxx y 53xxx+ no existen.
    if (d.country === "ES" && d.zip && !/^(0[1-9]|[1-4]\d|5[0-2])\d{3}$/.test(d.zip)) context.addIssue({ code: z.ZodIssueCode.custom, path: ["zip"], message: "invalid Spanish postal code" });
    if (!(d.city || d.zip || (d.centerLat != null && d.centerLon != null && d.radiusKm != null))) context.addIssue({ code: z.ZodIssueCode.custom, message: "Provide a city, a zip, or center+radiusKm to bound the search." });
  });

export type CreateCampaignInput = z.infer<typeof createCampaignSchema>;

export const leadsQuerySchema = z.object({
  state: z.string().optional(),
  zip: z.string().optional(),
  industry: z.string().optional(),
  source: z.string().optional(),
  language: z.enum(["all", "es", "en"]).default("all"),
  task: z.string().uuid().optional(),
  priority: z.string().optional().transform((value, context) => {
    if (!value) return undefined;
    const priorities = value.split(",").filter(Boolean);
    if (!priorities.every((item) => ["critical", "high", "medium", "low", "hot", "warm", "cold"].includes(item))) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: "invalid priority" });
      return z.NEVER;
    }
    return priorities;
  }),
  minScore: z.coerce.number().int().min(0).max(100).optional(),
  minPainScore: z.coerce.number().int().min(0).max(100).optional(),
  maxPainScore: z.coerce.number().int().min(0).max(100).optional(),
  category: z.string().max(120).optional(),
  location: z.string().max(120).optional(),
  hasWebsite: z.enum(["true", "false"]).optional().transform((value) => value == null ? undefined : value === "true"),
  hasSsl: z.enum(["true", "false"]).optional().transform((value) => value == null ? undefined : value === "true"),
  maxPageSpeed: z.coerce.number().int().min(0).max(100).optional(),
  enrichmentStatus: z.enum(["pending", "processing", "completed", "failed"]).optional(),
  channel: z.enum(["all", "email", "call", "both", "none"]).default("all"),
  emailVerificationStatus: z.enum(["unverified", "mx_valid", "verified", "risky", "invalid"]).optional(),
  dncStatus: z.enum(["not_checked", "clear", "matched", "error"]).optional(),
  outreachStatus: z.enum(["not_contacted", "reserved", "contacted", "replied", "do_not_contact"]).optional(),
  format: z.enum(["all", "email", "call", "dnc"]).default("all"),
  reserve: z.enum(["true", "false"]).optional().transform((value) => value == null ? undefined : value === "true"),
  maxRows: z.coerce.number().int().min(1).max(25_000).default(25_000),
  sort: z.enum(["pain_score", "rating", "reviews_count", "created_at"]).default("pain_score"),
  direction: z.enum(["asc", "desc"]).default("desc"),
  service: z.string().max(255).optional(),
  take: z.coerce.number().int().min(1).max(200).default(50),
  skip: z.coerce.number().int().min(0).default(0),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
});
