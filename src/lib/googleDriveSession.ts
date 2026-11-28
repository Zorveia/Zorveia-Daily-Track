import crypto from "crypto";
import { cookies } from "next/headers";

export const GDRIVE_SESSION_COOKIE = "gdrive_session";
export const GDRIVE_STATE_COOKIE = "gdrive_oauth_state";
export const DEFAULT_DRIVE_FOLDER_ID = "1I2TWikqg8cmTVqR3ozRlo9ZKU3N5Kuck";

export const GOOGLE_DRIVE_SCOPES = [
  "https://www.googleapis.com/auth/drive.file",
  "openid",
  "email",
].join(" ");

export interface GoogleDriveSession {
  accessToken: string;
  refreshToken: string | null;
  expiryDate: number; // epoch ms
  email: string | null;
  folderId: string | null;
  folderName: string | null;
}

export function getGoogleOAuthConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID ?? "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET ?? "";
  const cookieSecret = process.env.GOOGLE_OAUTH_COOKIE_SECRET ?? clientSecret;
  const configured = Boolean(clientId && clientSecret);

  return { clientId, clientSecret, cookieSecret, configured };
}

function deriveAesKey(secret: string): Buffer {
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptSession(
  session: GoogleDriveSession,
  secret: string
): string {
  const iv = crypto.randomBytes(12);
  const key = deriveAesKey(secret);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = JSON.stringify(session);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

export function decryptSession(
  token: string,
  secret: string
): GoogleDriveSession | null {
  try {
    const buf = Buffer.from(token, "base64url");
    if (buf.length < 29) return null;
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const ciphertext = buf.subarray(28);
    const key = deriveAesKey(secret);
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString("utf8");
    return JSON.parse(decrypted) as GoogleDriveSession;
  } catch {
    return null;
  }
}

export async function readDriveSession(): Promise<GoogleDriveSession | null> {
  const { cookieSecret, configured } = getGoogleOAuthConfig();
  if (!configured || !cookieSecret) return null;
  const cookieStore = await cookies();
  const raw = cookieStore.get(GDRIVE_SESSION_COOKIE)?.value;
  if (!raw) return null;
  return decryptSession(raw, cookieSecret);
}

export async function writeDriveSession(
  session: GoogleDriveSession
): Promise<void> {
  const { cookieSecret } = getGoogleOAuthConfig();
  const cookieStore = await cookies();
  const encrypted = encryptSession(session, cookieSecret);
  cookieStore.set(GDRIVE_SESSION_COOKIE, encrypted, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });
}

export async function clearDriveSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(GDRIVE_SESSION_COOKIE);
}

export function extractDriveFolderId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Match https://drive.google.com/drive/folders/<ID>...
  const urlMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (urlMatch?.[1]) return urlMatch[1];

  // Match raw folder ID (alphanumeric, -, _)
  if (/^[a-zA-Z0-9_-]{10,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export async function ensureFreshDriveSession(
  session: GoogleDriveSession
): Promise<
  | { ok: true; session: GoogleDriveSession }
  | { ok: false; reason: "RECONNECT_REQUIRED"; message: string }
> {
  const now = Date.now();
  // Refresh if within 60 seconds of expiry
  if (session.accessToken && session.expiryDate > now + 60_000) {
    return { ok: true, session };
  }

  if (!session.refreshToken) {
    return {
      ok: false,
      reason: "RECONNECT_REQUIRED",
      message: "Google session expired. Please reconnect your Google account.",
    };
  }

  const { clientId, clientSecret } = getGoogleOAuthConfig();
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: session.refreshToken,
    grant_type: "refresh_token",
  });

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!res.ok) {
    return {
      ok: false,
      reason: "RECONNECT_REQUIRED",
      message:
        "Google Drive permissions expired or were revoked. Please reconnect your Google account.",
    };
  }

  const data = (await res.json()) as {
    access_token: string;
    expires_in?: number;
    refresh_token?: string;
  };

  const updated: GoogleDriveSession = {
    ...session,
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? session.refreshToken,
    expiryDate: Date.now() + (data.expires_in ?? 3600) * 1000,
  };

  await writeDriveSession(updated);
  return { ok: true, session: updated };
}

