import { createFileRoute } from "@tanstack/react-router";
import { documentKind, getOwnerDocument } from "@/lib/document-store";
import { ownerRequest } from "@/lib/owner-request";

export const Route = createFileRoute("/api/owner/document")({
  server: { handlers: { GET: async ({ request }) => {
    if (!(await ownerRequest(request))) return new Response("Não autorizado.", { status: 401 });
    const url = new URL(request.url);
    try {
      const kind = documentKind(url.searchParams.get("kind"));
      const record = await getOwnerDocument(kind, url.searchParams.get("id") ?? "");
      if (!record) return new Response("Registro não encontrado.", { status: 404 });
      const image = url.searchParams.get("image");
      if (image) {
        if (!["foto_url", "digital_1_url", "digital_2_url"].includes(image)) {
          return new Response("Imagem inválida.", { status: 400 });
        }
        const value = record[image];
        if (typeof value !== "string") return new Response(null, { status: 404 });
        if (value.startsWith("https://")) return Response.redirect(value, 302);
        const match = /^data:(image\/(?:png|jpe?g|webp));base64,(.*)$/s.exec(value);
        if (!match) return new Response("Imagem inválida.", { status: 400 });
        return new Response(Buffer.from(match[2], "base64"), {
          headers: { "content-type": match[1], "cache-control": "private, max-age=60", "x-content-type-options": "nosniff" },
        });
      }
      return Response.json(record, { headers: { "cache-control": "no-store" } });
    } catch {
      return Response.json({ error: "Não foi possível carregar o registro." }, { status: 500 });
    }
  } } },
});
