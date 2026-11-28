import { NextRequest, NextResponse } from "next/server";
import {
  DEFAULT_DRIVE_FOLDER_ID,
  ensureFreshDriveSession,
  readDriveSession,
} from "@/lib/googleDriveSession";

export async function POST(request: NextRequest) {
  const session = await readDriveSession();
  if (!session) {
    return NextResponse.json(
      {
        ok: false,
        code: "NOT_CONNECTED",
        message: "Google Drive is not connected. Connect your account in Settings.",
      },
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

  const formData = await request.formData();
  const file = formData.get("file");
  const rawName = String(formData.get("filename") ?? "").trim();

  if (!(file instanceof Blob)) {
    return NextResponse.json(
      { ok: false, message: "Missing PDF file payload." },
      { status: 400 }
    );
  }

  const filename = rawName || "Expense_Report.pdf";
  const folderId = fresh.session.folderId ?? DEFAULT_DRIVE_FOLDER_ID;
  const pdfBuffer = Buffer.from(await file.arrayBuffer());

  const metadata: {
    name: string;
    mimeType: string;
    parents?: string[];
  } = {
    name: filename,
    mimeType: "application/pdf",
  };
  if (folderId) {
    metadata.parents = [folderId];
  }

  const boundary = `zorveia_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  const preamble =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/pdf\r\n\r\n`;
  const epilogue = `\r\n--${boundary}--`;

  const multipartBody = Buffer.concat([
    Buffer.from(preamble, "utf8"),
    pdfBuffer,
    Buffer.from(epilogue, "utf8"),
  ]);

  const uploadRes = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${fresh.session.accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  if (uploadRes.status === 401) {
    return NextResponse.json(
      {
        ok: false,
        code: "RECONNECT_REQUIRED",
        message:
          "Google Drive session expired. Please reconnect your Google account.",
      },
      { status: 401 }
    );
  }

  if (uploadRes.status === 403 || uploadRes.status === 404) {
    let googleReason = "";
    let googleMsg = "";
    try {
      const errJson = (await uploadRes.json()) as {
        error?: {
          message?: string;
          errors?: Array<{ reason?: string; message?: string }>;
        };
      };
      googleReason = errJson.error?.errors?.[0]?.reason ?? "";
      googleMsg = errJson.error?.message ?? "";
    } catch {
      // Ignore JSON parse error
    }

    if (googleReason === "accessNotConfigured") {
      return NextResponse.json(
        {
          ok: false,
          code: "API_DISABLED",
          message:
            "Google Drive API is not enabled in your Google Cloud project. Enable 'Google Drive API' in Google Cloud Console, then click Retry Upload.",
        },
        { status: 403 }
      );
    }

    if (googleReason === "insufficientPermissions") {
      return NextResponse.json(
        {
          ok: false,
          code: "RECONNECT_REQUIRED",
          message:
            "Google Drive permission checkbox was not granted. Click Reconnect Google and allow Google Drive access.",
        },
        { status: 403 }
      );
    }

    if (
      uploadRes.status === 404 ||
      googleReason === "insufficientFilePermissions" ||
      googleReason === "notFound"
    ) {
      return NextResponse.json(
        {
          ok: false,
          code: "FOLDER_NOT_ACCESSIBLE",
          message:
            "This folder cannot be written to under app-only (drive.file) permission. Open Settings, click 'Create App Folder', then click Retry Upload.",
        },
        { status: 403 }
      );
    }

    return NextResponse.json(
      {
        ok: false,
        code: "UPLOAD_FORBIDDEN",
        message: `Google Drive upload blocked (${uploadRes.status}): ${googleMsg || googleReason || "Permission denied"}`,
      },
      { status: 403 }
    );
  }

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    return NextResponse.json(
      {
        ok: false,
        code: "UPLOAD_FAILED",
        message: `Google Drive upload failed (${uploadRes.status}): ${errText.slice(0, 160)}`,
      },
      { status: 500 }
    );
  }

  const uploaded = (await uploadRes.json()) as {
    id: string;
    name: string;
    webViewLink?: string;
  };

  return NextResponse.json({
    ok: true,
    fileId: uploaded.id,
    name: uploaded.name,
    webViewLink: uploaded.webViewLink ?? null,
    folderId,
  });
}

