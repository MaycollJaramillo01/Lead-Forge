# LeadForge campaign launch readiness

Last reviewed: 2026-07-28. This is an operational checklist, not legal advice.
Confirm the final campaign and target jurisdictions with qualified counsel.

## Channel contract implemented by LeadForge

- `email`: a normalized address exists and `email_verification_status =
  'verified'`; MX-only addresses are **not** campaign-ready.
- `call`: an E.164 number exists but there is no campaign-ready email.
- `both`: both are available. LeadForge deterministically prefers a verified
  decision-maker email; otherwise it prefers a call.
- Campaign exports reserve a lead in one channel with `outreach_status =
  'reserved'`, `outreach_channel`, and `outreach_batch_id`. The same lead cannot
  be claimed by the other channel until the batch is released.
- `contact_suppressions` is checked by every campaign export.
- Call exports require `dnc_status = 'clear'` and a resolved IANA timezone.

## Email: minimum US requirements

CAN-SPAM covers commercial B2B email. Before the first send:

1. From, To, Reply-To, domain, and routing information accurately identify the
   sender.
2. The subject accurately reflects the message; no deceptive subject.
3. Clearly identify the message as an advertisement.
4. Include the sender's valid physical postal address.
5. Include a clear, working unsubscribe method. Keep it operational for at
   least 30 days after the send and honor requests within 10 business days.
6. Add every opt-out to `contact_suppressions` before the next send. Do not
   transfer opted-out addresses except to a vendor helping with compliance.
7. Monitor the sending vendor: outsourcing does not transfer legal
   responsibility.

Source: [FTC CAN-SPAM compliance guide](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business).

System gaps that still block a real send:

- `OUTREACH_PHYSICAL_ADDRESS` is not configured or rendered by LeadForge.
- `OUTREACH_UNSUBSCRIBE_URL` and an unsubscribe handler are not implemented.
- No sending integration currently posts opt-outs back to
  `contact_suppressions`.
- SPF, DKIM, DMARC, sending-domain warm-up, and vendor-side suppression must be
  verified in the selected sending platform.

### UK email

Do not treat CAN-SPAM as sufficient for UK leads. PECR and UK GDPR apply.
Corporate subscribers can have different rules from individuals, sole traders,
and some partnerships; a public personal address is not blanket consent.
Separate those subscriber types and obtain legal review before exporting UK
email. Source: [ICO electronic-mail guidance](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-direct-marketing-using-electronic-mail/).

## Calls: US minimum controls

Use manual, live-agent calls only unless counsel approves the exact automated
or prerecorded workflow. Before each call batch:

1. Normalize to E.164 and resolve the called party's local timezone.
2. Scrub conservatively against the National Do Not Call Registry and the
   operator's entity-specific DNC list. Use registry data no more than 31 days
   old and retain source/date evidence in `dnc_source` / `dnc_checked_at`.
3. Call only from 08:00 through 20:59 local time. LeadForge uses the conservative
   08:00–21:00 window and refuses unresolved timezone records.
4. Identify the caller and sales purpose promptly, transmit Caller ID, and
   honor an immediate "do not call" request by writing a phone suppression.
5. Retain the written DNC procedure, agent training record, scrub evidence, and
   call disposition. State laws may be stricter.

The FTC notes a B2B exemption from the National Registry provisions for many
live B2B calls, but it is unsafe to assume every scraped number is a business
line: sole traders, home offices, and mobile numbers can be mixed into this
dataset. LeadForge therefore requires a `clear` result before dialer export.

Sources: [FTC Telemarketing Sales Rule guide](https://www.ftc.gov/business-guidance/resources/complying-telemarketing-sales-rule),
[FCC telephone-solicitation rules](https://www.ecfr.gov/current/title-47/chapter-I/subchapter-B/part-64/subpart-L/section-64.1200).

### UK calls

Screen UK B2B numbers against both TPS and CTPS plus the entity-specific DNC
list, identify the caller, display a callback number, and provide contact
details when asked. Source: [ICO B2B marketing guidance](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/business-to-business-marketing/).

`dnc_source` must identify the jurisdiction and dataset (for example,
`US_NATIONAL_DNC_2026-07-28` or `UK_TPS_CTPS_2026-07-28`).

## Email verification and budget decision

MX validates only the receiving domain, not the mailbox. LeadForge stores MX
passes as `mx_valid`, keeps them out of campaign exports, and promotes a result
to `verified` only when Hunter reports a valid mailbox status as well.

Recommended starting configuration:

```dotenv
BUDGET_HUNTER_MONTHLY=2000
EMAIL_ENRICHMENT_DAILY_LIMIT=67
```

At the pricing reviewed on 2026-07-28, Hunter Starter is $49 month-to-month
with 2,000 unified credits. Growth is $149/month with 10,000 credits. Hunter
counts Domain Search and verification differently, while LeadForge's internal
cap deliberately counts request reservations conservatively. Source:
[Hunter pricing](https://hunter.io/pricing/).

Use the same Hunter verifier or a dedicated verifier immediately before send
for every `mx_valid` / stale record. ZeroBounce is a reasonable independent
second stage when catch-all, abuse, and spam-trap classification matters; its
current minimum is 2,000 validations for $39. Source:
[ZeroBounce verification pricing](https://www.zerobounce.net/docs/frequently-asked-questions/billing-and-payments/how-is-pricing-determined-for-email-verification).

## Launch-day checklist

### Email

- [ ] Hunter plan purchased and production budget set to the same allowance.
- [ ] Batch has no `processing` rows older than 15 minutes.
- [ ] Export contains only `email_verification_status = verified`.
- [ ] Physical postal address is present in every message.
- [ ] Accurate sender identity and non-deceptive subjects approved.
- [ ] Unsubscribe link/reply path tested end-to-end.
- [ ] Opt-out reaches `contact_suppressions` before the next send.
- [ ] SPF, DKIM, DMARC, warm-up, bounce handling, and vendor suppression pass.
- [ ] UK recipients separately reviewed under PECR/UK GDPR.

### Calls

- [ ] Every exported number is E.164.
- [ ] US list has current National/entity DNC evidence; UK list has TPS/CTPS
      and entity DNC evidence.
- [ ] `dnc_checked_at` is within 31 days and `dnc_status = clear`.
- [ ] Timezone is resolved and dialer enforces 08:00–21:00 local time.
- [ ] Caller ID, caller identity, sales-purpose disclosure, and callback path work.
- [ ] Agent can record "do not call" immediately into suppression.
- [ ] No autodialed/prerecorded/artificial-voice flow without specific legal
      approval and required consent.
- [ ] Batch is marked contacted or released after dialer import.
