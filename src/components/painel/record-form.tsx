import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CNH_FIELDS, emptyCnh, type CnhFieldKey } from "@/lib/cnh-fields";
import { toast } from "sonner";
import { ImageUp, Trash2 } from "lucide-react";

export type RecordFormValues = Record<CnhFieldKey, string> & {
  id?: string;
  foto_url?: string | null;
};

export function RecordForm({
  open,
  initial,
  saving,
  onClose,
  onSubmit,
}: {
  open: boolean;
  initial?: RecordFormValues | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (values: RecordFormValues) => void;
}) {
  const [values, setValues] = useState<RecordFormValues>({ ...emptyCnh() });
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) setValues(initial ? { ...emptyCnh(), ...initial } : { ...emptyCnh() });
  }, [open, initial]);

  function set(key: string, value: string) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  function onFile(file: File) {
    if (!file.type.startsWith("image/")) return toast.error("Selecione uma imagem.");
    if (file.size > 2_000_000) return toast.error("A imagem deve ter no máximo 2 MB.");
    const reader = new FileReader();
    reader.onload = () => setValues((v) => ({ ...v, foto_url: String(reader.result) }));
    reader.readAsDataURL(file);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{initial?.id ? "Editar registro" : "Novo registro"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <div className="flex h-[120px] w-[90px] shrink-0 items-center justify-center overflow-hidden rounded border bg-muted">
              {values.foto_url ? (
                <img src={values.foto_url} alt="Foto 3x4" className="h-full w-full object-cover" />
              ) : (
                <span className="text-xs text-muted-foreground">3x4</span>
              )}
            </div>
            <div className="space-y-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
              />
              <div className="flex gap-2">
                <Button type="button" variant="secondary" onClick={() => fileRef.current?.click()}>
                  <ImageUp /> Enviar foto
                </Button>
                {values.foto_url && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setValues((v) => ({ ...v, foto_url: null }))}
                  >
                    <Trash2 /> Remover
                  </Button>
                )}
              </div>
              <Input
                placeholder="ou cole uma URL https da foto"
                value={values.foto_url?.startsWith("http") ? values.foto_url : ""}
                onChange={(e) => set("foto_url", e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {CNH_FIELDS.map((field) => (
              <div key={field.key} className="space-y-1.5">
                <Label htmlFor={field.key} className="text-xs text-muted-foreground">
                  {field.label}
                </Label>
                <Input
                  id={field.key}
                  maxLength={300}
                  value={values[field.key] ?? ""}
                  onChange={(e) => set(field.key, e.target.value)}
                />
              </div>
            ))}
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button
            onClick={() => {
              if (!values.nome.trim()) return toast.error("Informe o nome do condutor.");
              onSubmit(values);
            }}
            disabled={saving}
          >
            {saving ? "Salvando..." : "Salvar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
