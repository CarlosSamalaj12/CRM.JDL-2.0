const ALLOWED_RASTER_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/bmp',
  'image/x-ms-bmp',
]);

/**
 * Inspecciona los primeros bytes (magic bytes) para verificar que el archivo
 * realmente corresponda a una imagen rasterizada segura (JPEG, PNG, GIF, WebP o BMP).
 */
export function detectRasterImageMime(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // GIF: GIF87a / GIF89a
  if (
    buffer.length >= 6 &&
    buffer.subarray(0, 4).toString('ascii') === 'GIF8' &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return 'image/gif';
  }

  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  // BMP: BM
  if (buffer[0] === 0x42 && buffer[1] === 0x4d) {
    return 'image/bmp';
  }

  return null;
}

export function isAllowedImageMime(mimetype) {
  return ALLOWED_RASTER_MIMES.has(String(mimetype || '').toLowerCase().trim());
}

/**
 * Middleware post-multer: valida firma binaria del buffer y normaliza req.file.mimetype.
 */
export function validateUploadedRasterImage(req, res, next) {
  if (!req.file) return next();

  const detectedMime = detectRasterImageMime(req.file.buffer);
  if (!detectedMime) {
    return res.status(400).json({
      message: 'El archivo no corresponde a una imagen válida (jpg, png, gif, webp o bmp).',
    });
  }

  req.file.mimetype = detectedMime;
  return next();
}
