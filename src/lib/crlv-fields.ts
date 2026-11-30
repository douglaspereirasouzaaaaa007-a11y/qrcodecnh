export type CrlvFieldKey =
  | "placa"
  | "renavam"
  | "chassi"
  | "marca_modelo"
  | "ano_fabricacao"
  | "ano_modelo"
  | "cor"
  | "combustivel"
  | "proprietario"
  | "cpf_cnpj"
  | "municipio"
  | "uf"
  | "data_emissao"
  | "validade_exercicio";

export type CrlvFieldDef = { key: CrlvFieldKey; label: string };

export const CRLV_FIELDS: CrlvFieldDef[] = [
  { key: "placa",            label: "Placa" },
  { key: "renavam",          label: "RENAVAM" },
  { key: "chassi",           label: "Chassi" },
  { key: "marca_modelo",     label: "Marca / Modelo" },
  { key: "ano_fabricacao",   label: "Ano de Fabricação" },
  { key: "ano_modelo",       label: "Ano do Modelo" },
  { key: "cor",              label: "Cor" },
  { key: "combustivel",      label: "Combustível" },
  { key: "proprietario",     label: "Proprietário" },
  { key: "cpf_cnpj",         label: "CPF / CNPJ" },
  { key: "municipio",        label: "Município" },
  { key: "uf",               label: "UF" },
  { key: "data_emissao",     label: "Data de Emissão" },
  { key: "validade_exercicio",label: "Validade do Exercício" },
];

export const CRLV_DATE_FIELDS: CrlvFieldKey[] = ["data_emissao", "validade_exercicio"];

export type CrlvRecord = {
  id: string;
  public_code: string;
  origem: string;
  hash: string;
  created_at: string;
  updated_at: string;
} & Record<CrlvFieldKey, string>;

export const emptyCrlv = (): Record<CrlvFieldKey, string> =>
  Object.fromEntries(CRLV_FIELDS.map((f) => [f.key, ""])) as Record<CrlvFieldKey, string>;
