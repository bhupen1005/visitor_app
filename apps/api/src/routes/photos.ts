import type { FastifyInstance } from 'fastify';
import multipart from '@fastify/multipart';
import { prisma } from '../lib/prisma.js';
import { normalizePhoto, ACCEPTED_IMAGE_MIME } from '../lib/image.js';
import { savePhotoBuffer } from '../lib/storage.js';
import { BadRequest } from '../lib/errors.js';

const PENDING_TTL_MIN = 30;
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB cap on raw upload

export async function photoRoutes(app: FastifyInstance) {
  await app.register(multipart, {
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  });

  // Public (no auth) — kiosk uploads selfies before the visit is created.
  // Hand back a `photoUploadId` that the visit-create call attaches to the visit.
  app.post('/upload', async (req) => {
    const file = await req.file();
    if (!file) throw BadRequest('No file uploaded');
    if (!ACCEPTED_IMAGE_MIME.has(file.mimetype)) {
      throw BadRequest(`Unsupported mime type: ${file.mimetype}`);
    }
    const raw = await file.toBuffer();
    if (raw.length === 0) throw BadRequest('Empty upload');

    let normalized: Buffer;
    try {
      normalized = await normalizePhoto(raw);
    } catch {
      throw BadRequest('Could not process image');
    }

    const saved = await savePhotoBuffer(normalized);
    const pending = await prisma.pendingUpload.create({
      data: {
        filePath: saved.relPath,
        expiresAt: new Date(Date.now() + PENDING_TTL_MIN * 60 * 1000),
      },
    });

    return {
      photoUploadId: pending.id,
      bytes: saved.size,
      expiresAt: pending.expiresAt.toISOString(),
    };
  });
}
