/**
 * Saves a blob as a file through a temporary link. The audio route needs the
 * JWT header, so a plain <a href> cannot be used: the file is first fetched
 * with HttpClient, then handed to the browser here.
 */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
