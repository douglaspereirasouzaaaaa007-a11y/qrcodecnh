import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CRLV_FIELDS, emptyCrlv, type CrlvFieldKey } from "@/lib/crlv-fields";
import { toast } from "sonner";

export type CrlvFormValues = Record<CrlvFieldKey, string> & {
  id?: string;
};

function emptyForm(): CrlvFormValues {
  return { ...emptyCrlv() };
}

export function CrlvForm({
  open,
  initial,
  saving,
  onClose,
  onSubmit,
}: {
  open: boolean;
  initial?: CrlvFormValues | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (values: CrlvFormValues) => void;
}) {
  const [values, setValues] = useState<CrlvFormValues>(emptyForm());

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
          <DialogTitle>{initial?.id ? "Editar CRLV" : "Novo CRLV"}</DialogTitle>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          {CRLV_FIELDS.map((field) => (
            <div key={field.key} className="space-y-1.5">
              <Label htmlFor={`crlv-${field.key}`} className="text-xs text-muted-foreground">
                {field.label}
              </Label>
              <Input
                id={`crlv-${field.key}`}
                maxLength={300}
                value={values[field.key] ?? ""}
                onChange={(e) => set(field.key, e.target.value)}
              />
            </div>
          ))}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button
            onClick={() => {
              if (!values.placa.trim()) return toast.error("Informe a placa.");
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
