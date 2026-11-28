import { NextResponse } from "next/server";
import {
  clearDriveSession,
  readDriveSession,
} from "@/lib/googleDriveSession";

export async function POST() {
  const session = await readDriveSession();
  if (session?.accessToken) {
    // Best-effort token revocation
    try {
      await fetch(
        `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(
          session.refreshToken ?? session.accessToken
        )}`,
        { method: "POST" }
      );
    } catch {
      // Ignore network errors during revoke
    }
  }

  await clearDriveSession();
  return NextResponse.json({ ok: true });
}

