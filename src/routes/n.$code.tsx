import { createFileRoute, notFound } from "@tanstack/react-router";
import { ChnDocument } from "@/components/chn-document";
import { getPublicChn } from "@/lib/chn.functions";

export const Route = createFileRoute("/n/$code")({
  loader: async ({ params }) => {
    const record = await getPublicChn({ data: { code: params.code } });
    if (!record) throw notFound();
    return record;
  },
  head: ({ loaderData }) => {
    const nome = (loaderData as { nome?: string } | undefined)?.nome ?? "Condutor";
    return {
      meta: [
        { title: `Carteira Náutica — ${nome}` },
        { name: "description", content: `Detalhamento da Carteira de Habilitação Náutica de ${nome}.` },
        { name: "robots", content: "noindex, nofollow" },
      ],
    };
  },
  component: PublicChnPage,
});

function PublicChnPage() {
  const record = Route.useLoaderData() as Record<string, string | null>;
  return (
    <main className="min-h-screen bg-doc-band">
      <ChnDocument record={record} />
    </main>
  );
}
