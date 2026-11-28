import { NextResponse } from "next/server";
import {
  DEFAULT_DRIVE_FOLDER_ID,
  ensureFreshDriveSession,
  getGoogleOAuthConfig,
  readDriveSession,
} from "@/lib/googleDriveSession";
import type { GoogleDriveStatus } from "@/types/purchase";

export async function GET() {
  const { configured } = getGoogleOAuthConfig();
  if (!configured) {
    const payload: GoogleDriveStatus = {
      configured: false,
      connected: false,
      needsReconnect: false,
      email: null,
      folderId: DEFAULT_DRIVE_FOLDER_ID,
      folderName: null,
    };
    return NextResponse.json(payload);
  }

  const session = await readDriveSession();
  if (!session) {
    const payload: GoogleDriveStatus = {
      configured: true,
      connected: false,
      needsReconnect: false,
      email: null,
      folderId: DEFAULT_DRIVE_FOLDER_ID,
      folderName: null,
    };
    return NextResponse.json(payload);
  }

  const fresh = await ensureFreshDriveSession(session);
  if (!fresh.ok) {
    const payload: GoogleDriveStatus = {
      configured: true,
      connected: false,
      needsReconnect: true,
      email: session.email,
      folderId: session.folderId ?? DEFAULT_DRIVE_FOLDER_ID,
      folderName: session.folderName,
    };
    return NextResponse.json(payload);
  }

  const payload: GoogleDriveStatus = {
    configured: true,
    connected: true,
    needsReconnect: false,
    email: fresh.session.email,
    folderId: fresh.session.folderId ?? DEFAULT_DRIVE_FOLDER_ID,
    folderName: fresh.session.folderName,
  };
  return NextResponse.json(payload);
}

