import { createFileRoute, notFound } from "@tanstack/react-router";
import { RgDocument } from "@/components/rg-document";
import { getPublicRg } from "@/lib/rg.functions";

export const Route = createFileRoute("/r/$code")({
  loader: async ({ params }) => {
    const record = await getPublicRg({ data: { code: params.code } });
    if (!record) throw notFound();
    return record;
  },
  head: ({ loaderData }) => {
    const nome = (loaderData as { nome?: string } | undefined)?.nome ?? "Titular";
    return {
      meta: [
        { title: `RG Digital — ${nome}` },
        { name: "description", content: `Detalhamento do RG Digital de ${nome}.` },
        { name: "robots", content: "noindex, nofollow" },
      ],
    };
  },
  component: PublicRgPage,
});

function PublicRgPage() {
  const record = Route.useLoaderData() as Record<string, string | null>;
  return (
    <main className="min-h-screen bg-doc-band">
      <RgDocument record={record} />
    </main>
  );
}
