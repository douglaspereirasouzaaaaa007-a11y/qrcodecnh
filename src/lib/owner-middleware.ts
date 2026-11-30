/**
 * TanStack Start server-function middleware that validates the session cookie
 * and ensures the caller is the system owner.
 * Replaces the old Supabase auth middleware.
 */
import { createMiddleware } from "@tanstack/react-start";
import { getSession } from "./db";
import { getSessionCookie, isSessionExpired } from "./auth.server";

export const requireOwner = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    const sessionId = getSessionCookie();
    if (!sessionId) throw new Error("Não autorizado.");

    const session = await getSession(sessionId);
    if (!session || isSessionExpired(session.expires_at)) {
      throw new Error("Sessão expirada. Faça login novamente.");
    }

    return next({ context: { ownerId: session.owner_id } });
  },
);
