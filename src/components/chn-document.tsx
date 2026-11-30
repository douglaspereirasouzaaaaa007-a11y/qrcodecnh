import { CHN_FIELDS } from "@/lib/chn-fields";

export type ChnViewData = Record<string, string | null | undefined>;

export function ChnDocument({ record }: { record: ChnViewData }) {
  return (
    <div className="mx-auto w-full max-w-md bg-card pb-16 shadow-sm">
      <header className="bg-doc-header px-4 py-5 text-doc-header-foreground">
        <h1 className="text-2xl font-normal">Detalhamento</h1>
      </header>

      <div className="bg-doc-band py-5 text-center">
        <p className="text-2xl text-doc-value">Carteira Náutica</p>
        <p className="mt-1 text-sm tracking-wide text-muted-foreground">DGMM / Marinha do Brasil</p>
      </div>

      <div className="flex justify-center py-6">
        <div className="border-[6px] border-doc-band bg-doc-band">
          {record.foto_url ? (
            <img
              src={record.foto_url}
              alt={`Foto de ${record.nome || "condutor"}`}
              className="h-[150px] w-[113px] object-cover"
              loading="lazy"
            />
          ) : (
            <div className="flex h-[150px] w-[113px] items-center justify-center text-xs text-muted-foreground">
              sem foto
            </div>
          )}
        </div>
      </div>

      <dl className="px-5">
        {CHN_FIELDS.map((field) => (
          <div key={field.key} className="border-b border-doc-line py-3">
            <dt className="text-sm text-doc-label">{field.label}</dt>
            <dd className="min-h-7 pt-1 text-xl leading-tight break-words text-doc-value">
              {record[field.key] || "\u00A0"}
            </dd>
          </div>
        ))}

        <div className="border-b border-doc-line py-3">
          <dt className="text-sm text-doc-label">Hash</dt>
          <dd className="min-h-7 pt-1 text-sm leading-relaxed break-all text-doc-value font-mono">
            {record.hash || "\u00A0"}
          </dd>
        </div>
      </dl>
    </div>
  );
}
