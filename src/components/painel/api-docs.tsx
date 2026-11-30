import { CNH_FIELDS } from "@/lib/cnh-fields";
import { RG_FIELDS } from "@/lib/rg-fields";
import { CHN_FIELDS } from "@/lib/chn-fields";
import { CRLV_FIELDS } from "@/lib/crlv-fields";
import { getPublicBase } from "@/lib/site";
import { Button } from "@/components/ui/button";
import { Copy } from "lucide-react";
import { toast } from "sonner";

function Code({ children }: { children: string }) {
  return (
    <div className="relative">
      <pre className="overflow-x-auto rounded-lg border bg-muted p-4 text-xs leading-relaxed">
        <code>{children}</code>
      </pre>
      <Button
        size="icon"
        variant="ghost"
        className="absolute top-2 right-2"
        onClick={() => {
          navigator.clipboard.writeText(children);
          toast.success("Copiado.");
        }}
      >
        <Copy className="size-4" />
      </Button>
    </div>
  );
}

function FieldGrid({ fields }: { fields: { key: string; label: string }[] }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {fields.map((f) => (
        <div
          key={f.key}
          className="flex justify-between gap-3 rounded border bg-card px-3 py-2 text-sm"
        >
          <code className="text-primary">{f.key}</code>
          <span className="text-muted-foreground">{f.label}</span>
        </div>
      ))}
    </div>
  );
}

export function ApiDocs() {
  const origin = getPublicBase();

  return (
    <div className="space-y-10">
      {/* Auth */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Autenticação</h2>
        <p className="text-sm text-muted-foreground">
          Toda requisição precisa do cabeçalho{" "}
          <code className="rounded bg-muted px-1">x-api-key</code> com uma chave gerada na aba{" "}
          <strong>Chaves de API</strong>. Chaves revogadas são recusadas com 401.
        </p>
        <Code>{`# Usando x-api-key
curl -H "x-api-key: SUA_CHAVE" ${origin}/api/public/v1/cnh

# Ou Authorization: Bearer
curl -H "Authorization: Bearer SUA_CHAVE" ${origin}/api/public/v1/cnh`}</Code>
      </section>

      <section className="space-y-3 rounded-xl border border-primary/30 bg-accent/30 p-5">
        <h2 className="text-lg font-semibold">Revalidar ou restaurar QR code</h2>
        <p className="text-sm text-muted-foreground">
          Envie um POST para o endpoint do tipo de documento com{" "}
          <code className="rounded bg-muted px-1">operation: "validate"</code>, o{" "}
          <code className="rounded bg-muted px-1">public_code</code> original (ou a URL antiga do
          QR), e todos os campos do documento em <code className="rounded bg-muted px-1">data</code>
          . Inclua também foto e digitais se existiam no documento. O{" "}
          <code className="rounded bg-muted px-1">id</code> pode ser enviado para preservar o ID
          interno original.
        </p>
        <Code>{`// CNH: envie os dados completos salvos no sistema que gerou o QR.
const resposta = await fetch("${origin}/api/public/v1/cnh", {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "x-api-key": "SUA_CHAVE_DE_API"
  },
  body: JSON.stringify({
    operation: "validate",
    id: "123e4567-e89b-42d3-a456-426614174000",
    public_code: "9a1c4f8b2d70",
    data: {
      nome: "Maria Exemplo",
      nome_civil: "",
      doc_identidade: "",
      cpf: "00000000000",
      data_nascimento: "",
      filiacao_pai: "",
      filiacao_mae: "",
      permissao: "",
      acc: "",
      cat_hab: "",
      nro_registro: "",
      validade: "",
      primeira_habilitacao: "",
      observacoes: "",
      local: "",
      uf: "",
      data_emissao: "",
      numero_validacao_cnh: "",
      numero_formulario_renach: "",
      foto_url: null
    }
  })
});
const resultado = await resposta.json();

// Para RG, CHN e CRLV, use respectivamente:
// /api/public/v1/rg, /api/public/v1/chn e /api/public/v1/crlv
// Também pode enviar "url": "URL_ANTIGA_DO_QR" em vez de public_code.
// Envie todos os campos de "data", incluindo fotos/digitais se existiam.`}</Code>
        <div className="space-y-1 text-sm text-muted-foreground">
          <p>
            <strong>200</strong> — O registro existe e os dados conferem; nada foi alterado.
          </p>
          <p>
            <strong>201</strong> — O registro foi restaurado com o mesmo código e link do QR.
          </p>
          <p>
            <strong>400</strong> — Identificador ausente/inválido ou dados incompletos.
          </p>
          <p>
            <strong>409</strong> — Conflito de identificador ou dados diferentes; nada foi
            sobrescrito.
          </p>
        </div>
        <p className="text-xs text-muted-foreground">
          Sem o public_code ou a URL antiga não é possível reconstruir o mesmo link. Repetir a
          chamada com o mesmo identificador e os mesmos dados não cria duplicatas. O POST normal sem
          essa operação continua criando um QR novo.
        </p>
      </section>

      {/* Errors */}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Códigos de erro</h2>
        <div className="space-y-1 text-sm text-muted-foreground">
          <p>
            <strong>400</strong> — JSON inválido ou campo obrigatório ausente.
          </p>
          <p>
            <strong>401</strong> — chave ausente, inválida ou revogada.
          </p>
          <p>
            <strong>404</strong> — registro não encontrado.
          </p>
          <p>
            <strong>500</strong> — erro interno ao salvar.
          </p>
        </div>
      </section>

      {/* ─── CNH ─── */}
      <section className="space-y-4 rounded-xl border p-5">
        <div>
          <h2 className="text-xl font-semibold">CNH</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Endpoint: <code className="rounded bg-muted px-1">/api/public/v1/cnh</code> · Página:{" "}
            <code className="rounded bg-muted px-1">
              {origin}/c/{"<code>"}
            </code>
          </p>
        </div>
        <div className="space-y-2">
          <h3 className="font-medium">POST — Criar registro</h3>
          <p className="text-sm text-muted-foreground">
            Campo obrigatório: <strong>nome</strong>. Foto: base64 (png/jpg/webp, até 3 MB) ou URL
            https.
          </p>
          <Code>{`curl -X POST ${origin}/api/public/v1/cnh \\
  -H "content-type: application/json" \\
  -H "x-api-key: SUA_CHAVE" \\
  -d '{
    "nome": "CAIO FERREIRA DE SOUZA",
    "cpf": "354.795.248-44",
    "cat_hab": "AB",
    "nro_registro": "04649674202",
    "validade": "13/11/2034",
    "data_emissao": "14/11/2024",
    "local": "SANTOS",
    "uf": "SP",
    "foto_url": "data:image/jpeg;base64,..."
  }'`}</Code>
          <h3 className="font-medium">Resposta 201</h3>
          <Code>{`{
  "id": "uuid...",
  "public_code": "9a1c4f...",
  "url": "${origin}/c/9a1c4f...",
  "qr_code": "data:image/png;base64,...",
  "data": { "nome": "CAIO FERREIRA DE SOUZA", ... }
}`}</Code>
          <h3 className="font-medium">GET — Consultar</h3>
          <Code>{`curl "${origin}/api/public/v1/cnh?code=PUBLIC_CODE" -H "x-api-key: SUA_CHAVE"`}</Code>
        </div>
        <div className="space-y-2">
          <h3 className="font-medium text-sm">Campos aceitos</h3>
          <FieldGrid
            fields={[...CNH_FIELDS, { key: "foto_url", label: "Foto 3x4 (base64 ou https)" }]}
          />
        </div>
      </section>

      {/* ─── RG ─── */}
      <section className="space-y-4 rounded-xl border p-5">
        <div>
          <h2 className="text-xl font-semibold">RG Digital</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Endpoint: <code className="rounded bg-muted px-1">/api/public/v1/rg</code> · Página:{" "}
            <code className="rounded bg-muted px-1">
              {origin}/r/{"<code>"}
            </code>
          </p>
        </div>
        <div className="space-y-2">
          <h3 className="font-medium">POST — Criar registro</h3>
          <p className="text-sm text-muted-foreground">
            Campo obrigatório: <strong>nome</strong>. Hash gerado automaticamente. Digitais: base64
            ou URL https.
          </p>
          <Code>{`curl -X POST ${origin}/api/public/v1/rg \\
  -H "content-type: application/json" \\
  -H "x-api-key: SUA_CHAVE" \\
  -d '{
    "nome": "LUIZ GUSTAVO FERREIRA DUARTE",
    "rg_cpf": "154.506.366-44",
    "sexo": "M",
    "data_nascimento": "22/11/2001",
    "nacionalidade": "BRA",
    "naturalidade": "CORACAO DE JESUS",
    "data_validade": "31/01/2034",
    "filiacao_mae": "GRACIELE FERREIRA PEREIRA",
    "filiacao_pai": "JOSE PAULO DUARTE AZEVEDO",
    "orgao_expedidor": "INSTITUTO DE IDENTIFICAÇÃO / PCMG",
    "local": "BELO HORIZONTE",
    "data_emissao": "31/01/2024",
    "certidao": "NASC. LV-76A FL-87 CORACAO DE JESUS-MG",
    "digital_1_url": "data:image/jpeg;base64,...",
    "digital_2_url": "data:image/jpeg;base64,..."
  }'`}</Code>
          <h3 className="font-medium">Resposta 201</h3>
          <Code>{`{
  "id": "uuid...",
  "public_code": "a3b2c1...",
  "url": "${origin}/r/a3b2c1...",
  "qr_code": "data:image/png;base64,...",
  "hash": "5bf6e01c9fce6fc36885af3b5c9dd84c...",
  "data": { "nome": "LUIZ GUSTAVO FERREIRA DUARTE", ... }
}`}</Code>
          <h3 className="font-medium">GET — Consultar</h3>
          <Code>{`curl "${origin}/api/public/v1/rg?code=PUBLIC_CODE" -H "x-api-key: SUA_CHAVE"`}</Code>
        </div>
        <div className="space-y-2">
          <h3 className="font-medium text-sm">Campos aceitos</h3>
          <FieldGrid
            fields={[
              ...RG_FIELDS,
              { key: "digital_1_url", label: "Digital 1 (base64 ou https)" },
              { key: "digital_2_url", label: "Digital 2 (base64 ou https)" },
            ]}
          />
        </div>
      </section>

      {/* ─── CHN ─── */}
      <section className="space-y-4 rounded-xl border p-5">
        <div>
          <h2 className="text-xl font-semibold">Carteira Náutica (CHN)</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Endpoint: <code className="rounded bg-muted px-1">/api/public/v1/chn</code> · Página:{" "}
            <code className="rounded bg-muted px-1">
              {origin}/n/{"<code>"}
            </code>
          </p>
        </div>
        <div className="space-y-2">
          <h3 className="font-medium">POST — Criar registro</h3>
          <p className="text-sm text-muted-foreground">
            Campo obrigatório: <strong>nome</strong>. Hash gerado automaticamente.
          </p>
          <Code>{`curl -X POST ${origin}/api/public/v1/chn \\
  -H "content-type: application/json" \\
  -H "x-api-key: SUA_CHAVE" \\
  -d '{
    "nome": "MARIA SILVA SANTOS",
    "cpf": "123.456.789-00",
    "numero_inscricao": "RJ-2024-001234",
    "data_nascimento": "15/06/1985",
    "categoria": "Arrais-Amador",
    "orgao_emissao": "CAPITANIA DOS PORTOS DO RJ",
    "data_emissao": "10/03/2024",
    "limites_navegacao": "Mar aberto, até 20 milhas da costa",
    "foto_url": "data:image/jpeg;base64,..."
  }'`}</Code>
          <h3 className="font-medium">Resposta 201</h3>
          <Code>{`{
  "id": "uuid...",
  "public_code": "f1e2d3...",
  "url": "${origin}/n/f1e2d3...",
  "qr_code": "data:image/png;base64,...",
  "hash": "a1b2c3d4...",
  "data": { "nome": "MARIA SILVA SANTOS", ... }
}`}</Code>
          <h3 className="font-medium">GET — Consultar</h3>
          <Code>{`curl "${origin}/api/public/v1/chn?code=PUBLIC_CODE" -H "x-api-key: SUA_CHAVE"`}</Code>
        </div>
        <div className="space-y-2">
          <h3 className="font-medium text-sm">Campos aceitos</h3>
          <FieldGrid
            fields={[...CHN_FIELDS, { key: "foto_url", label: "Foto (base64 ou https)" }]}
          />
        </div>
      </section>

      {/* ─── CRLV ─── */}
      <section className="space-y-4 rounded-xl border p-5">
        <div>
          <h2 className="text-xl font-semibold">CRLV-e</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Endpoint: <code className="rounded bg-muted px-1">/api/public/v1/crlv</code> · Página:{" "}
            <code className="rounded bg-muted px-1">
              {origin}/v/{"<code>"}
            </code>
          </p>
        </div>
        <div className="space-y-2">
          <h3 className="font-medium">POST — Criar registro</h3>
          <p className="text-sm text-muted-foreground">
            Campo obrigatório: <strong>placa</strong>. Hash gerado automaticamente.
          </p>
          <Code>{`curl -X POST ${origin}/api/public/v1/crlv \\
  -H "content-type: application/json" \\
  -H "x-api-key: SUA_CHAVE" \\
  -d '{
    "placa": "ABC-1D23",
    "renavam": "00123456789",
    "chassi": "9BWZZZ377VT004251",
    "marca_modelo": "VOLKSWAGEN / GOL",
    "ano_fabricacao": "2022",
    "ano_modelo": "2023",
    "cor": "BRANCA",
    "combustivel": "FLEX",
    "proprietario": "JOAO DA SILVA",
    "cpf_cnpj": "000.000.000-00",
    "municipio": "SAO PAULO",
    "uf": "SP",
    "data_emissao": "15/01/2024",
    "validade_exercicio": "31/12/2024"
  }'`}</Code>
          <h3 className="font-medium">Resposta 201</h3>
          <Code>{`{
  "id": "uuid...",
  "public_code": "c4d5e6...",
  "url": "${origin}/v/c4d5e6...",
  "qr_code": "data:image/png;base64,...",
  "hash": "d1e2f3...",
  "data": { "placa": "ABC-1D23", ... }
}`}</Code>
          <h3 className="font-medium">GET — Consultar</h3>
          <Code>{`curl "${origin}/api/public/v1/crlv?code=PUBLIC_CODE" -H "x-api-key: SUA_CHAVE"`}</Code>
        </div>
        <div className="space-y-2">
          <h3 className="font-medium text-sm">Campos aceitos</h3>
          <FieldGrid fields={CRLV_FIELDS} />
        </div>
      </section>
    </div>
  );
}
