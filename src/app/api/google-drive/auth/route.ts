import crypto from "crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import {
  GDRIVE_STATE_COOKIE,
  GOOGLE_DRIVE_SCOPES,
  getGoogleOAuthConfig,
} from "@/lib/googleDriveSession";

export async function GET(request: NextRequest) {
  const { clientId, configured } = getGoogleOAuthConfig();
  const origin = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;

  if (!configured) {
    return NextResponse.redirect(
      `${origin}/?drive=error&reason=${encodeURIComponent(
        "Google OAuth is not configured on the server."
      )}`
    );
  }

  const state = crypto.randomBytes(24).toString("base64url");
  const cookieStore = await cookies();
  cookieStore.set(GDRIVE_STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 10, // 10 minutes
  });

  const redirectUri = `${origin}/api/google-drive/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: GOOGLE_DRIVE_SCOPES,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });

  return NextResponse.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
  );
}

