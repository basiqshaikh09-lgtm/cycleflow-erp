// "Save the nightly backup to this computer by itself." The choice is kept per browser
// (this computer), per shop. localStorage can be blocked, so every access is guarded.
const onKey = (orgId: string) => `cf-backup-auto:${orgId}`;
const lastKey = (orgId: string) => `cf-backup-last:${orgId}`;

function read(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function write(key: string, value: string): boolean {
  try { window.localStorage.setItem(key, value); return true; } catch { return false; }
}

export const isAutoDownloadOn = (orgId: string) => read(onKey(orgId)) === "on";
export const setAutoDownload = (orgId: string, on: boolean) => write(onKey(orgId), on ? "on" : "off");
export const lastSavedBackup = (orgId: string) => read(lastKey(orgId));
export const markBackupSaved = (orgId: string, fileId: string) => write(lastKey(orgId), fileId);

// Fetches one nightly backup and saves it in the browser's download folder.
export async function saveBackupFile(fileId: string, fileName: string): Promise<void> {
  const res = await fetch(`/api/backup/file?id=${encodeURIComponent(fileId)}`);
  if (!res.ok || (res.headers.get("content-type") ?? "").includes("text/html")) throw new Error("backup not available");
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
