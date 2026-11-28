import crypto from 'crypto';
import bcrypt from 'bcryptjs';

const BCRYPT_PREFIX_RE = /^\$2[aby]\$\d{2}\$/;

export function hashPasswordScrypt(password, saltHex) {
  return new Promise((resolve, reject) => {
    const salt = Buffer.from(saltHex, 'hex');
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(derivedKey.toString('hex'));
    });
  });
}

export async function ensurePasswordHash(rawPassword) {
  const value = String(rawPassword || '').trim();
  if (!value) return null;
  if (value.startsWith('scrypt$')) return value;
  const saltHex = crypto.randomBytes(16).toString('hex');
  const hashHex = await hashPasswordScrypt(value, saltHex);
  return `scrypt$16384$8$1$${saltHex}$${hashHex}`;
}

export async function verifyPassword(rawPassword, storedPassword) {
  const raw = String(rawPassword || '');
  const stored = String(storedPassword || '');
  if (!stored) return false;

  if (stored.startsWith('scrypt$')) {
    const parts = stored.split('$');
    if (parts.length !== 6) return false;
    const saltHex = parts[4];
    const expectedHex = parts[5];
    const gotHex = await hashPasswordScrypt(raw, saltHex);
    try {
      return crypto.timingSafeEqual(Buffer.from(expectedHex, 'hex'), Buffer.from(gotHex, 'hex'));
    } catch {
      return false;
    }
  }

  // Fallback legacy para hashes bcryptjs generados por userController anterior
  if (BCRYPT_PREFIX_RE.test(stored)) {
    try {
      return await bcrypt.compare(raw, stored);
    } catch {
      return false;
    }
  }

  // Fallback legacy para contraseñas en texto plano (se migran a scrypt al autenticar)
  return stored === raw;
}
