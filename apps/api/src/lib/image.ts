import sharp from 'sharp';

export const PHOTO_MAX_DIMENSION = 1024;
export const PHOTO_JPEG_QUALITY = 85;

export async function normalizePhoto(input: Buffer): Promise<Buffer> {
  // Re-encode to a sane JPEG: strip metadata, fit within max dimension, normalize quality.
  return sharp(input, { failOn: 'truncated' })
    .rotate() // honour EXIF orientation, then strip metadata
    .resize({
      width: PHOTO_MAX_DIMENSION,
      height: PHOTO_MAX_DIMENSION,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .jpeg({ quality: PHOTO_JPEG_QUALITY, mozjpeg: true })
    .toBuffer();
}

export const ACCEPTED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);
