import { EventSchemas, Inngest } from "inngest";

type Events = {
  "scrape/task.requested": { data: { taskId: string } };
  "email/enrichment.batch.requested": { data: { limit: number; requestedBy?: string } };
  "smartlead/sync.requested": {
    data: { runId?: string; campaignId: string; limit: number; requestedBy?: string };
  };
};

export const inngest = new Inngest({
  id: "leadforge",
  eventKey: process.env.INNGEST_EVENT_KEY?.trim() || undefined,
  schemas: new EventSchemas().fromRecord<Events>(),
});
