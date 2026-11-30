import { Button } from "@/components/ui/button";

export function RecordPagination({ page, hasMore, onPage, busy }: {
  page: number; hasMore: boolean; onPage: (page: number) => void; busy: boolean;
}) {
  return <div className="flex items-center justify-center gap-3">
    <Button variant="outline" disabled={page === 0 || busy} onClick={() => onPage(page - 1)}>Anterior</Button>
    <span className="text-sm">Página {page + 1} · até 25 registros</span>
    <Button variant="outline" disabled={!hasMore || busy} onClick={() => onPage(page + 1)}>Próxima</Button>
  </div>;
}
