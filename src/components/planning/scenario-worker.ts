import {
  calculate,
  type WorkerBase,
  type WorkerRequest,
} from "./scenario-calculation";

/** The schedule can take over a second; it runs here so ticking never stalls. */
let base: WorkerBase | null = null;
self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const message = event.data;
  if ("base" in message) {
    base = message.base;
    return;
  }
  try {
    self.postMessage({
      job: message.job,
      outcome: calculate(base!, message.rows),
    });
  } catch (e) {
    self.postMessage({
      job: message.job,
      error: e instanceof Error ? e.message : "Calculation failed",
    });
  }
};
// Messages sent before this module loads can be lost, so the page waits for it.
self.postMessage({ ready: true });
