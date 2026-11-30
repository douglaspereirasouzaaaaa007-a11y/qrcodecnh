export type CnhFieldKey =
  | "nome"
  | "nome_civil"
  | "doc_identidade"
  | "cpf"
  | "data_nascimento"
  | "filiacao_pai"
  | "filiacao_mae"
  | "permissao"
  | "acc"
  | "cat_hab"
  | "nro_registro"
  | "validade"
  | "primeira_habilitacao"
  | "observacoes"
  | "local"
  | "uf"
  | "data_emissao"
  | "numero_validacao_cnh"
  | "numero_formulario_renach";

export const CNH_FIELDS: { key: CnhFieldKey; label: string }[] = [
  { key: "nome", label: "Nome" },
  { key: "nome_civil", label: "Nome Civil" },
  { key: "doc_identidade", label: "Doc. Identidade/Órg. Emissor/UF" },
  { key: "cpf", label: "CPF" },
  { key: "data_nascimento", label: "Data de Nascimento" },
  { key: "filiacao_pai", label: "Filiação Pai" },
  { key: "filiacao_mae", label: "Filiação Mãe" },
  { key: "permissao", label: "Permissão" },
  { key: "acc", label: "ACC" },
  { key: "cat_hab", label: "Cat. Hab." },
  { key: "nro_registro", label: "Nº Registro" },
  { key: "validade", label: "Validade" },
  { key: "primeira_habilitacao", label: "1ª Habilitação" },
  { key: "observacoes", label: "Observações" },
  { key: "local", label: "Local" },
  { key: "uf", label: "UF" },
  { key: "data_emissao", label: "Data de Emissão" },
  { key: "numero_validacao_cnh", label: "Número Validação CNH" },
  { key: "numero_formulario_renach", label: "Número Formulário RENACH" },
];

/** Campos que devem sempre ser exibidos/armazenados no formato brasileiro DD/MM/AAAA. */
export const CNH_DATE_FIELDS: CnhFieldKey[] = [
  "data_nascimento",
  "validade",
  "primeira_habilitacao",
  "data_emissao",
];

export type CnhRecord = {
  id: string;
  public_code: string;
  foto_url: string | null;
  origem: string;
  created_at: string;
  updated_at: string;
} & Record<CnhFieldKey, string>;

export const emptyCnh = (): Record<CnhFieldKey, string> =>
  Object.fromEntries(CNH_FIELDS.map((f) => [f.key, ""])) as Record<CnhFieldKey, string>;
