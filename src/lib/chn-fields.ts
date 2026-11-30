export type ChnFieldKey =
  | "nome"
  | "cpf"
  | "numero_inscricao"
  | "data_nascimento"
  | "categoria"
  | "orgao_emissao"
  | "data_emissao"
  | "limites_navegacao";

export type ChnFieldDef = { key: ChnFieldKey; label: string };

export const CHN_FIELDS: ChnFieldDef[] = [
  { key: "nome",             label: "Nome do Condutor" },
  { key: "cpf",             label: "CPF" },
  { key: "numero_inscricao",label: "Número de Inscrição" },
  { key: "data_nascimento", label: "Data de Nascimento" },
  { key: "categoria",       label: "Categoria" },
  { key: "orgao_emissao",   label: "Órgão de Emissão" },
  { key: "data_emissao",    label: "Data de Emissão" },
  { key: "limites_navegacao",label: "Limites de Navegação" },
];

export const CHN_DATE_FIELDS: ChnFieldKey[] = ["data_nascimento", "data_emissao"];

export type ChnRecord = {
  id: string;
  public_code: string;
  foto_url: string | null;
  origem: string;
  hash: string;
  created_at: string;
  updated_at: string;
} & Record<ChnFieldKey, string>;

export const emptyChn = (): Record<ChnFieldKey, string> =>
  Object.fromEntries(CHN_FIELDS.map((f) => [f.key, ""])) as Record<ChnFieldKey, string>;
