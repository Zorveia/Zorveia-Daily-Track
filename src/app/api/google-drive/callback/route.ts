import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import {
  DEFAULT_DRIVE_FOLDER_ID,
  GDRIVE_STATE_COOKIE,
  getGoogleOAuthConfig,
  readDriveSession,
  writeDriveSession,
} from "@/lib/googleDriveSession";

export async function GET(request: NextRequest) {
  const origin = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const oauthError = searchParams.get("error");

  if (oauthError) {
    return NextResponse.redirect(
      `${origin}/?drive=error&reason=${encodeURIComponent(oauthError)}`
    );
  }

  const cookieStore = await cookies();
  const expectedState = cookieStore.get(GDRIVE_STATE_COOKIE)?.value;
  cookieStore.delete(GDRIVE_STATE_COOKIE);

  if (!code || !state || !expectedState || state !== expectedState) {
    return NextResponse.redirect(
      `${origin}/?drive=error&reason=${encodeURIComponent(
        "Invalid or expired OAuth state. Please try connecting again."
      )}`
    );
  }

  const { clientId, clientSecret, configured } = getGoogleOAuthConfig();
  if (!configured) {
    return NextResponse.redirect(
      `${origin}/?drive=error&reason=${encodeURIComponent(
        "Google OAuth credentials are missing on the server."
      )}`
    );
  }

  const redirectUri = `${origin}/api/google-drive/callback`;
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }).toString(),
  });

  if (!tokenRes.ok) {
    return NextResponse.redirect(
      `${origin}/?drive=error&reason=${encodeURIComponent(
        "Failed to exchange Google authorization code."
      )}`
    );
  }

  const tokenData = (await tokenRes.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
  };

  let email: string | null = null;
  try {
    const userRes = await fetch(
      "https://www.googleapis.com/oauth2/v2/userinfo",
      {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      }
    );
    if (userRes.ok) {
      const userData = (await userRes.json()) as { email?: string };
      email = userData.email ?? null;
    }
  } catch {
    // Non-fatal if userinfo fails
  }

  const existing = await readDriveSession();

  await writeDriveSession({
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token ?? existing?.refreshToken ?? null,
    expiryDate: Date.now() + (tokenData.expires_in ?? 3600) * 1000,
    email,
    folderId: existing?.folderId ?? DEFAULT_DRIVE_FOLDER_ID,
    folderName: existing?.folderName ?? null,
  });

  return NextResponse.redirect(`${origin}/?drive=connected`);
}

