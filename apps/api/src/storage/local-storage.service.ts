import { Injectable } from "@nestjs/common";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { apiError } from "../http/api-error";
import type { ObjectStorage } from "./storage.port";

@Injectable()
export class LocalObjectStorage implements ObjectStorage {
  private readonly root: string;

  constructor() {
    const root = process.env.KUBO_STORAGE_DIR;
    if (!root?.trim()) {
      throw new Error("KUBO_STORAGE_DIR must be set to a writable local directory.");
    }
    this.root = path.resolve(root.trim());
  }

  async put(storageKey: string, bytes: Buffer): Promise<void> {
    const absolutePath = this.resolve(storageKey);
    await mkdir(path.dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, bytes, { flag: "wx" });
  }

  async putReplace(storageKey: string, bytes: Buffer): Promise<void> {
    const absolutePath = this.resolve(storageKey);
    await mkdir(path.dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, bytes);
  }

  resolve(storageKey: string): string {
    if (!storageKey || storageKey.includes("\0") || path.isAbsolute(storageKey)) {
      throw apiError("bad_request", "validation", "Storage key is invalid.");
    }
    const normalized = path.normalize(storageKey);
    if (normalized.startsWith("..") || path.isAbsolute(normalized)) {
      throw apiError("bad_request", "validation", "Storage key is invalid.");
    }
    const absolutePath = path.resolve(this.root, normalized);
    if (!absolutePath.startsWith(`${this.root}${path.sep}`) && absolutePath !== this.root) {
      throw apiError("bad_request", "validation", "Storage key is invalid.");
    }
    return absolutePath;
  }

  async delete(storageKey: string): Promise<void> {
    const absolutePath = this.resolve(storageKey);
    try {
      await unlink(absolutePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw error;
      }
    }
  }
}
