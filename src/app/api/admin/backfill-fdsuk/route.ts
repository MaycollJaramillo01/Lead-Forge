import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { queuedLeadFromRow } from "@/lib/outreach/call-queue";

export const dynamic = "force-dynamic";

const CAMPAIGN_ID = "fdsuk-es-2M9xR7QaK4vB";
const TOKEN_HASH = "5888d11f9b6d9c180af740d73fd86f52a57b4ea5cb24a575e7510361edfceff6";
const PHONES = [
  "+12063951021", "+12132613612", "+12132752218", "+12133195224", "+12133256663",
  "+12134442598", "+12134555423", "+12134568359", "+12134937343", "+12136422600",
  "+12136999548", "+12137996059", "+12138803211", "+12812369298", "+12813361888",
  "+12813514237", "+12813578801", "+12813770586", "+12814105757", "+12814456696",
  "+12814779074", "+12814877885", "+12814952606", "+12815012864", "+12816428719",
  "+12818005741", "+12818466665", "+12818470294", "+12819196999", "+12819226411",
  "+13103011818", "+13103400769", "+13103401375", "+13104007647", "+13104055966",
  "+13104253057", "+13104506556", "+13104742967", "+13106921929", "+13106958228",
  "+13108890500", "+13109306258", "+13109358385", "+13232153297", "+13232242700",
  "+13232385292", "+13232509286", "+13232872407", "+13233272114", "+13233631794",
  "+13234308585", "+13234392795", "+13234756128", "+13234909994", "+13235015676",
  "+13235363741", "+13235966586", "+13238799380", "+13239010314", "+13239184868",
  "+13239889640", "+13463716011", "+13464193015", "+13464959169", "+13465613664",
  "+13465940905", "+13466084834", "+13468370007", "+14099964620", "+14243009863",
  "+14244243173", "+14244322678", "+14244537821", "+14245521521", "+14248322994",
  "+14249553503", "+14258794398", "+16267465247", "+17132246808", "+17132613292",
  "+17132661288", "+17132726224", "+17133963431", "+17134658400", "+17134898064",
  "+17134933713", "+17135344889", "+17135456656", "+17135848281", "+17135892293",
  "+17135977516", "+17136227531", "+17136313916", "+17136594709", "+17136788863",
  "+17136999102", "+17137143727", "+17138171769", "+17138406391", "+17139037663",
  "+17139412905", "+17139737554", "+17144907999", "+18002360620", "+18002609986",
  "+18007495765", "+18009037344", "+18009224613", "+18058421296", "+18182791440",
  "+18184249700", "+18184699695", "+18184790511", "+18186299994", "+18187404361",
  "+18187488709", "+18187931060", "+18189462126", "+18322041936", "+18322376070",
  "+18322437494", "+18322614727", "+18322731733", "+18323290469", "+18323297222",
  "+18323823867", "+18323844590", "+18324222299", "+18324669127", "+18324879923",
  "+18326097187", "+18326546040", "+18327184853", "+18327207347", "+18327281821",
  "+18327777077", "+18328933794", "+18329004824", "+18663847519", "+18776247772",
  "+18777929082", "+18887009691", "+18889373663", "+19362473229", "+19492520023",
] as const;

function isAuthorized(request: Request): boolean {
  const actual = createHash("sha256")
    .update(request.headers.get("x-backfill-token") ?? "")
    .digest();
  const expected = Buffer.from(TOKEN_HASH, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function POST(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const endpoint = process.env.CALLTRACKER_INGEST_URL;
  const apiKey = process.env.CALLTRACKER_API_KEY;
  if (!endpoint || !apiKey) {
    return NextResponse.json({ error: "Dialer integration is not configured" }, { status: 500 });
  }

  const sql = getSql();
  const rows = await sql(
    `
      WITH ranked AS (
        SELECT l.*,
               row_number() OVER (
                 PARTITION BY l.phone_e164
                 ORDER BY (l.source = 'google_places') DESC,
                          l.created_at DESC NULLS LAST,
                          l.id DESC
               ) AS campaign_rank
          FROM leads l
         WHERE l.workspace_id = (
                 SELECT id FROM workspaces WHERE slug = 'fds-uk' LIMIT 1
               )
           AND l.phone_e164 = ANY($1::text[])
      )
      SELECT * FROM ranked WHERE campaign_rank = 1 ORDER BY phone_e164
    `,
    [PHONES],
  );

  if (rows.length !== 145) {
    return NextResponse.json(
      { error: `Expected 145 exact leads, found ${rows.length}` },
      { status: 409 },
    );
  }

  const leads = rows.map((row) => ({
    ...queuedLeadFromRow(row),
    segment: "LATINO",
  }));
  const incomplete = leads.filter(
    (lead) => !lead.companyName || !lead.brief.category || !lead.brief.recommendedService,
  );

  if (incomplete.length > 0) {
    return NextResponse.json(
      { error: `${incomplete.length} leads lack required business context` },
      { status: 409 },
    );
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ campaignId: CAMPAIGN_ID, leads }),
    signal: AbortSignal.timeout(60_000),
  });
  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    return NextResponse.json(
      { error: `Call Tracker returned ${response.status}`, detail: payload },
      { status: 502 },
    );
  }

  return NextResponse.json({
    campaignId: CAMPAIGN_ID,
    selected: rows.length,
    sent: leads.length,
    identified: leads.filter((lead) => Boolean(lead.companyName)).length,
    categorized: leads.filter((lead) => Boolean(lead.brief.category)).length,
    serviceReady: leads.filter((lead) => Boolean(lead.brief.recommendedService)).length,
    dialer: payload,
  });
}
