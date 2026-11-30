import { createFileRoute, notFound } from "@tanstack/react-router";
import { CrlvDocument } from "@/components/crlv-document";
import { getPublicCrlv } from "@/lib/crlv.functions";

export const Route = createFileRoute("/v/$code")({
  loader: async ({ params }) => {
    const record = await getPublicCrlv({ data: { code: params.code } });
    if (!record) throw notFound();
    return record;
  },
  head: ({ loaderData }) => {
    const placa = (loaderData as { placa?: string } | undefined)?.placa ?? "Veículo";
    return {
      meta: [
        { title: `CRLV-e — ${placa}` },
        { name: "description", content: `Detalhamento do CRLV eletrônico — placa ${placa}.` },
        { name: "robots", content: "noindex, nofollow" },
      ],
    };
  },
  component: PublicCrlvPage,
});

function PublicCrlvPage() {
  const record = Route.useLoaderData() as Record<string, string | null>;
  return (
    <main className="min-h-screen bg-doc-band">
      <CrlvDocument record={record} />
    </main>
  );
}
