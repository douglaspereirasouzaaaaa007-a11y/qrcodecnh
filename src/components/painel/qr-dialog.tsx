import { useEffect, useState } from "react";
import { QR_IMAGE_SIZE, qrDataUrl } from "@/lib/qr-code";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Copy, Download } from "lucide-react";
import { toast } from "sonner";

export function QrDialog({
  url,
  nome,
  onClose,
}: {
  url: string | null;
  nome?: string;
  onClose: () => void;
}) {
  const [dataUrl, setDataUrl] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setDataUrl("");
    setFailed(false);
    if (url) {
      qrDataUrl(url).then(
        (image) => {
          if (!cancelled) setDataUrl(image);
        },
        () => {
          if (!cancelled) {
            setFailed(true);
            toast.error("Não foi possível gerar o QR Code. Feche e tente novamente.");
          }
        },
      );
    }
    return () => {
      cancelled = true;
    };
  }, [url]);

  return (
    <Dialog open={Boolean(url)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>QR Code {nome ? `— ${nome}` : ""}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col items-center gap-4">
          {dataUrl ? (
            <img
              src={dataUrl}
              alt="QR code do registro"
              width={QR_IMAGE_SIZE}
              height={QR_IMAGE_SIZE}
              className="aspect-square w-[186px] max-w-full bg-white min-[400px]:w-[279px]"
              style={{ imageRendering: "pixelated" }}
            />
          ) : failed ? (
            <p role="alert" className="py-8 text-sm text-destructive">
              Falha ao gerar o QR Code. Feche e tente novamente.
            </p>
          ) : (
            <div className="size-56 animate-pulse rounded-lg bg-muted" />
          )}
          <Input
            readOnly
            value={url ?? ""}
            className="text-xs"
            onFocus={(e) => e.target.select()}
          />
          <div className="flex w-full gap-2">
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => {
                navigator.clipboard.writeText(url ?? "");
                toast.success("Link copiado.");
              }}
            >
              <Copy /> Copiar link
            </Button>
            {dataUrl ? (
              <Button asChild className="flex-1">
                <a href={dataUrl} download={`qrcode-${encodeURIComponent(nome ?? "doc")}.png`}>
                  <Download /> Baixar
                </a>
              </Button>
            ) : (
              <Button disabled className="flex-1">
                <Download /> Baixar
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
