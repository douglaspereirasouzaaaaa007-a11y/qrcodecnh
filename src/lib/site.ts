/**
 * Public base URL for QR codes and shareable links.
 */
export function getPublicBase(): string {
  if (typeof window !== "undefined") return window.location.origin;
  return (
    process.env.VITE_PUBLIC_URL ||
    `https://${process.env.REPLIT_DEV_DOMAIN}` ||
    "http://localhost:5000"
  );
}

export const publicRecordUrl   = (code: string): string => `${getPublicBase()}/c/${code}`;
export const publicRgUrl       = (code: string): string => `${getPublicBase()}/r/${code}`;
export const publicChnUrl      = (code: string): string => `${getPublicBase()}/n/${code}`;
export const publicCrlvUrl     = (code: string): string => `${getPublicBase()}/v/${code}`;
