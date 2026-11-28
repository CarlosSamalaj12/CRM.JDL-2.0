import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import jwt from 'jsonwebtoken';
import pool from '../config/db.js';
import { AppError } from '../middlewares/errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..');

export const MAINTENANCE_ADMIN_CODE = (process.env.MAINTENANCE_ADMIN_CODE || 'JDL-ADMIN-2026').trim().toUpperCase();

const DEFAULT_VERSION_INFO = Object.freeze({
  version: '0.0.0-dev',
  minVersion: '0.0.0-dev',
  required: false,
  forceLogout: false,
  message: '',
  deployedAt: new Date(0).toISOString(),
});

let cachedVersionRead = { value: null, mtimeMs: 0 };
let lastBroadcastedVersion = null;
let activeIo = null;
let versionWatcherTimer = null;

function emitForceLogout(ioInstance, parsed, sourceLabel) {
  if (!ioInstance) return;
  console.log(`[system] ${sourceLabel} detectó versión ${parsed.version}. Emitiendo system:force-logout.`);
  ioInstance.emit('system:force-logout', {
    version: parsed.version,
    forceLogout: true,
    message: parsed.message || 'Se ha desplegado una nueva versión del sistema.',
  });
}

export function readAppVersion(ioRef = activeIo) {
  try {
    const candidates = [
      path.join(PROJECT_ROOT, 'dist', 'version.json'),
      path.join(PROJECT_ROOT, 'public', 'version.json'),
      path.join(PROJECT_ROOT, 'version.json'),
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        const stat = fs.statSync(p);
        if (cachedVersionRead.mtimeMs !== stat.mtimeMs || !cachedVersionRead.value) {
          const raw = fs.readFileSync(p, 'utf8');
          const parsed = JSON.parse(raw);
          const previousVersion = cachedVersionRead.value ? cachedVersionRead.value.version : null;
          cachedVersionRead = { value: parsed, mtimeMs: stat.mtimeMs };

          if (previousVersion && parsed.version !== previousVersion && parsed.version !== '0.0.0-dev') {
            lastBroadcastedVersion = parsed.version;
            emitForceLogout(ioRef, parsed, 'Lectura en caliente');
          }
        }
        return cachedVersionRead.value;
      }
    }
  } catch {
    /* fallback a versión dev si el archivo no existe o está corrupto */
  }
  return { ...DEFAULT_VERSION_INFO };
}

export function startVersionWatcher(ioInstance) {
  if (ioInstance) activeIo = ioInstance;
  global.__readAppVersion = () => readAppVersion(activeIo);

  if (versionWatcherTimer) return versionWatcherTimer;

  versionWatcherTimer = setInterval(() => {
    try {
      const info = readAppVersion(activeIo);
      if (info && info.version && info.version !== '0.0.0-dev') {
        if (lastBroadcastedVersion && info.version !== lastBroadcastedVersion) {
          lastBroadcastedVersion = info.version;
          emitForceLogout(activeIo, info, 'Watcher');
        } else if (!lastBroadcastedVersion) {
          lastBroadcastedVersion = info.version;
        }
      }
    } catch {
      /* noop */
    }
  }, 15000);

  if (typeof versionWatcherTimer.unref === 'function') {
    versionWatcherTimer.unref();
  }
  return versionWatcherTimer;
}

// Exponer global.__readAppVersion inmediatamente al importar el módulo
global.__readAppVersion = () => readAppVersion(activeIo);

export async function checkDatabaseHealth() {
  const conn = await pool.getConnection();
  try {
    await conn.query('SELECT 1');
    return { ok: true, db: 'connected' };
  } finally {
    conn.release();
  }
}

export async function getMaintenanceStatus() {
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query(
      "SELECT clave, valor_json FROM app_state_kv WHERE clave IN ('maintenanceMode', 'maintenanceStartsAt')"
    );
    let maintenanceMode = false;
    let startsAt = null;
    for (const r of rows || []) {
      const claveStr = String(r.clave || '');
      const valorStr = String(r.valor_json || '');
      if (claveStr === 'maintenanceMode' && valorStr) {
        try { maintenanceMode = Boolean(JSON.parse(valorStr)); } catch { /* noop */ }
      }
      if (claveStr === 'maintenanceStartsAt' && valorStr) {
        try { startsAt = JSON.parse(valorStr); } catch { /* noop */ }
      }
    }
    return { maintenanceMode, startsAt };
  } finally {
    conn.release();
  }
}

export function verifyMaintenanceCode(rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  return Boolean(code && code === MAINTENANCE_ADMIN_CODE);
}

export function authorizeMaintenanceDisable({ rawCode, authHeader }) {
  if (verifyMaintenanceCode(rawCode)) {
    return { authorized: true };
  }

  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;
  if (!token) {
    return { authorized: false };
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return { authorized: false };
  }

  try {
    const decoded = jwt.verify(token, secret);
    const verInfo = readAppVersion();
    if (verInfo && verInfo.version && verInfo.version !== '0.0.0-dev' && verInfo.forceLogout !== false) {
      if (!decoded.appVersion || decoded.appVersion !== verInfo.version) {
        const err = new AppError(
          verInfo.message || 'Se ha desplegado una nueva versión del sistema. Inicie sesión nuevamente.',
          401,
          'VERSION_MISMATCH'
        );
        err.version = verInfo.version;
        throw err;
      }
    }
    const role = String(decoded?.rol || decoded?.role || '').trim().toLowerCase();
    if (['admin', 'administrador', 'superadmin'].includes(role)) {
      return { authorized: true };
    }
  } catch (err) {
    if (err instanceof AppError) throw err;
  }

  return { authorized: false };
}

export async function disableMaintenanceMode() {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      `INSERT INTO app_state_kv (clave, valor_json)
       VALUES ('maintenanceMode', 'false')
       ON DUPLICATE KEY UPDATE valor_json = 'false'`
    );
    await conn.query(
      `INSERT INTO app_state_kv (clave, valor_json)
       VALUES ('maintenanceStartsAt', 'null')
       ON DUPLICATE KEY UPDATE valor_json = 'null'`
    );
    await conn.commit();

    return {
      ok: true,
      maintenanceMode: false,
      message: 'Modo mantenimiento desactivado correctamente.',
    };
  } catch (err) {
    try { await conn.rollback(); } catch { /* noop */ }
    throw err;
  } finally {
    conn.release();
  }
}

// ─── Caché temporal de impresión HTML (TTL 5 min) ───
const PRINT_TTL_MS = 5 * 60 * 1000;
const printCache = new Map();

const printCleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [id, item] of printCache.entries()) {
    if (now - item.timestamp > PRINT_TTL_MS) {
      printCache.delete(id);
    }
  }
}, 60 * 1000);

if (typeof printCleanupTimer.unref === 'function') {
  printCleanupTimer.unref();
}

export function preparePrintDocument(html) {
  const id = 'print_' + crypto.randomBytes(8).toString('hex');
  printCache.set(id, { html, timestamp: Date.now() });
  return { id };
}

export function getPrintDocument(id) {
  const item = printCache.get(id);
  if (!item) return null;
  if (Date.now() - item.timestamp > PRINT_TTL_MS) {
    printCache.delete(id);
    return null;
  }
  return item.html;
}
