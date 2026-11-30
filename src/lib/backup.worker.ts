import { restoreBackup } from "./backup-client";

self.onmessage = async (event: MessageEvent<{ file: File }>) => {
  try {
    const result = await restoreBackup(event.data.file, (message) => self.postMessage({ type: "progress", message }));
    self.postMessage({ type: "done", result });
  } catch (error) {
    self.postMessage({ type: "error", message: error instanceof Error ? error.message : "Falha na restauração." });
  }
};
