import { describe, expect, it } from "vitest";
import { buildLeadsQueryConditions } from "@/lib/leads/query-conditions";
import {
  LEAD_LANGUAGE_SELECT_SQL,
  SPANISH_LANGUAGE_SIGNAL_SQL,
  leadLanguageConditionSql,
} from "@/lib/leads/language";
import { leadsQuerySchema } from "@/lib/validation";

describe("lead language filtering", () => {
  it("recognizes the stored public Spanish-language signals", () => {
    expect(SPANISH_LANGUAGE_SIGNAL_SQL).toContain("señal pública:");
    expect(SPANISH_LANGUAGE_SIGNAL_SQL).toContain("audienceLanguage");
    expect(SPANISH_LANGUAGE_SIGNAL_SQL).toContain("name:es");
    expect(SPANISH_LANGUAGE_SIGNAL_SQL).toContain("language");
    expect(LEAD_LANGUAGE_SELECT_SQL).toContain("THEN 'es'");
  });

  it("adds Spanish and English conditions without shifting SQL parameters", () => {
    const spanish = buildLeadsQueryConditions({ workspaceId: "workspace-1", language: "es" });
    const english = buildLeadsQueryConditions({ workspaceId: "workspace-1", language: "en" });

    expect(spanish.conditions).toContain(leadLanguageConditionSql("es"));
    expect(english.conditions).toContain(leadLanguageConditionSql("en"));
    expect(spanish.values).toEqual(["workspace-1"]);
    expect(english.values).toEqual(["workspace-1"]);
    expect(spanish.index).toBe(2);
    expect(english.index).toBe(2);
  });

  it("accepts only the supported language filters", () => {
    expect(leadsQuerySchema.parse({ language: "es" }).language).toBe("es");
    expect(leadsQuerySchema.parse({ language: "en" }).language).toBe("en");
    expect(leadsQuerySchema.parse({}).language).toBe("all");
    expect(leadsQuerySchema.safeParse({ language: "fr" }).success).toBe(false);
  });
});
