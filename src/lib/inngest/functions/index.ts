import { runScrapeTask } from "./runScrapeTask";
import { runDailyNiche } from "./runDailyNiche";
import { reconcileStuckTasks } from "./reconcileStuckTasks";
import { runEmailEnrichmentBatch } from "./runEmailEnrichmentBatch";
import { runSmartleadSync } from "./smartlead-sync";

// Tope de 5: el plan de Inngest valida todo-o-nada, una sexta función rompe
// la sincronización completa. Trabajo nuevo periódico va como paso de una
// función existente (ej. la captura en volumen dentro de runDailyNiche).
export const functions = [
  runScrapeTask,
  runDailyNiche,
  reconcileStuckTasks,
  runEmailEnrichmentBatch,
  runSmartleadSync,
];
