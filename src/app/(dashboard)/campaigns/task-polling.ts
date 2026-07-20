import { useCallback, useEffect, useRef } from "react";

export interface TaskSnapshot {
  id: string;
  status: "queued" | "running" | "completed" | "error";
  leads_count: number | null;
  review_reason: string | null;
}

const wait = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

export async function pollTask(
  taskId: string,
  onUpdate: (task: TaskSnapshot) => void,
  signal?: AbortSignal,
): Promise<TaskSnapshot> {
  for (let attempt = 0; attempt < 150; attempt += 1) {
    if (signal?.aborted) throw new DOMException("Polling aborted", "AbortError");
    const response = await fetch(`/api/tasks?id=${encodeURIComponent(taskId)}`, {
      cache: "no-store",
      signal,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error ?? "No se pudo consultar la tarea");
    const task = payload.task as TaskSnapshot;
    onUpdate(task);
    if (task.status === "completed" || task.status === "error") return task;
    await wait(2_000);
  }
  throw new Error("La tarea sigue ejecutándose; puedes revisar el historial más tarde.");
}

export function useTaskPolling() {
  const controllers = useRef(new Map<string, AbortController>());

  useEffect(() => () => {
    for (const controller of controllers.current.values()) controller.abort();
    controllers.current.clear();
  }, []);

  return useCallback((
    taskId: string,
    onUpdate: (task: TaskSnapshot) => void,
    onError: (error: unknown) => void,
  ) => {
    controllers.current.get(taskId)?.abort();
    const controller = new AbortController();
    controllers.current.set(taskId, controller);
    void pollTask(taskId, onUpdate, controller.signal)
      .catch((error) => {
        if (!controller.signal.aborted) onError(error);
      })
      .finally(() => {
        if (controllers.current.get(taskId) === controller) {
          controllers.current.delete(taskId);
        }
      });
  }, []);
}
