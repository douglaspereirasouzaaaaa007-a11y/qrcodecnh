import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ownerExists, registerOwner, loginOwner } from "@/lib/cnh.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Acesso do dono | Central de QR Code CNH" },
      { name: "description", content: "Área de acesso restrita ao administrador do sistema." },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"loading" | "register" | "login">("loading");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);

  const checkExists = useServerFn(ownerExists);
  const register = useServerFn(registerOwner);
  const login = useServerFn(loginOwner);

  useEffect(() => {
    checkExists({}).then(({ exists }) => setMode(exists ? "login" : "register"));
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimEmail = email.trim();
    if (!trimEmail || password.length < 8) {
      toast.error("Informe um e-mail válido e uma senha de ao menos 8 caracteres.");
      return;
    }
    if (mode === "register" && password !== confirm) {
      toast.error("As senhas não coincidem.");
      return;
    }
    setLoading(true);
    try {
      if (mode === "register") {
        await register({ data: { email: trimEmail, password } });
        toast.success("Conta criada! Bem-vindo ao painel.");
      } else {
        await login({ data: { email: trimEmail, password } });
      }
      navigate({ to: "/painel", replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível continuar.");
    } finally {
      setLoading(false);
    }
  }

  if (mode === "loading") {
    return (
      <main className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        Carregando...
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-xl border bg-card p-8 shadow-sm">
        <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
          ← Início
        </Link>

        {mode === "register" ? (
          <>
            <h1 className="mt-4 text-2xl font-medium">Criar conta do dono</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Primeira e única conta — após o cadastro este formulário é desativado.
            </p>
          </>
        ) : (
          <>
            <h1 className="mt-4 text-2xl font-medium">Entrar no painel</h1>
            <p className="mt-1 text-sm text-muted-foreground">Acesso exclusivo do administrador.</p>
          </>
        )}

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">E-mail</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              maxLength={255}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Senha</Label>
            <Input
              id="password"
              type="password"
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              value={password}
              maxLength={128}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          {mode === "register" && (
            <div className="space-y-2">
              <Label htmlFor="confirm">Confirmar senha</Label>
              <Input
                id="confirm"
                type="password"
                autoComplete="new-password"
                value={confirm}
                maxLength={128}
                onChange={(e) => setConfirm(e.target.value)}
                required
              />
            </div>
          )}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Aguarde..." : mode === "register" ? "Criar conta" : "Entrar"}
          </Button>
        </form>
      </div>
    </main>
  );
}
