export type RgFieldKey =
  | "nome"
  | "nome_social"
  | "rg_cpf"
  | "sexo"
  | "data_nascimento"
  | "nacionalidade"
  | "naturalidade"
  | "data_validade"
  | "filiacao_mae"
  | "filiacao_pai"
  | "orgao_expedidor"
  | "local"
  | "data_emissao"
  | "certidao";

export type RgFieldDef = { key: RgFieldKey; label: string; labelEn: string };

export const RG_FIELDS: RgFieldDef[] = [
  { key: "nome",           label: "Nome",                                    labelEn: "Name" },
  { key: "nome_social",    label: "Nome Social",                             labelEn: "Social Name" },
  { key: "rg_cpf",         label: "Registro Geral-CPF",                      labelEn: "Personal Number" },
  { key: "sexo",           label: "Sexo",                                    labelEn: "Sex" },
  { key: "data_nascimento",label: "Data de Nascimento",                      labelEn: "Date of Birth" },
  { key: "nacionalidade",  label: "Nacionalidade",                           labelEn: "Nationality" },
  { key: "naturalidade",   label: "Naturalidade",                            labelEn: "Place of Birth" },
  { key: "data_validade",  label: "Data de Validade",                        labelEn: "Date of Expiry" },
  { key: "filiacao_mae",   label: "Filiação",                                labelEn: "Filiation" },
  { key: "filiacao_pai",   label: "Filiação",                                labelEn: "Filiation" },
  { key: "orgao_expedidor",label: "Órgão Expedidor",                         labelEn: "Card Issuer" },
  { key: "local",          label: "Local",                                   labelEn: "Place of Issue" },
  { key: "data_emissao",   label: "Data de Emissão",                         labelEn: "Issue Date" },
  { key: "certidao",       label: "Certidão de Nasc / Casamento / Averb. Divórcio", labelEn: "" },
];

export const RG_DATE_FIELDS: RgFieldKey[] = ["data_nascimento", "data_validade", "data_emissao"];

export type RgRecord = {
  id: string;
  public_code: string;
  digital_1_url: string | null;
  digital_2_url: string | null;
  origem: string;
  hash: string;
  created_at: string;
  updated_at: string;
} & Record<RgFieldKey, string>;

export const emptyRg = (): Record<RgFieldKey, string> =>
  Object.fromEntries(RG_FIELDS.map((f) => [f.key, ""])) as Record<RgFieldKey, string>;
