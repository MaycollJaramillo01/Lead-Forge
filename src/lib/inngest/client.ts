import { EventSchemas, Inngest } from "inngest";

type Events = {
  // scrape/task.requested no lleva workspaceId: la subcuenta ya vive en la
  // fila de scrape_tasks y el runner la lee de ahi.
  "scrape/task.requested": { data: { taskId: string } };
  "email/enrichment.batch.requested": {
    data: { limit: number; workspaceId?: string; requestedBy?: string };
  };
  "smartlead/sync.requested": {
    data: {
      runId?: string;
      campaignId: string;
      workspaceId: string;
      limit: number;
      segmentId: string;
      requestedBy?: string;
    };
  };
};

export const inngest = new Inngest({
  id: "leadforge",
  eventKey: process.env.INNGEST_EVENT_KEY?.trim() || undefined,
  schemas: new EventSchemas().fromRecord<Events>(),
});
