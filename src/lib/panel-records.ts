import { createServerFn } from "@tanstack/react-start";
import { requireOwner } from "./owner-middleware";
import { documentKind, listDocumentPage } from "./document-store";

export const listPanelRecords = createServerFn({ method: "GET" })
  .middleware([requireOwner])
  .validator((data: { kind: string; page: number; search: string }) => data)
  .handler(({ data }) => listDocumentPage(documentKind(data.kind), data.page, data.search));

export async function loadDocumentForEditing(kind: string, id: string) {
  const response = await fetch(`/api/owner/document?${new URLSearchParams({ kind, id })}`, {
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error("Não foi possível abrir o registro. Tente novamente.");
  return response.json();
}
