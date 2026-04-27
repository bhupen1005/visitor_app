import path from 'node:path';
import { mkdir, writeFile, stat, readFile, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { loadEnv } from './env.js';

function photoRoot() {
  return path.resolve(loadEnv().PHOTO_ROOT);
}

export interface SavedPhoto {
  /** Path relative to PHOTO_ROOT, suitable for storing in the DB. */
  relPath: string;
  /** Absolute path on disk. */
  absPath: string;
  size: number;
}

export async function savePhotoBuffer(buf: Buffer): Promise<SavedPhoto> {
  const now = new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const fileName = `${randomUUID()}.jpg`;

  const relPath = path.posix.join(yyyy, mm, fileName);
  const absPath = path.join(photoRoot(), yyyy, mm, fileName);
  await mkdir(path.dirname(absPath), { recursive: true });
  await writeFile(absPath, buf);
  const s = await stat(absPath);
  return { relPath, absPath, size: s.size };
}

export async function readPhoto(relPath: string): Promise<Buffer> {
  // Defence: refuse path traversal.
  if (!isSafeRelPath(relPath)) {
    throw new Error('Unsafe photo path');
  }
  return readFile(path.join(photoRoot(), relPath));
}

export async function deletePhoto(relPath: string): Promise<void> {
  if (!isSafeRelPath(relPath)) return;
  await unlink(path.join(photoRoot(), relPath)).catch(() => undefined);
}

export function isSafeRelPath(relPath: string): boolean {
  if (!relPath || relPath.includes('\0')) return false;
  if (path.isAbsolute(relPath)) return false;
  const normalized = path.posix.normalize(relPath);
  return !normalized.startsWith('..') && !normalized.includes('../') && normalized === relPath;
}
