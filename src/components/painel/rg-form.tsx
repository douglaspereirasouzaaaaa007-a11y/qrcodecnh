import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RG_FIELDS, emptyRg, type RgFieldKey } from "@/lib/rg-fields";
import { toast } from "sonner";
import { ImageUp, Trash2 } from "lucide-react";

export type RgFormValues = Record<RgFieldKey, string> & {
  id?: string;
  digital_1_url?: string | null;
  digital_2_url?: string | null;
};

function emptyForm(): RgFormValues {
  return { ...emptyRg(), digital_1_url: null, digital_2_url: null };
}

function DigitalSlot({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string | null | undefined;
  onChange: (v: string | null) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);

  function onFile(file: File) {
    if (!file.type.startsWith("image/")) return toast.error("Selecione uma imagem.");
    if (file.size > 2_000_000) return toast.error("A imagem deve ter no máximo 2 MB.");
    const reader = new FileReader();
    reader.onload = () => onChange(String(reader.result));
    reader.readAsDataURL(file);
  }

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className="flex h-20 w-16 shrink-0 items-center justify-center overflow-hidden rounded border bg-muted">
        {value ? (
          <img src={value} alt={label} className="h-full w-full object-cover" />
        ) : (
          <span className="text-[10px] text-muted-foreground text-center leading-tight px-1">digital</span>
        )}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
      />
      <div className="flex gap-1">
        <Button type="button" variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
          <ImageUp className="size-3.5" />
        </Button>
        {value && (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
            <Trash2 className="size-3.5" />
          </Button>
        )}
      </div>
      <Input
        placeholder="URL da imagem"
        className="text-xs"
        value={value?.startsWith("http") ? value : ""}
        onChange={(e) => onChange(e.target.value || null)}
      />
    </div>
  );
}

export function RgForm({
  open,
  initial,
  saving,
  onClose,
  onSubmit,
}: {
  open: boolean;
  initial?: RgFormValues | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (values: RgFormValues) => void;
}) {
  const [values, setValues] = useState<RgFormValues>(emptyForm());

  useEffect(() => {
    if (open) setValues(initial ? { ...emptyForm(), ...initial } : emptyForm());
  }, [open, initial]);

  function set(key: string, value: string) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{initial?.id ? "Editar RG" : "Novo RG"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          {/* Fingerprint slots */}
          <div className="flex gap-6">
            <DigitalSlot
              label="Digital 1"
              value={values.digital_1_url}
              onChange={(v) => setValues((prev) => ({ ...prev, digital_1_url: v }))}
            />
            <DigitalSlot
              label="Digital 2"
              value={values.digital_2_url}
              onChange={(v) => setValues((prev) => ({ ...prev, digital_2_url: v }))}
            />
          </div>

          {/* Fields */}
          <div className="grid gap-4 sm:grid-cols-2">
            {RG_FIELDS.map((field) => (
              <div key={field.key} className="space-y-1.5">
                <Label htmlFor={`rg-${field.key}`} className="text-xs text-muted-foreground">
                  {field.label}
                </Label>
                <Input
                  id={`rg-${field.key}`}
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
              if (!values.nome.trim()) return toast.error("Informe o nome.");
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
