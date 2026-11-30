import { createFileRoute, notFound } from "@tanstack/react-router";
import { CnhDocument } from "@/components/cnh-document";
import { getPublicRecord } from "@/lib/cnh.functions";

export const Route = createFileRoute("/c/$code")({
  loader: async ({ params }) => {
    const record = await getPublicRecord({ data: { code: params.code } });
    if (!record) throw notFound();
    return record;
  },
  head: ({ loaderData }) => {
    const nome = (loaderData as { nome?: string } | undefined)?.nome ?? "Condutor";
    return {
      meta: [
        { title: `CNH — ${nome}` },
        { name: "description", content: `Detalhamento dos dados de habilitação de ${nome}.` },
        { name: "robots", content: "noindex, nofollow" },
        { property: "og:title", content: `CNH — ${nome}` },
        { property: "og:description", content: `Detalhamento dos dados de habilitação de ${nome}.` },
      ],
    };
  },
  component: PublicCnhPage,
});

function PublicCnhPage() {
  const record = Route.useLoaderData() as Record<string, string | null>;
  return (
    <main className="min-h-screen bg-doc-band">
      <CnhDocument record={record} />
    </main>
  );
}
