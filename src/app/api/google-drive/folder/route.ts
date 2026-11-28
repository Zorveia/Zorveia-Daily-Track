import { NextRequest, NextResponse } from "next/server";
import {
  ensureFreshDriveSession,
  extractDriveFolderId,
  readDriveSession,
  writeDriveSession,
} from "@/lib/googleDriveSession";

interface DriveFolderItem {
  id: string;
  name: string;
}

export async function GET() {
  const session = await readDriveSession();
  if (!session) {
    return NextResponse.json(
      { ok: false, code: "NOT_CONNECTED", message: "Google Drive is not connected." },
      { status: 401 }
    );
  }

  const fresh = await ensureFreshDriveSession(session);
  if (!fresh.ok) {
    return NextResponse.json(
      { ok: false, code: fresh.reason, message: fresh.message },
      { status: 401 }
    );
  }

  const params = new URLSearchParams({
    q: "mimeType='application/vnd.google-apps.folder' and trashed=false",
    fields: "files(id,name)",
    orderBy: "name",
    pageSize: "50",
  });

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${fresh.session.accessToken}` },
    }
  );

  if (res.status === 401 || res.status === 403) {
    return NextResponse.json(
      {
        ok: false,
        code: "RECONNECT_REQUIRED",
        message: "Google Drive permissions expired. Please reconnect.",
      },
      { status: 401 }
    );
  }

  if (!res.ok) {
    return NextResponse.json(
      { ok: false, message: "Failed to list Google Drive folders." },
      { status: 500 }
    );
  }

  const data = (await res.json()) as { files?: DriveFolderItem[] };
  return NextResponse.json({
    ok: true,
    folders: data.files ?? [],
    folderId: fresh.session.folderId,
    folderName: fresh.session.folderName,
  });
}

export async function POST(request: NextRequest) {
  const session = await readDriveSession();
  if (!session) {
    return NextResponse.json(
      { ok: false, code: "NOT_CONNECTED", message: "Google Drive is not connected." },
      { status: 401 }
    );
  }

  const fresh = await ensureFreshDriveSession(session);
  if (!fresh.ok) {
    return NextResponse.json(
      { ok: false, code: fresh.reason, message: fresh.message },
      { status: 401 }
    );
  }

  const body = (await request.json()) as {
    action?: "set" | "create";
    folderInput?: string;
    folderName?: string;
  };

  if (body.action === "create") {
    const name = (body.folderName ?? "").trim() || "Zorveia Daily Track Reports";
    const createRes = await fetch("https://www.googleapis.com/drive/v3/files", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${fresh.session.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name,
        mimeType: "application/vnd.google-apps.folder",
      }),
    });

    if (createRes.status === 401 || createRes.status === 403) {
      return NextResponse.json(
        {
          ok: false,
          code: "RECONNECT_REQUIRED",
          message: "Google Drive permissions expired. Please reconnect.",
        },
        { status: 401 }
      );
    }

    if (!createRes.ok) {
      return NextResponse.json(
        { ok: false, message: "Could not create folder in Google Drive." },
        { status: 500 }
      );
    }

    const created = (await createRes.json()) as DriveFolderItem;
    await writeDriveSession({
      ...fresh.session,
      folderId: created.id,
      folderName: created.name,
    });

    return NextResponse.json({
      ok: true,
      folderId: created.id,
      folderName: created.name,
    });
  }

  // Default action: "set"
  const folderId = extractDriveFolderId(body.folderInput ?? "");
  if (!folderId) {
    return NextResponse.json(
      { ok: false, message: "Enter a valid Google Drive folder URL or ID." },
      { status: 400 }
    );
  }

  // Best-effort lookup of folder name (succeeds for app-accessible folders)
  let resolvedName: string | null = body.folderName?.trim() || null;
  try {
    const metaRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        folderId
      )}?fields=id,name,mimeType`,
      {
        headers: { Authorization: `Bearer ${fresh.session.accessToken}` },
      }
    );
    if (metaRes.ok) {
      const meta = (await metaRes.json()) as {
        id: string;
        name: string;
        mimeType?: string;
      };
      if (meta.mimeType && meta.mimeType !== "application/vnd.google-apps.folder") {
        return NextResponse.json(
          { ok: false, message: "The provided ID is not a Google Drive folder." },
          { status: 400 }
        );
      }
      resolvedName = meta.name;
    }
  } catch {
    // Non-fatal
  }

  await writeDriveSession({
    ...fresh.session,
    folderId,
    folderName: resolvedName,
  });

  return NextResponse.json({
    ok: true,
    folderId,
    folderName: resolvedName,
  });
}

