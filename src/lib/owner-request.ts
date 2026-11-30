import { getSession } from "./db";
import { isSessionExpired } from "./auth.server";

export async function ownerRequest(request: Request): Promise<string | null> {
  const id = (request.headers.get("cookie") ?? "").split(";")
    .map((part) => part.trim()).find((part) => part.startsWith("drv_session="))
    ?.slice("drv_session=".length);
  if (!id || !/^[a-f0-9]{64}$/i.test(id)) return null;
  if (request.method !== "GET") {
    const origin = request.headers.get("origin");
    if (!origin || origin !== new URL(request.url).origin) return null;
  }
  const session = await getSession(id);
  return session && !isSessionExpired(session.expires_at) ? session.owner_id : null;
}
