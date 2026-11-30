import { useRef, useState } from "react";
import { Download, LoaderCircle, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function BackupControls() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [downloading, setDownloading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState("");

  async function downloadBackup() {
    setDownloading(true);
    setProgress("Preparando o download completo…");
    try {
      const response = await fetch("/api/owner/backup", {
        credentials: "same-origin", signal: AbortSignal.timeout(30 * 60_000),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error ?? "Não foi possível baixar o backup.");
      }
      setProgress("Recebendo o ZIP completo. Backups grandes podem levar alguns minutos…");
      const reader = response.body?.getReader();
      if (!reader) throw new Error("O servidor não enviou o arquivo.");
      const chunks: Uint8Array<ArrayBuffer>[] = [];
      let received = 0;
      let lastProgress = 0;
      while (true) {
        const next = await reader.read();
        if (next.done) break;
        received += next.value.length;
        chunks.push(new Uint8Array(next.value));
        if (Date.now() - lastProgress > 300) {
          setProgress(`Recebendo backup: ${(received / 1024 / 1024).toFixed(1)} MB…`);
          lastProgress = Date.now();
        }
      }
      const blob = new Blob(chunks, { type: "application/zip" });
      const disposition = response.headers.get("content-disposition") ?? "";
      const filename = disposition.match(/filename="([^"]+)"/)?.[1] ?? "backup-qr.zip";
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Backup completo baixado.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Falha ao baixar backup.");
    } finally {
      setDownloading(false);
      setProgress("");
    }
  }

  async function importBackup(file: File) {
    setImporting(true);
    setProgress("Conferindo o arquivo de backup…");
    const worker = new Worker(new URL("../../lib/backup.worker.ts", import.meta.url), { type: "module" });
    try {
      const result = await new Promise<{ imported: number; skipped: number }>((resolve, reject) => {
        worker.onmessage = ({ data }) => {
          if (data.type === "progress") setProgress(data.message);
          else if (data.type === "done") resolve(data.result);
          else if (data.type === "error") reject(new Error(data.message));
        };
        worker.onerror = () => reject(new Error("Não foi possível processar o backup."));
        worker.postMessage({ file });
      });
      window.dispatchEvent(new CustomEvent("backup-imported"));
      toast.success(
        `Importação concluída: ${result.imported} incluído(s), ${result.skipped} duplicado(s) ignorado(s).`,
        { duration: 7000 },
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Falha ao importar backup.");
    } finally {
      worker.terminate();
      setImporting(false);
      setProgress("");
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <section className="mb-6 flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="max-w-2xl">
        <h2 className="font-medium">Backup e restauração</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          O ZIP contém os quatro tipos de registros, fotos e QR codes em SVG. A importação só
          adiciona dados: duplicados idênticos são ignorados e conflitos interrompem a operação sem
          gravar alterações.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Chaves de API e sessões não são exportadas. Gere novas chaves após restaurar.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Backup em partes: até 25.000 registros e ZIP de até 2 GB, sem o antigo limite de 64 MB.
        </p>
        {progress && <p role="status" aria-live="polite" className="mt-2 text-sm">{progress}</p>}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <Button onClick={downloadBackup} disabled={downloading || importing} variant="secondary">
          {downloading ? <LoaderCircle className="animate-spin" /> : <Download />}
          Baixar backup
        </Button>
        <Button onClick={() => inputRef.current?.click()} disabled={downloading || importing}>
          {importing ? <LoaderCircle className="animate-spin" /> : <Upload />}
          Importar backup
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept=".zip,application/zip"
          className="sr-only"
          aria-label="Selecionar arquivo de backup ZIP"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (!file) return;
            if (
              !window.confirm(
                "A restauração adiciona os registros do backup; não remove nem substitui os atuais. Deseja continuar?",
              )
            ) {
              event.currentTarget.value = "";
              return;
            }
            void importBackup(file);
          }}
        />
      </div>
    </section>
  );
}
