import { EventSchemas, Inngest } from "inngest";

type Events = {
  "scrape/task.requested": { data: { taskId: string } };
};

export const inngest = new Inngest({
  id: "leadforge",
  schemas: new EventSchemas().fromRecord<Events>(),
});
