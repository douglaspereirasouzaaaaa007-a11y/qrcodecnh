import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { QrCode, ShieldCheck, Code2 } from "lucide-react";
import { ownerExists } from "@/lib/cnh.functions";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Central de QR Code CNH" },
      {
        name: "description",
        content: "Sistema privado para gerar QR codes e páginas de consulta de dados do condutor.",
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: Home,
});

function Home() {
  const checkExists = useServerFn(ownerExists);
  const { data } = useQuery({
    queryKey: ["owner-exists"],
    queryFn: () => checkExists({}),
    staleTime: Infinity,
  });

  const exists = data?.exists ?? true; // default to true (show login) until loaded

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 py-16">
      <div className="w-full max-w-xl text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-doc-header text-doc-header-foreground">
          <QrCode className="size-7" />
        </div>
        <h1 className="mt-6 text-3xl font-medium tracking-tight">Central de QR Code CNH</h1>
        <p className="mt-3 text-muted-foreground">
          Geração de QR codes e páginas de detalhamento dos dados do condutor. Área de uso restrito.
        </p>

        <div className="mt-8">
          <Button asChild size="lg">
            <Link to="/auth">
              {exists ? "Acessar o painel" : "Cadastrar e começar"}
            </Link>
          </Button>
        </div>

        <div className="mt-12 grid gap-3 text-left sm:grid-cols-2">
          <div className="rounded-lg border bg-card p-4">
            <ShieldCheck className="size-5 text-primary" />
            <p className="mt-2 text-sm font-medium">Acesso exclusivo</p>
            <p className="text-sm text-muted-foreground">Somente o dono gerencia os registros.</p>
          </div>
          <div className="rounded-lg border bg-card p-4">
            <Code2 className="size-5 text-primary" />
            <p className="mt-2 text-sm font-medium">API pronta</p>
            <p className="text-sm text-muted-foreground">
              Seu outro sistema envia os dados e recebe o QR code.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
