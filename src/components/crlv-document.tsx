import { CRLV_FIELDS } from "@/lib/crlv-fields";

export type CrlvViewData = Record<string, string | null | undefined>;

export function CrlvDocument({ record }: { record: CrlvViewData }) {
  return (
    <div className="mx-auto w-full max-w-md bg-card pb-16 shadow-sm">
      <header className="bg-doc-header px-4 py-5 text-doc-header-foreground">
        <h1 className="text-2xl font-normal">Detalhamento</h1>
      </header>

      <div className="bg-doc-band py-5 text-center">
        <p className="text-2xl text-doc-value">CRLV-e</p>
        <p className="mt-1 text-sm tracking-wide text-muted-foreground">SENATRAN / DETRAN</p>
      </div>

      <dl className="px-5 pt-4">
        {CRLV_FIELDS.map((field) => (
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
