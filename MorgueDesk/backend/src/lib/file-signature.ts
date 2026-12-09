import { open } from "node:fs/promises";

export async function hasValidFileSignature(filePath: string, mimeType: string): Promise<boolean> {
  const handle = await open(filePath, "r");
  try {
    const buffer = Buffer.alloc(8);
    const { bytesRead } = await handle.read(buffer, 0, 8, 0);
    if (mimeType === "application/pdf") return bytesRead >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-";
    if (mimeType === "image/png") return bytesRead >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    if (mimeType === "image/jpeg") return bytesRead >= 3 && buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
    return false;
  } finally {
    await handle.close();
  }
}
