import { RG_FIELDS } from "@/lib/rg-fields";

export type RgViewData = Record<string, string | null | undefined>;

export function RgDocument({ record }: { record: RgViewData }) {
  // Alternate between digital_1_url and digital_2_url (or show one if only one exists)
  const digitals = [record.digital_1_url, record.digital_2_url].filter(Boolean) as string[];
  // Pick one to display (cycle based on creation time or just pick first)
  const digitalImg = digitals[0] ?? null;

  return (
    <div className="mx-auto w-full max-w-md bg-card pb-16 shadow-sm">
      <header className="bg-doc-header px-4 py-5 text-doc-header-foreground">
        <h1 className="text-2xl font-normal">Detalhamento</h1>
      </header>

      <div className="bg-doc-band py-5 text-center">
        <p className="text-2xl text-doc-value">RG Digital</p>
        <p className="mt-1 text-sm tracking-wide text-muted-foreground">GovBr</p>
      </div>

      {/* Fingerprint image */}
      <div className="flex justify-center py-6">
        <div className="border-[6px] border-doc-band bg-doc-band">
          {digitalImg ? (
            <img
              src={digitalImg}
              alt="Digital do titular"
              className="h-[150px] w-[113px] object-cover grayscale"
              loading="lazy"
            />
          ) : (
            <div className="flex h-[150px] w-[113px] items-center justify-center text-xs text-muted-foreground">
              sem digital
            </div>
          )}
        </div>
      </div>

      <dl className="px-5">
        {RG_FIELDS.map((field) => (
          <div key={field.key} className="border-b border-doc-line py-3">
            <dt className="text-sm text-doc-label">
              {field.label}
              {field.labelEn ? (
                <span className="ml-1 opacity-60">/ {field.labelEn}</span>
              ) : null}
            </dt>
            <dd className="min-h-7 pt-1 text-xl leading-tight break-words text-doc-value">
              {record[field.key] || "\u00A0"}
            </dd>
          </div>
        ))}

        {/* Hash — auto-generated, always shown */}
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
