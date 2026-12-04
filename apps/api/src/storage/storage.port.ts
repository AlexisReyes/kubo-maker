export type StoredObject = {
  storageKey: string;
  absolutePath: string;
  contentType: string;
};

export type ObjectStorage = {
  put(storageKey: string, bytes: Buffer): Promise<void>;
  putReplace(storageKey: string, bytes: Buffer): Promise<void>;
  resolve(storageKey: string): string;
  delete(storageKey: string): Promise<void>;
};

export const OBJECT_STORAGE = Symbol("OBJECT_STORAGE");

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export type DetectedImage = {
  extension: "jpg" | "png" | "webp";
  contentType: "image/jpeg" | "image/png" | "image/webp";
};

export function detectImage(bytes: Buffer): DetectedImage | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { extension: "jpg", contentType: "image/jpeg" };
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { extension: "png", contentType: "image/png" };
  }
  if (
    bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  ) {
    return { extension: "webp", contentType: "image/webp" };
  }
  return null;
}
