import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import type { UserRole } from "./types";

export const SESSION_COOKIE_NAME = "osg_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 jam (1 shift kerja kantor)

export interface SessionUser {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  branch: string;
  exp: number;
}

function getSessionSecret(): string {
  // shortcut: uses WA_API_KEY or dev fallback when AUTH_SECRET env var is not configured
  return (
    process.env.AUTH_SECRET ||
    process.env.WA_API_KEY ||
    "osg-mitra-syariah-dev-session-secret-2026"
  );
}

function signPayload(encodedPayload: string): string {
  return createHmac("sha256", getSessionSecret())
    .update(encodedPayload)
    .digest("base64url");
}

export function createSessionToken(
  user: Omit<SessionUser, "exp">,
  nowSeconds = Math.floor(Date.now() / 1000)
): string {
  const payload: SessionUser = {
    ...user,
    exp: nowSeconds + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayload(encoded);
  return `${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined | null,
  nowSeconds = Math.floor(Date.now() / 1000)
): SessionUser | null {
  if (!token) return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;

  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = signPayload(encoded);
  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionUser;
    if (!parsed?.id || !parsed?.username || !parsed?.role || typeof parsed.exp !== "number") {
      return null;
    }
    if (parsed.exp < nowSeconds) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getServerSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(raw);
}

export async function requirePageSession(): Promise<SessionUser> {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }
  return session;
}

export async function requireSession(
  allowedRoles?: UserRole[]
): Promise<{ ok: true; user: SessionUser } | { ok: false; response: NextResponse }> {
  const session = await getServerSession();
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: "Sesi login tidak valid atau telah berakhir. Silakan login kembali." },
        { status: 401 }
      ),
    };
  }

  if (allowedRoles && !allowedRoles.includes(session.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: `Akses ditolak untuk peran ${session.role}.` },
        { status: 403 }
      ),
    };
  }

  return { ok: true, user: session };
}
