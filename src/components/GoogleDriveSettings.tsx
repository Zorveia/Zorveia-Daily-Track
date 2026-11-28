"use client";

import { useCallback, useEffect, useState } from "react";
import type { GoogleDriveStatus } from "@/types/purchase";

interface DriveFolderItem {
  id: string;
  name: string;
}

interface GoogleDriveSettingsProps {
  status: GoogleDriveStatus | null;
  loadingStatus: boolean;
  onRefreshStatus: () => Promise<void>;
}

const DEFAULT_FOLDER_URL =
  "https://drive.google.com/drive/folders/1I2TWikqg8cmTVqR3ozRlo9ZKU3N5Kuck?usp=sharing";

export function GoogleDriveSettings({
  status,
  loadingStatus,
  onRefreshStatus,
}: GoogleDriveSettingsProps) {
  const [folderInput, setFolderInput] = useState(
    status?.folderId ?? "1I2TWikqg8cmTVqR3ozRlo9ZKU3N5Kuck"
  );
  const [newFolderName, setNewFolderName] = useState(
    "Zorveia Daily Track Reports"
  );
  const [folders, setFolders] = useState<DriveFolderItem[]>([]);
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [savingFolder, setSavingFolder] = useState(false);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadFolders = useCallback(async () => {
    if (!status?.connected) {
      setFolders([]);
      return;
    }
    setLoadingFolders(true);
    try {
      const res = await fetch("/api/google-drive/folder");
      const data = (await res.json()) as {
        ok?: boolean;
        folders?: DriveFolderItem[];
      };
      if (res.ok && data.ok) {
        setFolders(data.folders ?? []);
      }
    } catch {
      // Ignore folder list fetch errors
    } finally {
      setLoadingFolders(false);
    }
  }, [status?.connected]);

  useEffect(() => {
    if (!status?.connected) return;
    let cancelled = false;

    fetch("/api/google-drive/folder")
      .then((res) =>
        res.ok
          ? (res.json() as Promise<{
              ok?: boolean;
              folders?: DriveFolderItem[];
            }>)
          : null
      )
      .then((data) => {
        if (!cancelled && data?.ok) {
          setFolders(data.folders ?? []);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [status?.connected]);

  async function handleSaveFolder(inputToSave?: string, explicitName?: string) {
    setMessage(null);
    setSavingFolder(true);
    try {
      const res = await fetch("/api/google-drive/folder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set",
          folderInput: inputToSave ?? folderInput,
          folderName: explicitName,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        folderId?: string;
        folderName?: string | null;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.message ?? "Failed to update destination folder.");
      }
      setFolderInput(data.folderId ?? "");
      await onRefreshStatus();
      setMessage({
        type: "success",
        text: `Destination folder updated${
          data.folderName ? ` to "${data.folderName}"` : ""
        }.`,
      });
    } catch (err) {
      setMessage({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Failed to save destination folder.",
      });
    } finally {
      setSavingFolder(false);
    }
  }

  async function handleCreateFolder() {
    setMessage(null);
    setCreatingFolder(true);
    try {
      const res = await fetch("/api/google-drive/folder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          folderName: newFolderName,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        folderId?: string;
        folderName?: string;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.message ?? "Failed to create folder.");
      }
      setFolderInput(data.folderId ?? "");
      await onRefreshStatus();
      await loadFolders();
      setMessage({
        type: "success",
        text: `Created and selected folder "${data.folderName}" in Google Drive.`,
      });
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to create folder.",
      });
    } finally {
      setCreatingFolder(false);
    }
  }

  async function handleDisconnect() {
    setMessage(null);
    setDisconnecting(true);
    try {
      await fetch("/api/google-drive/disconnect", { method: "POST" });
      setFolders([]);
      await onRefreshStatus();
      setMessage({
        type: "success",
        text: "Google Drive disconnected.",
      });
    } catch {
      setMessage({
        type: "error",
        text: "Failed to disconnect Google Drive.",
      });
    } finally {
      setDisconnecting(false);
    }
  }

  const configured = status?.configured ?? false;
  const connected = status?.connected ?? false;
  const needsReconnect = status?.needsReconnect ?? false;

  return (
    <div className="space-y-6">
      {/* Connection Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-semibold text-slate-900">
                Google Drive Auto-Backup
              </h2>
              {loadingStatus ? (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">
                  Checking...
                </span>
              ) : !configured ? (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                  Setup Required
                </span>
              ) : needsReconnect ? (
                <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                  Reconnect Required
                </span>
              ) : connected ? (
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                  Connected
                </span>
              ) : (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                  Not Connected
                </span>
              )}
            </div>

            <p className="mt-1 text-sm text-slate-600">
              {connected
                ? `Connected as ${status?.email ?? "your Google account"}. When you download a PDF report, it will also upload automatically to your selected Drive folder.`
                : needsReconnect
                  ? "Your Google Drive session expired or permissions were revoked. Reconnect to resume automatic PDF backups."
                  : "Connect your Google account to automatically upload downloaded PDF reports to Google Drive."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            {configured && (!connected || needsReconnect) && (
              <a
                href="/api/google-drive/auth"
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
              >
                {needsReconnect ? "Reconnect Google Drive" : "Connect Google Drive"}
              </a>
            )}
            {connected && (
              <>
                <a
                  href="/api/google-drive/auth"
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Switch Account
                </a>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  disabled={disconnecting}
                  className="rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                >
                  {disconnecting ? "Disconnecting..." : "Disconnect"}
                </button>
              </>
            )}
          </div>
        </div>

        {!loadingStatus && !configured && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <p className="font-semibold">
              Google OAuth environment variables are not set on the server.
            </p>
            <p className="mt-1">
              Add <code className="font-mono">GOOGLE_CLIENT_ID</code> and{" "}
              <code className="font-mono">GOOGLE_CLIENT_SECRET</code> in{" "}
              <code className="font-mono">.env.local</code> and your Vercel
              Project Environment Variables.
            </p>
          </div>
        )}

        {message && (
          <p
            role="status"
            className={`mt-4 rounded-lg border px-3 py-2 text-xs font-medium ${
              message.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {message.text}
          </p>
        )}
      </section>

      {/* Destination Folder Card */}
      {connected && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Destination Google Drive Folder
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Current folder:{" "}
              <span className="font-semibold text-slate-800">
                {status?.folderName
                  ? `${status.folderName} (${status.folderId})`
                  : status?.folderId ?? "Root (My Drive)"}
              </span>
              {status?.folderId && (
                <>
                  {" "}
                  •{" "}
                  <a
                    href={`https://drive.google.com/drive/folders/${status.folderId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-emerald-700 underline hover:text-emerald-800"
                  >
                    Open Folder in Drive
                  </a>
                </>
              )}
            </p>
          </div>

          {/* Paste Folder URL or ID */}
          <div className="space-y-2">
            <label
              htmlFor="drive-folder-input"
              className="block text-xs font-medium text-slate-700"
            >
              Google Drive Folder URL or ID
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="drive-folder-input"
                type="text"
                value={folderInput}
                onChange={(e) => setFolderInput(e.target.value)}
                placeholder="Paste Google Drive folder URL or ID"
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
              />
              <button
                type="button"
                onClick={() => handleSaveFolder()}
                disabled={savingFolder}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
              >
                {savingFolder ? "Saving..." : "Save Folder"}
              </button>
              <button
                type="button"
                onClick={() => handleSaveFolder(DEFAULT_FOLDER_URL)}
                disabled={savingFolder}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Use Default Folder
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Note: Because this app only requests minimal{" "}
              <code className="font-mono">drive.file</code> permissions, it can
              always upload to folders created by this app below.
            </p>
          </div>

          {/* Create App-Managed Folder */}
          <div className="border-t border-slate-100 pt-4 space-y-2">
            <label
              htmlFor="new-drive-folder"
              className="block text-xs font-medium text-slate-700"
            >
              Or Create a New Folder in Google Drive
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="new-drive-folder"
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Folder name"
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
              />
              <button
                type="button"
                onClick={handleCreateFolder}
                disabled={creatingFolder}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
              >
                {creatingFolder ? "Creating..." : "Create App Folder"}
              </button>
            </div>
          </div>

          {/* App-Accessible Folders */}
          <div className="border-t border-slate-100 pt-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                App-Accessible Drive Folders
              </span>
              <button
                type="button"
                onClick={loadFolders}
                disabled={loadingFolders}
                className="text-xs font-medium text-slate-600 underline hover:text-slate-900"
              >
                {loadingFolders ? "Refreshing..." : "Refresh"}
              </button>
            </div>

            {folders.length === 0 ? (
              <p className="text-xs text-slate-500">
                No app-created folders found yet. Click{" "}
                <strong>Create App Folder</strong> above to create one.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {folders.map((f) => {
                  const isSelected = status?.folderId === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => handleSaveFolder(f.id, f.name)}
                      disabled={savingFolder}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        isSelected
                          ? "bg-slate-900 text-white"
                          : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {f.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
