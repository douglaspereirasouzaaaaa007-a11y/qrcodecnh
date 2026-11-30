import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { listPanelRecords, loadDocumentForEditing } from "@/lib/panel-records";
import { RecordPagination } from "@/components/painel/record-pagination";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

// CNH
import {
  amIOwner,
  createApiKey,
  deleteApiKey,
  deleteRecord,
  listApiKeys,
  logoutOwner,
  saveRecord,
  setApiKeyRevoked,
} from "@/lib/cnh.functions";
// RG
import { saveRg, deleteRgRecord } from "@/lib/rg.functions";
// CHN
import { saveChn, deleteChnRecord } from "@/lib/chn.functions";
// CRLV
import { saveCrlv, deleteCrlvRecord } from "@/lib/crlv.functions";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { RecordForm, type RecordFormValues } from "@/components/painel/record-form";
import { BackupControls } from "@/components/painel/backup-controls";
import { RgForm, type RgFormValues } from "@/components/painel/rg-form";
import { ChnForm, type ChnFormValues } from "@/components/painel/chn-form";
import { CrlvForm, type CrlvFormValues } from "@/components/painel/crlv-form";
import { QrDialog } from "@/components/painel/qr-dialog";
import { ApiDocs } from "@/components/painel/api-docs";
import { CNH_FIELDS } from "@/lib/cnh-fields";
import { publicRecordUrl, publicRgUrl, publicChnUrl, publicCrlvUrl } from "@/lib/site";
import { toast } from "sonner";
import {
  Copy,
  ExternalLink,
  KeyRound,
  LogOut,
  Pencil,
  Plus,
  QrCode,
  Search,
  Trash2,
} from "lucide-react";

export const Route = createFileRoute("/painel")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Painel do dono | Central de QR Code" },
      { name: "description", content: "Gerencie registros de CNH, RG, CHN, CRLV, QR codes e chaves de API." },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: Painel,
});

// ─── Shared card action buttons ────────────────────────────────────────────
function RecordActions({
  onQr,
  pageHref,
  onEdit,
  onDelete,
}: {
  onQr: () => void;
  pageHref: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" size="sm" onClick={onQr}>
        <QrCode /> QR
      </Button>
      <Button variant="ghost" size="sm" asChild>
        <a href={pageHref} target="_blank" rel="noreferrer">
          <ExternalLink /> Página
        </a>
      </Button>
      <Button variant="ghost" size="sm" onClick={onEdit}>
        <Pencil /> Editar
      </Button>
      <Button
        variant="ghost"
        size="sm"
        className="text-destructive hover:text-destructive"
        onClick={onDelete}
      >
        <Trash2 /> Remover
      </Button>
    </div>
  );
}

// ─── Empty / loading states ─────────────────────────────────────────────────
function EmptyState() {
  return (
    <div className="rounded-xl border border-dashed py-16 text-center">
      <p className="text-sm text-muted-foreground">Nenhum registro por aqui ainda.</p>
    </div>
  );
}

// ─── CNH tab ────────────────────────────────────────────────────────────────
function CnhTab({ isOwner }: { isOwner: boolean }) {
  const qc = useQueryClient();
  const fetchRecords = useServerFn(listPanelRecords);
  const save = useServerFn(saveRecord);
  const remove = useServerFn(deleteRecord);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RecordFormValues | null>(null);
  const [qrUrl, setQrUrl] = useState<{ url: string; nome: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; nome: string } | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => { setDebouncedSearch(search); setPage(0); }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const recordsQuery = useQuery({
    queryKey: ["cnh-records", page, debouncedSearch],
    queryFn: () => fetchRecords({ data: { kind: "cnh", page, search: debouncedSearch }, signal: AbortSignal.timeout(30_000) }),
    enabled: isOwner,
    retry: false,
    staleTime: 30_000,
  });

  const saveMutation = useMutation({
    mutationFn: (values: RecordFormValues) => save({ data: values }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cnh-records"] });
      setFormOpen(false);
      setEditing(null);
      toast.success("Registro salvo.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cnh-records"] });
      setConfirmDelete(null);
      toast.success("Registro removido.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const records = (recordsQuery.data?.records ?? []) as any[];
  const filtered = records;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-56">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome, CPF, registro..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Button onClick={() => { setEditing(null); setFormOpen(true); }}>
          <Plus /> Novo CNH
        </Button>
      </div>

      {recordsQuery.isLoading ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Carregando...</p>
      ) : recordsQuery.isError ? (
        <div role="alert" className="rounded border p-4 text-destructive">
          Não foi possível carregar os registros. {recordsQuery.error.message}
          <Button variant="outline" onClick={() => recordsQuery.refetch()}>Tentar novamente</Button>
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="grid gap-3">
          {filtered.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-4 rounded-xl border bg-card p-4">
              <div className="h-16 w-12 shrink-0 overflow-hidden rounded border bg-muted">
                {r.foto_url && <img loading="lazy" src={r.foto_url} alt={r.nome} className="h-full w-full object-cover" />}
              </div>
              <div className="min-w-40 flex-1">
                <p className="font-medium">{r.nome || "Sem nome"}</p>
                <p className="text-sm text-muted-foreground">
                  {r.cpf || "—"} · Reg. {r.nro_registro || "—"} · {r.cat_hab || "—"}
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <Badge variant="secondary">{r.origem === "api" ? "via API" : "painel"}</Badge>
                  <span className="text-xs text-muted-foreground">
                    {new Date(r.created_at).toLocaleString("pt-BR")}
                  </span>
                </div>
              </div>
              <RecordActions
                onQr={() => setQrUrl({ url: publicRecordUrl(r.public_code), nome: r.nome })}
                pageHref={`/c/${r.public_code}`}
                onEdit={() => { void loadDocumentForEditing("cnh", r.id).then((record) => { setEditing(record); setFormOpen(true); }).catch((error) => toast.error(error.message)); }}
                onDelete={() => setConfirmDelete({ id: r.id, nome: r.nome })}
              />
            </div>
          ))}
        </div>
      )}

      <RecordPagination page={page} hasMore={recordsQuery.data?.hasMore ?? false} onPage={setPage} busy={recordsQuery.isFetching} />
      <RecordForm
        open={formOpen}
        initial={editing}
        saving={saveMutation.isPending}
        onClose={() => { setFormOpen(false); setEditing(null); }}
        onSubmit={(values) => saveMutation.mutate(values)}
      />

      <QrDialog url={qrUrl?.url ?? null} nome={qrUrl?.nome} onClose={() => setQrUrl(null)} />

      <AlertDialog open={Boolean(confirmDelete)} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover registro?</AlertDialogTitle>
            <AlertDialogDescription>
              O registro de {confirmDelete?.nome || "condutor"} e o QR code correspondente deixarão de
              funcionar. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirmDelete && deleteMutation.mutate(confirmDelete.id)}>
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ─── RG tab ─────────────────────────────────────────────────────────────────
function RgTab({ isOwner }: { isOwner: boolean }) {
  const [page, setPage] = useState(0);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const qc = useQueryClient();
  const fetchRecords = useServerFn(listPanelRecords);
  const save = useServerFn(saveRg);
  const remove = useServerFn(deleteRgRecord);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RgFormValues | null>(null);
  const [qrUrl, setQrUrl] = useState<{ url: string; nome: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; nome: string } | null>(null);
  const [search, setSearch] = useState("");

  const recordsQuery = useQuery({
    queryKey: ["rg-records", page, debouncedSearch],
    queryFn: () => fetchRecords({ data: { kind: "rg", page, search: debouncedSearch }, signal: AbortSignal.timeout(30_000) }),
    enabled: isOwner,
    retry: false,
    staleTime: 30_000,
  });
  useEffect(() => {
    const timer = setTimeout(() => { setDebouncedSearch(search); setPage(0); }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const saveMutation = useMutation({
    mutationFn: (values: RgFormValues) => save({ data: values as any }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rg-records"] });
      setFormOpen(false);
      setEditing(null);
      toast.success("Registro salvo.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rg-records"] });
      setConfirmDelete(null);
      toast.success("Registro removido.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const records = (recordsQuery.data?.records ?? []) as any[];
  const filtered = records;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-56">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome ou RG/CPF..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Button onClick={() => { setEditing(null); setFormOpen(true); }}>
          <Plus /> Novo RG
        </Button>
      </div>

      {recordsQuery.isLoading ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Carregando...</p>
      ) : recordsQuery.isError ? (
        <div role="alert" className="rounded border p-4 text-destructive">
          Não foi possível carregar os registros. {recordsQuery.error.message}
          <Button variant="outline" onClick={() => recordsQuery.refetch()}>Tentar novamente</Button>
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="grid gap-3">
          {filtered.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-4 rounded-xl border bg-card p-4">
              <div className="min-w-40 flex-1">
                <p className="font-medium">{r.nome || "Sem nome"}</p>
                <p className="text-sm text-muted-foreground">
                  {r.rg_cpf || "—"} · {r.data_nascimento || "—"} · {r.orgao_expedidor || "—"}
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <Badge variant="secondary">{r.origem === "api" ? "via API" : "painel"}</Badge>
                  <span className="text-xs text-muted-foreground">
                    {new Date(r.created_at).toLocaleString("pt-BR")}
                  </span>
                </div>
              </div>
              <RecordActions
                onQr={() => setQrUrl({ url: publicRgUrl(r.public_code), nome: r.nome })}
                pageHref={`/r/${r.public_code}`}
                onEdit={() => { void loadDocumentForEditing("rg", r.id).then((record) => { setEditing(record); setFormOpen(true); }).catch((error) => toast.error(error.message)); }}
                onDelete={() => setConfirmDelete({ id: r.id, nome: r.nome })}
              />
            </div>
          ))}
        </div>
      )}

      <RecordPagination page={page} hasMore={recordsQuery.data?.hasMore ?? false} onPage={setPage} busy={recordsQuery.isFetching} />
      <RgForm
        open={formOpen}
        initial={editing}
        saving={saveMutation.isPending}
        onClose={() => { setFormOpen(false); setEditing(null); }}
        onSubmit={(values) => saveMutation.mutate(values)}
      />

      <QrDialog url={qrUrl?.url ?? null} nome={qrUrl?.nome} onClose={() => setQrUrl(null)} />

      <AlertDialog open={Boolean(confirmDelete)} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover registro?</AlertDialogTitle>
            <AlertDialogDescription>
              O registro de {confirmDelete?.nome || "titular"} e o QR code correspondente deixarão de
              funcionar. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirmDelete && deleteMutation.mutate(confirmDelete.id)}>
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ─── CHN tab ────────────────────────────────────────────────────────────────
function ChnTab({ isOwner }: { isOwner: boolean }) {
  const [page, setPage] = useState(0);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const qc = useQueryClient();
  const fetchRecords = useServerFn(listPanelRecords);
  const save = useServerFn(saveChn);
  const remove = useServerFn(deleteChnRecord);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ChnFormValues | null>(null);
  const [qrUrl, setQrUrl] = useState<{ url: string; nome: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; nome: string } | null>(null);
  const [search, setSearch] = useState("");

  const recordsQuery = useQuery({
    queryKey: ["chn-records", page, debouncedSearch],
    queryFn: () => fetchRecords({ data: { kind: "chn", page, search: debouncedSearch }, signal: AbortSignal.timeout(30_000) }),
    enabled: isOwner,
    retry: false,
    staleTime: 30_000,
  });
  useEffect(() => {
    const timer = setTimeout(() => { setDebouncedSearch(search); setPage(0); }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const saveMutation = useMutation({
    mutationFn: (values: ChnFormValues) => save({ data: values as any }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["chn-records"] });
      setFormOpen(false);
      setEditing(null);
      toast.success("Registro salvo.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["chn-records"] });
      setConfirmDelete(null);
      toast.success("Registro removido.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const records = (recordsQuery.data?.records ?? []) as any[];
  const filtered = records;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-56">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome, CPF ou inscrição..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Button onClick={() => { setEditing(null); setFormOpen(true); }}>
          <Plus /> Nova CHN
        </Button>
      </div>

      {recordsQuery.isLoading ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Carregando...</p>
      ) : recordsQuery.isError ? (
        <div role="alert" className="rounded border p-4 text-destructive">
          Não foi possível carregar os registros. {recordsQuery.error.message}
          <Button variant="outline" onClick={() => recordsQuery.refetch()}>Tentar novamente</Button>
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="grid gap-3">
          {filtered.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-4 rounded-xl border bg-card p-4">
              <div className="h-16 w-12 shrink-0 overflow-hidden rounded border bg-muted">
                {r.foto_url && <img loading="lazy" src={r.foto_url} alt={r.nome} className="h-full w-full object-cover" />}
              </div>
              <div className="min-w-40 flex-1">
                <p className="font-medium">{r.nome || "Sem nome"}</p>
                <p className="text-sm text-muted-foreground">
                  {r.cpf || "—"} · Insc. {r.numero_inscricao || "—"} · {r.categoria || "—"}
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <Badge variant="secondary">{r.origem === "api" ? "via API" : "painel"}</Badge>
                  <span className="text-xs text-muted-foreground">
                    {new Date(r.created_at).toLocaleString("pt-BR")}
                  </span>
                </div>
              </div>
              <RecordActions
                onQr={() => setQrUrl({ url: publicChnUrl(r.public_code), nome: r.nome })}
                pageHref={`/n/${r.public_code}`}
                onEdit={() => { void loadDocumentForEditing("chn", r.id).then((record) => { setEditing(record); setFormOpen(true); }).catch((error) => toast.error(error.message)); }}
                onDelete={() => setConfirmDelete({ id: r.id, nome: r.nome })}
              />
            </div>
          ))}
        </div>
      )}

      <RecordPagination page={page} hasMore={recordsQuery.data?.hasMore ?? false} onPage={setPage} busy={recordsQuery.isFetching} />
      <ChnForm
        open={formOpen}
        initial={editing}
        saving={saveMutation.isPending}
        onClose={() => { setFormOpen(false); setEditing(null); }}
        onSubmit={(values) => saveMutation.mutate(values)}
      />

      <QrDialog url={qrUrl?.url ?? null} nome={qrUrl?.nome} onClose={() => setQrUrl(null)} />

      <AlertDialog open={Boolean(confirmDelete)} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover registro?</AlertDialogTitle>
            <AlertDialogDescription>
              O registro de {confirmDelete?.nome || "condutor"} e o QR code correspondente deixarão de
              funcionar. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirmDelete && deleteMutation.mutate(confirmDelete.id)}>
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ─── CRLV tab ───────────────────────────────────────────────────────────────
function CrlvTab({ isOwner }: { isOwner: boolean }) {
  const [page, setPage] = useState(0);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const qc = useQueryClient();
  const fetchRecords = useServerFn(listPanelRecords);
  const save = useServerFn(saveCrlv);
  const remove = useServerFn(deleteCrlvRecord);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CrlvFormValues | null>(null);
  const [qrUrl, setQrUrl] = useState<{ url: string; nome: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; nome: string } | null>(null);
  const [search, setSearch] = useState("");

  const recordsQuery = useQuery({
    queryKey: ["crlv-records", page, debouncedSearch],
    queryFn: () => fetchRecords({ data: { kind: "crlv", page, search: debouncedSearch }, signal: AbortSignal.timeout(30_000) }),
    enabled: isOwner,
    retry: false,
    staleTime: 30_000,
  });
  useEffect(() => {
    const timer = setTimeout(() => { setDebouncedSearch(search); setPage(0); }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const saveMutation = useMutation({
    mutationFn: (values: CrlvFormValues) => save({ data: values as any }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["crlv-records"] });
      setFormOpen(false);
      setEditing(null);
      toast.success("Registro salvo.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["crlv-records"] });
      setConfirmDelete(null);
      toast.success("Registro removido.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const records = (recordsQuery.data?.records ?? []) as any[];
  const filtered = records;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-56">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por placa, proprietário, RENAVAM..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Button onClick={() => { setEditing(null); setFormOpen(true); }}>
          <Plus /> Novo CRLV
        </Button>
      </div>

      {recordsQuery.isLoading ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Carregando...</p>
      ) : recordsQuery.isError ? (
        <div role="alert" className="rounded border p-4 text-destructive">
          Não foi possível carregar os registros. {recordsQuery.error.message}
          <Button variant="outline" onClick={() => recordsQuery.refetch()}>Tentar novamente</Button>
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="grid gap-3">
          {filtered.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-4 rounded-xl border bg-card p-4">
              <div className="min-w-40 flex-1">
                <p className="font-medium">{r.placa || "Sem placa"}</p>
                <p className="text-sm text-muted-foreground">
                  {r.marca_modelo || "—"} · {r.proprietario || "—"} · RENAVAM {r.renavam || "—"}
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <Badge variant="secondary">{r.origem === "api" ? "via API" : "painel"}</Badge>
                  <span className="text-xs text-muted-foreground">
                    {new Date(r.created_at).toLocaleString("pt-BR")}
                  </span>
                </div>
              </div>
              <RecordActions
                onQr={() => setQrUrl({ url: publicCrlvUrl(r.public_code), nome: r.placa })}
                pageHref={`/v/${r.public_code}`}
                onEdit={() => { void loadDocumentForEditing("crlv", r.id).then((record) => { setEditing(record); setFormOpen(true); }).catch((error) => toast.error(error.message)); }}
                onDelete={() => setConfirmDelete({ id: r.id, nome: r.placa })}
              />
            </div>
          ))}
        </div>
      )}

      <RecordPagination page={page} hasMore={recordsQuery.data?.hasMore ?? false} onPage={setPage} busy={recordsQuery.isFetching} />
      <CrlvForm
        open={formOpen}
        initial={editing}
        saving={saveMutation.isPending}
        onClose={() => { setFormOpen(false); setEditing(null); }}
        onSubmit={(values) => saveMutation.mutate(values)}
      />

      <QrDialog url={qrUrl?.url ?? null} nome={qrUrl?.nome} onClose={() => setQrUrl(null)} />

      <AlertDialog open={Boolean(confirmDelete)} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover registro?</AlertDialogTitle>
            <AlertDialogDescription>
              O CRLV de placa {confirmDelete?.nome || "—"} e o QR code correspondente deixarão de
              funcionar. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirmDelete && deleteMutation.mutate(confirmDelete.id)}>
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ─── API Keys tab ───────────────────────────────────────────────────────────
function ApiKeysTab({ isOwner }: { isOwner: boolean }) {
  const qc = useQueryClient();
  const fetchKeys = useServerFn(listApiKeys);
  const newKey = useServerFn(createApiKey);
  const toggleKey = useServerFn(setApiKeyRevoked);
  const dropKey = useServerFn(deleteApiKey);

  const [keyName, setKeyName] = useState("");
  const [freshKey, setFreshKey] = useState<string | null>(null);

  const keysQuery = useQuery({
    queryKey: ["api-keys"],
    queryFn: () => fetchKeys({}),
    enabled: isOwner,
  });

  const keyMutation = useMutation({
    mutationFn: (name: string) => newKey({ data: { name } }),
    onSuccess: (res) => {
      setFreshKey(res.key);
      setKeyName("");
      qc.invalidateQueries({ queryKey: ["api-keys"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const revokeMutation = useMutation({
    mutationFn: (v: { id: string; revoked: boolean }) => toggleKey({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["api-keys"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const dropKeyMutation = useMutation({
    mutationFn: (id: string) => dropKey({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["api-keys"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3">
        <Input
          placeholder="Nome da chave (ex: sistema principal)"
          className="max-w-xs"
          value={keyName}
          maxLength={60}
          onChange={(e) => setKeyName(e.target.value)}
        />
        <Button
          onClick={() => keyMutation.mutate(keyName || "Chave")}
          disabled={keyMutation.isPending}
        >
          <KeyRound /> Gerar chave
        </Button>
      </div>

      {freshKey && (
        <div className="rounded-xl border border-primary/40 bg-accent p-4">
          <p className="text-sm font-medium">
            Copie agora — esta chave não será exibida novamente.
          </p>
          <div className="mt-2 flex gap-2">
            <Input readOnly value={freshKey} onFocus={(e) => e.target.select()} />
            <Button
              variant="secondary"
              onClick={() => {
                navigator.clipboard.writeText(freshKey);
                toast.success("Chave copiada.");
              }}
            >
              <Copy />
            </Button>
            <Button variant="ghost" onClick={() => setFreshKey(null)}>
              Fechar
            </Button>
          </div>
        </div>
      )}

      <div className="grid gap-3">
        {(keysQuery.data ?? []).length === 0 ? (
          <div className="rounded-xl border border-dashed py-14 text-center text-sm text-muted-foreground">
            Nenhuma chave gerada.
          </div>
        ) : (
          (keysQuery.data as any[]).map((k) => (
            <div
              key={k.id}
              className="flex flex-wrap items-center gap-4 rounded-xl border bg-card p-4"
            >
              <div className="flex-1">
                <p className="font-medium">{k.name}</p>
                <p className="font-mono text-sm text-muted-foreground">{k.key_prefix}••••••</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Criada em {new Date(k.created_at).toLocaleDateString("pt-BR")} ·{" "}
                  {k.last_used_at
                    ? `último uso ${new Date(k.last_used_at).toLocaleString("pt-BR")}`
                    : "nunca usada"}
                </p>
              </div>
              <Badge variant={k.revoked ? "destructive" : "secondary"}>
                {k.revoked ? "revogada" : "ativa"}
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => revokeMutation.mutate({ id: k.id, revoked: !k.revoked })}
              >
                {k.revoked ? "Reativar" : "Revogar"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive hover:text-destructive"
                onClick={() => dropKeyMutation.mutate(k.id)}
              >
                <Trash2 />
              </Button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ─── Main Painel component ──────────────────────────────────────────────────
function Painel() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const checkOwner = useServerFn(amIOwner);
  const logout = useServerFn(logoutOwner);

  const ownerQuery = useQuery({
    queryKey: ["owner"],
    queryFn: () => checkOwner({ signal: AbortSignal.timeout(20_000) }),
    retry: false,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (ownerQuery.isError || ownerQuery.data?.owner === false) {
      navigate({ to: "/auth", replace: true });
    }
  }, [ownerQuery.isError, ownerQuery.data, navigate]);

  useEffect(() => {
    const refreshAfterImport = () => {
      void qc.invalidateQueries();
    };
    window.addEventListener("backup-imported", refreshAfterImport);
    return () => window.removeEventListener("backup-imported", refreshAfterImport);
  }, [qc]);

  const isOwner = ownerQuery.data?.owner ?? false;

  async function handleLogout() {
    await qc.cancelQueries();
    qc.clear();
    try { await logout({}); } catch { /* ignore */ }
    navigate({ to: "/auth", replace: true });
  }

  if (ownerQuery.isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        Carregando painel...
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-doc-header text-doc-header-foreground">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <div className="flex items-center gap-3">
            <QrCode className="size-6" />
            <div>
              <p className="text-lg leading-tight">Painel do dono</p>
              <p className="text-xs opacity-85">Central de QR Code</p>
            </div>
          </div>
          <Button
            variant="ghost"
            className="text-doc-header-foreground hover:bg-white/15 hover:text-doc-header-foreground"
            onClick={handleLogout}
          >
            <LogOut /> Sair
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-8">
        <BackupControls />
        <Tabs defaultValue="registros">
          <TabsList>
            <TabsTrigger value="registros">Registros</TabsTrigger>
            <TabsTrigger value="chaves">Chaves de API</TabsTrigger>
            <TabsTrigger value="docs">Documentação</TabsTrigger>
          </TabsList>

          {/* ── Registros: nested doc-type tabs ── */}
          <TabsContent value="registros" className="mt-6">
            <Tabs defaultValue="cnh">
              <TabsList className="mb-6">
                <TabsTrigger value="cnh">CNH</TabsTrigger>
                <TabsTrigger value="rg">RG</TabsTrigger>
                <TabsTrigger value="chn">CHN</TabsTrigger>
                <TabsTrigger value="crlv">CRLV</TabsTrigger>
              </TabsList>
              <TabsContent value="cnh"><CnhTab isOwner={isOwner} /></TabsContent>
              <TabsContent value="rg"><RgTab isOwner={isOwner} /></TabsContent>
              <TabsContent value="chn"><ChnTab isOwner={isOwner} /></TabsContent>
              <TabsContent value="crlv"><CrlvTab isOwner={isOwner} /></TabsContent>
            </Tabs>
          </TabsContent>

          <TabsContent value="chaves" className="mt-6">
            <ApiKeysTab isOwner={isOwner} />
          </TabsContent>

          <TabsContent value="docs" className="mt-6">
            <ApiDocs />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
