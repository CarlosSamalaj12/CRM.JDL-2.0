const path = require("path");
const express = require("express");
const mariadb = require("mariadb");
const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const compression = require("compression");
require("dotenv").config();
const { createGoogleEvent, createUserReminder, deleteUserReminder } = require("./googleCalendar.cjs");
const webpush = require('web-push');

// Serialización segura de BigInt para respuestas Express JSON y Socket.io
BigInt.prototype.toJSON = function () {
  const num = Number(this);
  return Number.isSafeInteger(num) ? num : this.toString();
};

// VAPID keys para Web Push
const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || '';
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || '';

if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(
    'mailto:sistema@jardinesdellago.com',
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY
  );
  console.log('[WEB PUSH] VAPID configurado correctamente.');
} else {
  console.warn('[WEB PUSH] ⚠️ VAPID keys no configuradas en .env. Ejecuta: npx web-push generate-vapid-keys');
}

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error('[server] JWT_SECRET no está definido en las variables de entorno. Agrega JWT_SECRET a tu archivo .env');
}

// Normaliza roles del CRM a formato capitalizado que esperan los controllers de Informes Eventos
// 'admin' → 'Admin', 'vendedor' → 'Vendedor', 'recepcionista' → 'FrontOffice'
function normalizeRoleForJWT(role) {
  const raw = String(role || '').trim().toLowerCase();
  if (raw === 'admin') return 'Admin';
  if (raw === 'recepcionista' || raw === 'frontoffice' || raw === 'front_office') return 'FrontOffice';
  if (raw === 'vendedor' || raw === 'vendedor(a)' || raw === 'sales') return 'Vendedor';
  return raw ? raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase() : 'Vendedor';
}

function sanitizeForLog(obj) {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj === 'string') {
    if (obj.length > 800) {
      return obj.slice(0, 800) + "... [Truncado por tamaño]";
    }
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map(sanitizeForLog);
  }
  if (typeof obj === 'object') {
    const res = {};
    for (const key of Object.getOwnPropertyNames(obj)) {
      try {
        res[key] = sanitizeForLog(obj[key]);
      } catch (err) {}
    }
    return res;
  }
  return obj;
}

const APP_PORT = Number(process.env.APP_PORT || 3000);
const DB_HOST = process.env.DB_HOST || "127.0.0.1";
const DB_PORT = Number(process.env.DB_PORT || 3306);
const DB_USER = process.env.DB_USER || "root";
const DB_PASSWORD = process.env.DB_PASSWORD || "";
const DB_NAME = process.env.DB_NAME || "crm_jdl";

const REQUIRED_TABLES = [
  "salones",
  "usuarios",
  "empresas",
  "encargados_empresa",
  "eventos",
  "cotizaciones_evento",
  "items_cotizacion_evento",
  "cotizacion_versiones_evento",
  "items_cotizacion_version_evento",
  "historial_evento",
  "recordatorios_evento",
  "anticipos_evento",
];

const pool = mariadb.createPool({
  host: DB_HOST,
  port: DB_PORT,
  user: DB_USER,
  password: DB_PASSWORD,
  database: DB_NAME,
  connectionLimit: 5,
  collation: "utf8mb4_unicode_ci",
  acquireTimeout: 15000,  // 15s — si el pool está lleno, no esperar más
  socketTimeout: 20000,   // 20s — cerrar conexiones sin actividad
  queryTimeout: 20000,    // 20s — cancelar consultas lentas
});

let io;
const app = express();
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  } else {
    res.setHeader("Access-Control-Allow-Origin", "*");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,PATCH,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, Cache-Control, Pragma");
  
  // Desactivar caché del navegador para todas las rutas de la API para evitar datos obsoletos (stale state)
  if (req.path.startsWith("/api/")) {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
  }

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }
  next();
});
app.use(compression({ threshold: 512 }));
app.use(express.json({ limit: "100mb" }));
app.use(express.urlencoded({ limit: "100mb", extended: true }));

// Timeout de 25 segundos para todas las rutas API — complementa el timeout de 15s del cliente
app.use((req, res, next) => {
  res.setTimeout(25000, () => {
    res.status(503).json({ error: 'La solicitud tardó demasiado tiempo. Intente de nuevo.' });
  });
  next();
});

// ─── SEGURIDAD: Middlewares unificados de autenticación y autorización ───
function authenticateJWT(req, res, next) {
  const header = req.headers.authorization;
  const token = (header && header.startsWith('Bearer '))
    ? header.split(' ')[1]
    : (req.query?.token || null);

  if (!token) {
    return res.status(401).json({ ok: false, message: 'Token requerido para esta operación' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const verInfo = typeof readAppVersion === 'function' ? readAppVersion() : null;
    if (verInfo && verInfo.version && verInfo.version !== '0.0.0-dev' && verInfo.forceLogout !== false) {
      if (!decoded.appVersion || decoded.appVersion !== verInfo.version) {
        return res.status(401).json({
          ok: false,
          code: 'VERSION_MISMATCH',
          version: verInfo.version,
          message: verInfo.message || 'Se ha desplegado una nueva versión del sistema. Inicie sesión nuevamente.'
        });
      }
    }
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ ok: false, message: 'Token inválido o expirado' });
  }
}

function requireRole(...allowedRoles) {
  const normalized = allowedRoles.map(r => String(r).toLowerCase());
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ ok: false, message: 'No autenticado' });
    }
    const userRole = String(req.user.rol || req.user.role || '').toLowerCase();
    if (!normalized.includes(userRole)) {
      return res.status(403).json({ ok: false, message: 'No tienes permisos para realizar esta acción' });
    }
    next();
  };
}

// ─── SEGURIDAD: Verificación Criptográfica de Tokens Firebase (Google) ───
let googleCertCache = { certs: null, expiresAt: 0 };

async function getGooglePublicCerts() {
  const now = Date.now();
  if (googleCertCache.certs && googleCertCache.expiresAt > now) {
    return googleCertCache.certs;
  }
  return new Promise((resolve, reject) => {
    const https = require("https");
    https.get("https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com", (res) => {
      let data = "";
      res.on("data", chunk => data += chunk);
      res.on("end", () => {
        try {
          const certs = JSON.parse(data);
          googleCertCache = { certs, expiresAt: now + 6 * 60 * 60 * 1000 };
          resolve(certs);
        } catch (e) {
          reject(e);
        }
      });
    }).on("error", reject);
  });
}

async function verifyFirebaseIdToken(idToken) {
  if (!idToken || typeof idToken !== "string") {
    throw new Error("Token de Firebase no proporcionado");
  }
  const decodedHeader = jwt.decode(idToken, { complete: true });
  if (!decodedHeader?.header?.kid) {
    throw new Error("Formato de token de Firebase inválido");
  }
  const certs = await getGooglePublicCerts();
  const cert = certs[decodedHeader.header.kid];
  if (!cert) {
    throw new Error("Certificado de firma de Google no encontrado");
  }
  const projectId = process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || "authcrmjdl";
  const verified = jwt.verify(idToken, cert, {
    algorithms: ["RS256"],
    audience: projectId,
    issuer: `https://securetoken.google.com/${projectId}`
  });
  return verified;
}

// ─── SEGURIDAD: Rate Limiting para Login Local ───
const loginAttempts = new Map();

function checkLoginRateLimit(ip) {
  const now = Date.now();
  const windowMs = 5 * 60 * 1000; // 5 minutos
  const maxAttempts = 10;
  const record = loginAttempts.get(ip);
  if (!record || now - record.firstAttempt > windowMs) {
    loginAttempts.set(ip, { count: 1, firstAttempt: now });
    return true;
  }
  if (record.count >= maxAttempts) {
    return false;
  }
  record.count += 1;
  return true;
}

function resetLoginRateLimit(ip) {
  loginAttempts.delete(ip);
}

function hashPasswordScrypt(password, saltHex) {
  return new Promise((resolve, reject) => {
    const salt = Buffer.from(saltHex, "hex");
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(derivedKey.toString("hex"));
    });
  });
}

async function ensurePasswordHash(rawPassword) {
  const value = String(rawPassword || "").trim();
  if (!value) return null;
  if (value.startsWith("scrypt$")) return value;
  const saltHex = crypto.randomBytes(16).toString("hex");
  const hashHex = await hashPasswordScrypt(value, saltHex);
  return `scrypt$16384$8$1$${saltHex}$${hashHex}`;
}

async function verifyPassword(rawPassword, storedPassword) {
  const raw = String(rawPassword || "");
  const stored = String(storedPassword || "");
  if (!stored) return false;
  if (!stored.startsWith("scrypt$")) {
    return stored === raw;
  }
  const parts = stored.split("$");
  if (parts.length !== 6) return false;
  const saltHex = parts[4];
  const expectedHex = parts[5];
  const gotHex = await hashPasswordScrypt(raw, saltHex);
  try {
    return crypto.timingSafeEqual(Buffer.from(expectedHex, "hex"), Buffer.from(gotHex, "hex"));
  } catch (_) {
    return false;
  }
}

function toIsoDate(value) {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) {
    const clean = String(value).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(clean)) return clean.slice(0, 10);
    return "";
  }
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function toHHmm(value) {
  if (!value) return "";
  const raw = String(value);
  if (raw.length >= 5) return raw.slice(0, 5);
  return raw;
}

function asDate(value) {
  const v = String(value || "").trim();
  if (!v) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function asTime(value) {
  const v = String(value || "").trim();
  if (!v) return null;
  const match = v.match(/^(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (match) {
    const hh = match[1];
    const mm = match[2];
    const ss = match[3] || "00";
    return `${hh}:${mm}:${ss}`;
  }
  return null;
}

function normalizeQuoteFinancials(quote, resolvedRate) {
  if (!quote || typeof quote !== "object") return quote;

  let rawTotal = Number(quote.total || 0);
  let rawSubtotal = Number(quote.subtotal || 0);
  const rawDiscount = Number(quote.discountAmount ?? quote.discountValue ?? 0);

  // Fallback 1: Si rawTotal es 0, buscar en el historial de versiones guardadas
  if (rawTotal <= 0 && Array.isArray(quote.versions) && quote.versions.length > 0) {
    const latestVersion = quote.versions[quote.versions.length - 1];
    if (latestVersion && Number(latestVersion.total || 0) > 0) {
      rawTotal = Number(latestVersion.total || 0);
      if (rawSubtotal <= 0) rawSubtotal = Number(latestVersion.subtotal || rawTotal);
    }
  }

  // Fallback 2: Si rawTotal sigue en 0, calcular la suma exacta desde los ítems/servicios
  if (rawTotal <= 0 && Array.isArray(quote.items) && quote.items.length > 0) {
    rawSubtotal = quote.items.reduce((acc, it) => {
      const qty = Number(it?.qty || it?.quantity || (it?.quantityMode === 'PAX' ? (quote.people || 1) : 1));
      const price = Number(it?.price || it?.unitPrice || 0);
      return acc + (it?.total ? Number(it.total) : (qty * price));
    }, 0);
    rawTotal = Math.max(0, rawSubtotal - rawDiscount);
  }

  if (rawTotal > 0 && (!quote.total || Number(quote.total) <= 0)) {
    quote.total = rawTotal;
  }
  if (rawSubtotal > 0 && (!quote.subtotal || Number(quote.subtotal) <= 0)) {
    quote.subtotal = rawSubtotal;
  }

  const isUsd = String(quote.currency || "").trim().toUpperCase() === "USD";
  const rate = resolvedRate && Number(resolvedRate.rate) > 0 ? Number(resolvedRate.rate) : (Number(quote.exchangeRate) || 7.75);

  if (isUsd) {
    quote.exchangeRate = rate;
    if (resolvedRate?.effectiveDate) quote.exchangeRateDate = resolvedRate.effectiveDate;
    quote.totalGtq = Math.round(Number(quote.total || 0) * rate * 100) / 100;
    quote.subtotalGtq = Math.round(Number(quote.subtotal || 0) * rate * 100) / 100;
    if (rawDiscount > 0 || quote.discountAmount !== undefined || quote.discountValue !== undefined) {
      quote.discountAmountGtq = Math.round(Number(quote.discountAmount || 0) * rate * 100) / 100;
    }
  } else {
    quote.totalGtq = Number(quote.total || 0);
    quote.subtotalGtq = Number(quote.subtotal || 0);
    if (rawDiscount > 0 || quote.discountAmount !== undefined || quote.discountValue !== undefined) {
      quote.discountAmountGtq = Number(quote.discountAmount || 0);
    }
  }
  return quote;
}

function asDateTime(value) {
  const raw = String(value || "").trim();
  if (!raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`;
}

async function ensureAppStateExtraStructure() {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.query(`
      CREATE TABLE IF NOT EXISTS app_state_kv (
        clave VARCHAR(120) NOT NULL,
        valor_json LONGTEXT NULL,
        actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (clave)
      )
    `);
    await conn.query(`
      CREATE TABLE IF NOT EXISTS checklists_evento (
        id_evento VARCHAR(120) NOT NULL PRIMARY KEY,
        checklist_json LONGTEXT NOT NULL,
        actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_checklist_actualizado (actualizado_en)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    await conn.query(`
      CREATE TABLE IF NOT EXISTS checklist_links_publicos (
        id VARCHAR(120) NOT NULL PRIMARY KEY,
        token VARCHAR(120) NOT NULL UNIQUE,
        id_evento VARCHAR(120) NOT NULL,
        datos_json LONGTEXT NOT NULL,
        creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_clp_token (token),
        INDEX idx_clp_evento (id_evento)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
  } finally {
    if (conn) conn.release();
  }
}

async function ensureUsersExtendedStructure() {
  let conn;
  try {
    conn = await pool.getConnection();
    const cols = await conn.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = ? AND table_name = 'usuarios'`,
      [DB_NAME]
    );
    const colSet = new Set(cols.map((r) => String(r.column_name || "").toLowerCase()));
    if (!colSet.has("nombre_usuario")) {
      await conn.query("ALTER TABLE usuarios ADD COLUMN nombre_usuario VARCHAR(120) NULL");
    }
    if (!colSet.has("nombre_completo")) {
      await conn.query("ALTER TABLE usuarios ADD COLUMN nombre_completo VARCHAR(200) NULL");
    }
    if (!colSet.has("correo")) {
      await conn.query("ALTER TABLE usuarios ADD COLUMN correo VARCHAR(200) NULL");
    }
    if (!colSet.has("telefono")) {
      await conn.query("ALTER TABLE usuarios ADD COLUMN telefono VARCHAR(80) NULL");
    }
    if (!colSet.has("contrasena")) {
      await conn.query("ALTER TABLE usuarios ADD COLUMN contrasena VARCHAR(255) NULL");
    }
    if (!colSet.has("firma_data_url")) {
      await conn.query("ALTER TABLE usuarios ADD COLUMN firma_data_url LONGTEXT NULL");
    }
    if (!colSet.has("avatar_data_url")) {
      await conn.query("ALTER TABLE usuarios ADD COLUMN avatar_data_url LONGTEXT NULL");
    }
    if (!colSet.has("activo")) {
      await conn.query("ALTER TABLE usuarios ADD COLUMN activo TINYINT(1) NOT NULL DEFAULT 1");
    }
    if (!colSet.has("influye_meta_ventas")) {
      await conn.query("ALTER TABLE usuarios ADD COLUMN influye_meta_ventas TINYINT(1) NOT NULL DEFAULT 0");
    }
    if (!colSet.has("metas_mensuales_json")) {
      await conn.query("ALTER TABLE usuarios ADD COLUMN metas_mensuales_json LONGTEXT NULL");
    }
    if (!colSet.has("tiers_comision_json")) {
      await conn.query("ALTER TABLE usuarios ADD COLUMN tiers_comision_json LONGTEXT NULL");
    }
    if (!colSet.has("rol")) {
      await conn.query("ALTER TABLE usuarios ADD COLUMN rol VARCHAR(50) NOT NULL DEFAULT 'vendedor'");
    }
    if (!colSet.has("equipo_id")) {
      await conn.query("ALTER TABLE usuarios ADD COLUMN equipo_id INT NULL");
    }
    if (!colSet.has("puede_autorizar_descuento")) {
      await conn.query("ALTER TABLE usuarios ADD COLUMN puede_autorizar_descuento TINYINT(1) NOT NULL DEFAULT 0");
    }
    if (!colSet.has("puede_usar_checklist")) {
      await conn.query("ALTER TABLE usuarios ADD COLUMN puede_usar_checklist TINYINT(1) NOT NULL DEFAULT 0");
    }
  } finally {
    if (conn) conn.release();
  }
}

async function ensureDiscountAuthStructure() {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.query(`
      CREATE TABLE IF NOT EXISTS solicitudes_autorizacion (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        evento_id VARCHAR(120) NOT NULL,
        cotizacion_id VARCHAR(120) NULL,
        solicitante_id VARCHAR(120) NOT NULL,
        autorizador_id VARCHAR(120) NULL,
        tipo_descuento VARCHAR(12) NOT NULL DEFAULT 'AMOUNT',
        valor_descuento DECIMAL(12,2) NOT NULL DEFAULT 0,
        monto_descuento DECIMAL(12,2) NOT NULL DEFAULT 0,
        estado VARCHAR(20) NOT NULL DEFAULT 'pendiente',
        evento_nombre VARCHAR(200) NULL,
        evento_cliente VARCHAR(200) NULL,
        evento_fecha VARCHAR(20) NULL,
        evento_salon VARCHAR(100) NULL,
        evento_total DECIMAL(12,2) NOT NULL DEFAULT 0,
        respuesta_motivo TEXT NULL,
        fecha_solicitud TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        fecha_respuesta TIMESTAMP NULL,
        editado TINYINT(1) NOT NULL DEFAULT 0,
        monto_anterior DECIMAL(12,2) NULL,
        PRIMARY KEY (id),
        KEY idx_solicitudes_evento (evento_id),
        KEY idx_solicitudes_estado (estado),
        KEY idx_solicitudes_autorizador (autorizador_id),
        KEY idx_solicitudes_solicitante (solicitante_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    try {
      await conn.query("ALTER TABLE solicitudes_autorizacion ADD COLUMN editado TINYINT(1) NOT NULL DEFAULT 0 AFTER estado");
    } catch (_) {}
    try {
      await conn.query("ALTER TABLE solicitudes_autorizacion ADD COLUMN monto_anterior DECIMAL(12,2) NULL AFTER monto_descuento");
    } catch (_) {}
  } finally {
    if (conn) conn.release();
  }
}

async function ensureEquiposTrabajoStructure() {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.query(`
      CREATE TABLE IF NOT EXISTS equipos_trabajo (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nombre VARCHAR(100) NOT NULL,
        descripcion TEXT,
        creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  } finally {
    if (conn) conn.release();
  }
}

function str(value) {
  if (value === null || value === undefined) return "";
  return String(value);
}

function sanitizeUtf16String(value) {
  return String(value || "")
    .replace(/\u0000/g, "")
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/g, "")
    .replace(/(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "$1");
}

function sanitizeJsonValue(value) {
  if (typeof value === "string") return sanitizeUtf16String(value);
  if (Array.isArray(value)) return value.map((v) => sanitizeJsonValue(v));
  if (!value || typeof value !== "object") return value;
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    out[sanitizeUtf16String(k)] = sanitizeJsonValue(v);
  }
  return out;
}

function safeJsonStringify(value) {
  try {
    return JSON.stringify(sanitizeJsonValue(value));
  } catch (_) {
    return null;
  }
}

function normalizeQuantityMode(mode) {
  const m = String(mode || "").trim().toUpperCase();
  return m === "PAX" ? "PAX" : "MANUAL";
}

function normalizeDiscountType(type) {
  return String(type || "").trim().toUpperCase() === "PERCENT" ? "PERCENT" : "AMOUNT";
}

function normalizeTipType(type) {
  return String(type || "").trim().toUpperCase() === "AMOUNT" ? "AMOUNT" : "PERCENT";
}

function normalizeMenuDishType(type) {
  const value = String(type || "").trim().toUpperCase();
  if (value === "VEGETARIANO") return "VEGETARIANO";
  if (value === "VEGANO") return "VEGANO";
  return "NORMAL";
}

function parseQuoteCodeNumber(rawCode) {
  const m = String(rawCode || "").trim().toUpperCase().match(/^COT-(\d{1,})$/);
  if (!m) return 0;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function formatQuoteCode(num) {
  const n = Math.max(1, Number(num || 1));
  return `COT-${String(Math.floor(n)).padStart(3, "0")}`;
}

async function ensureDocumentSequenceStructure() {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.query(`
      CREATE TABLE IF NOT EXISTS doc_sequence (
        scope VARCHAR(40) NOT NULL,
        last_value BIGINT UNSIGNED NOT NULL DEFAULT 0,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (scope)
      )
    `);
    await conn.query(
      `INSERT INTO doc_sequence (scope, last_value) VALUES ('COT', 0)
       ON DUPLICATE KEY UPDATE scope = VALUES(scope)`
    );
  } finally {
    if (conn) conn.release();
  }
}

async function ensureDocSequenceAtLeast(conn, scope, minValue) {
  const safeMin = Math.max(0, Number(minValue || 0));
  await conn.query(
    `UPDATE doc_sequence
     SET last_value = GREATEST(last_value, ?)
     WHERE scope = ?`,
    [safeMin, String(scope || "COT").trim() || "COT"]
  );
}

async function reserveNextDocCodeInConn(conn, scope = "COT") {
  const key = String(scope || "COT").trim() || "COT";
  await conn.query(
    `INSERT INTO doc_sequence (scope, last_value) VALUES (?, 0)
     ON DUPLICATE KEY UPDATE scope = VALUES(scope)`,
    [key]
  );
  await conn.query(
    `UPDATE doc_sequence
     SET last_value = last_value + 1
     WHERE scope = ?`,
    [key]
  );
  const rows = await conn.query(
    `SELECT last_value FROM doc_sequence WHERE scope = ? LIMIT 1`,
    [key]
  );
  const value = Number(rows?.[0]?.last_value || 1);
  return formatQuoteCode(value);
}

async function reserveNextDocCode(scope = "COT") {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const code = await reserveNextDocCodeInConn(conn, scope);
    await conn.commit();
    return code;
  } catch (error) {
    if (conn) {
      try {
        await conn.rollback();
      } catch (err) {}
    }
    throw error;
  } finally {
    if (conn) conn.release();
  }
}

function buildQuoteItemPrimaryKey(eventId, item, idx) {
  const e = str(eventId).trim() || "ev";
  const raw = str(item?.rowId).trim() || `row_${idx + 1}`;
  const composed = `${e.slice(0, 100)}__${raw.slice(0, 50)}__${idx + 1}`;
  return composed.slice(0, 200);
}

function calculateQuoteTotals(quote) {
  const q = quote && typeof quote === "object" ? quote : {};
  const items = Array.isArray(q.items) ? q.items : [];
  const subtotal = items.reduce((acc, x) => acc + Number(x?.qty || 0) * Number(x?.price || 0), 0);
  const discountType = normalizeDiscountType(q.discountType);
  const discountValueRaw = Math.max(0, Number(q.discountValue || 0));
  const discountValue = Number.isFinite(discountValueRaw) ? discountValueRaw : 0;
  const discountAmount = discountType === "PERCENT"
    ? Math.max(0, Math.min(subtotal, subtotal * Math.min(100, discountValue) / 100))
    : Math.max(0, Math.min(subtotal, discountValue));
  const netSubtotal = Math.max(0, subtotal - discountAmount);

  const tipType = normalizeTipType(q.tipType);
  const tipValueRaw = Math.max(0, Number(q.tipValue || 0));
  const tipValue = Number.isFinite(tipValueRaw) ? tipValueRaw : 0;
  const tipAmount = tipType === "PERCENT"
    ? Math.round(netSubtotal * Math.max(0, tipValue) / 100 * 100) / 100
    : Math.round(tipValue * 100) / 100;

  const total = Math.max(0, netSubtotal + tipAmount);
  return { subtotal, discountType, discountValue, discountAmount, netSubtotal, tipType, tipValue, tipAmount, total };
}

async function ensureServiceCatalogStructure() {
  let conn;
  try {
    conn = await pool.getConnection();
    // Ensure categorias_servicio table
    await conn.query(`
      CREATE TABLE IF NOT EXISTS categorias_servicio (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        nombre VARCHAR(200) NOT NULL,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        activo TINYINT(1) NOT NULL DEFAULT 1,
        PRIMARY KEY (id),
        UNIQUE KEY uq_categorias_servicio_nombre (nombre)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    // Ensure subcategorias_servicio table
    await conn.query(`
      CREATE TABLE IF NOT EXISTS subcategorias_servicio (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        id_categoria BIGINT UNSIGNED NOT NULL,
        nombre VARCHAR(500) NOT NULL,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        activo TINYINT(1) NOT NULL DEFAULT 1,
        PRIMARY KEY (id),
        UNIQUE KEY uq_subcategorias_servicio (id_categoria, nombre),
        KEY idx_subcategorias_servicio_categoria (id_categoria),
        CONSTRAINT fk_subcategorias_categoria FOREIGN KEY (id_categoria) REFERENCES categorias_servicio (id) ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    // Ensure subcategorias_servicio.nombre column is expanded to VARCHAR(500) if table already exists
    try {
      await conn.query("ALTER TABLE subcategorias_servicio MODIFY COLUMN nombre VARCHAR(500) NOT NULL");
    } catch (_) {}
    // Ensure servicios table
    await conn.query(`
      CREATE TABLE IF NOT EXISTS servicios (
        id VARCHAR(30) NOT NULL,
        nombre VARCHAR(300) NOT NULL,
        precio DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        descripcion TEXT NULL,
        id_categoria BIGINT UNSIGNED NULL,
        id_subcategoria BIGINT UNSIGNED NULL,
        modo_cantidad VARCHAR(12) NOT NULL DEFAULT 'MANUAL',
        activo TINYINT(1) NOT NULL DEFAULT 1,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_servicios_categoria (id_categoria),
        KEY idx_servicios_subcategoria (id_subcategoria),
        CONSTRAINT fk_servicios_categoria FOREIGN KEY (id_categoria) REFERENCES categorias_servicio (id) ON DELETE SET NULL ON UPDATE CASCADE,
        CONSTRAINT fk_servicios_subcategoria FOREIGN KEY (id_subcategoria) REFERENCES subcategorias_servicio (id) ON DELETE SET NULL ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    // Ensure activo column exists on servicios (legacy tables might not have it)
    try {
      const cols = await conn.query(
        "SELECT column_name FROM information_schema.columns WHERE table_schema = ? AND table_name = 'servicios' AND column_name = 'activo'",
        [DB_NAME]
      );
      if (cols.length === 0) {
        await conn.query("ALTER TABLE servicios ADD COLUMN activo TINYINT(1) NOT NULL DEFAULT 1");
      }
    } catch (_) {}
    // Ensure id column is VARCHAR(255)
    try {
      await conn.query("ALTER TABLE servicios MODIFY COLUMN id VARCHAR(255) NOT NULL");
    } catch (_) {}
  } finally {
    if (conn) conn.release();
  }
}

async function ensureExchangeRateHistoryStructure() {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.query(`
      CREATE TABLE IF NOT EXISTS tipo_cambio_historial (
        id VARCHAR(64) NOT NULL,
        fecha_vigencia DATE NOT NULL,
        tasa DECIMAL(10, 4) NOT NULL,
        notas VARCHAR(255) NULL,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_tch_fecha_vigencia (fecha_vigencia)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    const existingRows = await conn.query("SELECT COUNT(*) AS total FROM tipo_cambio_historial");
    const total = Number(existingRows?.[0]?.total || 0);
    if (total === 0) {
      let initialRate = 7.75;
      try {
        const kv = await conn.query("SELECT valor_json FROM app_state_kv WHERE clave = 'exchangeRate' LIMIT 1");
        if (kv.length > 0 && kv[0].valor_json) {
          const parsed = Number(JSON.parse(kv[0].valor_json));
          if (Number.isFinite(parsed) && parsed > 0) initialRate = parsed;
        }
      } catch (_) {}
      const initialId = 'tch_' + Date.now();
      await conn.query(
        "INSERT INTO tipo_cambio_historial (id, fecha_vigencia, tasa, notas) VALUES (?, '2024-01-01', ?, 'Tasa base inicial del sistema')",
        [initialId, initialRate]
      );
      console.log(`[ExchangeRate] Tabla tipo_cambio_historial inicializada con tasa Q ${initialRate} (vigente desde 2024-01-01)`);
    }
  } catch (err) {
    console.error('[ExchangeRate] Error en ensureExchangeRateHistoryStructure:', err);
  } finally {
    if (conn) conn.release();
  }
}

async function ensurePlantillasStructure() {
  let conn;
  try {
    conn = await pool.getConnection();
    // 1. Tabla plantillas_cotizacion
    await conn.query(`
      CREATE TABLE IF NOT EXISTS plantillas_cotizacion (
        id VARCHAR(255) NOT NULL,
        nombre VARCHAR(255) NOT NULL,
        activo TINYINT(1) NOT NULL DEFAULT 1,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 2. Tabla plantillas_cotizacion_items
    await conn.query(`
      CREATE TABLE IF NOT EXISTS plantillas_cotizacion_items (
        id VARCHAR(255) NOT NULL,
        id_plantilla VARCHAR(255) NOT NULL,
        id_servicio VARCHAR(255) NULL,
        nombre_servicio VARCHAR(300) NULL,
        cantidad DECIMAL(12,2) NOT NULL DEFAULT 1.00,
        precio_unitario DECIMAL(12,2) NULL,
        modo_cantidad VARCHAR(20) NOT NULL DEFAULT 'MANUAL',
        orden INT NOT NULL DEFAULT 0,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_pci_plantilla (id_plantilla),
        KEY idx_pci_servicio (id_servicio),
        CONSTRAINT fk_pci_plantilla FOREIGN KEY (id_plantilla) REFERENCES plantillas_cotizacion (id) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT fk_pci_servicio FOREIGN KEY (id_servicio) REFERENCES servicios (id) ON DELETE SET NULL ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 3. Migracion automatica desde app_state_kv si plantillas_cotizacion esta vacia
    const existingRows = await conn.query("SELECT COUNT(*) AS total FROM plantillas_cotizacion");
    const totalCount = Number(existingRows?.[0]?.total || 0);
    if (totalCount === 0) {
      const kvRows = await conn.query(
        "SELECT clave, valor_json FROM app_state_kv WHERE clave IN ('quoteServiceTemplates', 'quickTemplates') ORDER BY CASE WHEN clave = 'quoteServiceTemplates' THEN 1 ELSE 2 END"
      );
      let legacyTemplates = [];
      for (const r of kvRows) {
        if (r.valor_json) {
          try {
            const parsed = JSON.parse(r.valor_json);
            if (Array.isArray(parsed) && parsed.length > 0) {
              legacyTemplates = parsed;
              break;
            }
          } catch (_) {}
        }
      }

      if (legacyTemplates.length > 0) {
        console.log(`[MIGRACIÓN] Migrando ${legacyTemplates.length} plantillas hacia tablas relacionales...`);
        for (const tpl of legacyTemplates) {
          const tplId = str(tpl.id).trim() || ('tpl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6));
          const tplName = str(tpl.name || 'Plantilla').trim();
          await conn.query(
            "INSERT INTO plantillas_cotizacion (id, nombre, activo) VALUES (?, ?, 1) ON DUPLICATE KEY UPDATE nombre = VALUES(nombre)",
            [tplId, tplName]
          );

          const items = Array.isArray(tpl.items) ? tpl.items : [];
          for (let idx = 0; idx < items.length; idx++) {
            const it = items[idx];
            const rawServiceId = str(it.serviceId || it.id || '').trim();
            const rawName = str(it.name || '').trim();
            let resolvedServiceId = null;

            if (rawServiceId) {
              const svcById = await conn.query("SELECT id FROM servicios WHERE id = ? LIMIT 1", [rawServiceId]);
              if (svcById.length > 0) {
                resolvedServiceId = str(svcById[0].id);
              }
            }
            if (!resolvedServiceId && rawName) {
              const svcByName = await conn.query("SELECT id FROM servicios WHERE LOWER(TRIM(nombre)) = LOWER(TRIM(?)) LIMIT 1", [rawName]);
              if (svcByName.length > 0) {
                resolvedServiceId = str(svcByName[0].id);
              }
            }

            const itemId = it.id && it.id !== rawServiceId ? str(it.id).trim() : `${tplId}_item_${idx + 1}_${Math.random().toString(36).slice(2, 6)}`;
            await conn.query(
              `INSERT INTO plantillas_cotizacion_items
                 (id, id_plantilla, id_servicio, nombre_servicio, cantidad, precio_unitario, modo_cantidad, orden)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)
               ON DUPLICATE KEY UPDATE
                 id_servicio = VALUES(id_servicio),
                 nombre_servicio = VALUES(nombre_servicio),
                 cantidad = VALUES(cantidad),
                 precio_unitario = VALUES(precio_unitario),
                 modo_cantidad = VALUES(modo_cantidad),
                 orden = VALUES(orden)`,
              [
                itemId,
                tplId,
                resolvedServiceId,
                rawName || null,
                Number(it.qty) || 1,
                it.price !== undefined && it.price !== null ? Number(it.price) : null,
                String(it.quantityMode || 'MANUAL').trim(),
                idx + 1
              ]
            );
          }
        }
        console.log(`[MIGRACIÓN] Plantillas migradas exitosamente a plantillas_cotizacion y plantillas_cotizacion_items.`);
      }
    }
  } finally {
    if (conn) conn.release();
  }
}

async function readPlantillasFromTables(conn) {
  const query = `
    SELECT
      p.id AS plantilla_id,
      p.nombre AS plantilla_nombre,
      p.activo AS plantilla_activo,
      i.id AS item_id,
      i.id_plantilla,
      i.id_servicio,
      i.nombre_servicio,
      i.cantidad,
      i.precio_unitario,
      i.modo_cantidad AS item_modo_cantidad,
      i.orden,
      s.nombre AS servicio_nombre,
      s.precio AS servicio_precio,
      s.modo_cantidad AS servicio_modo_cantidad,
      s.activo AS servicio_activo,
      c.nombre AS cat_nombre,
      sc.nombre AS sub_nombre
    FROM plantillas_cotizacion p
    LEFT JOIN plantillas_cotizacion_items i ON i.id_plantilla = p.id
    LEFT JOIN servicios s ON s.id = i.id_servicio
    LEFT JOIN categorias_servicio c ON c.id = s.id_categoria
    LEFT JOIN subcategorias_servicio sc ON sc.id = s.id_subcategoria
    ORDER BY p.creado_en, p.id, i.orden, i.id
  `;
  const rows = await conn.query(query);
  const map = new Map();
  for (const r of rows) {
    const pid = String(r.plantilla_id);
    if (!map.has(pid)) {
      map.set(pid, {
        id: pid,
        name: str(r.plantilla_nombre).trim(),
        active: Number(r.plantilla_activo) !== 0,
        items: []
      });
    }
    if (r.item_id) {
      const serviceId = str(r.id_servicio || '').trim();
      // Nombre y precio dinamico: si el servicio existe en la tabla servicios, tomar siempre sus valores actuales
      const displayName = str(r.servicio_nombre || r.nombre_servicio || 'Servicio').trim();
      const displayPrice = (r.servicio_precio !== null && r.servicio_precio !== undefined)
        ? Number(r.servicio_precio)
        : Number(r.precio_unitario || 0);
      const displayMode = String(r.servicio_modo_cantidad || r.item_modo_cantidad || 'MANUAL').trim();
      const displayCategory = str(r.cat_nombre || 'General').trim();
      const displaySubcategory = str(r.sub_nombre || '').trim();
      const serviceActive = r.servicio_activo !== null ? Number(r.servicio_activo) !== 0 : true;

      map.get(pid).items.push({
        id: str(r.item_id),
        serviceId: serviceId,
        name: displayName,
        qty: Number(r.cantidad || 1),
        price: displayPrice,
        quantityMode: displayMode,
        category: displayCategory,
        subcategory: displaySubcategory,
        serviceActive: serviceActive,
        orden: Number(r.orden || 0)
      });
    }
  }
  return Array.from(map.values());
}

async function createOrUpdatePlantillaInTable(tpl) {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const tplId = str(tpl.id).trim() || ('tpl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6));
    const tplName = str(tpl.name || 'Nueva plantilla').trim();
    const activo = tpl.active !== false ? 1 : 0;

    await conn.query(
      `INSERT INTO plantillas_cotizacion (id, nombre, activo)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE
         nombre = VALUES(nombre),
         activo = VALUES(activo)`,
      [tplId, tplName, activo]
    );

    // Reemplazar items de esta plantilla
    await conn.query("DELETE FROM plantillas_cotizacion_items WHERE id_plantilla = ?", [tplId]);

    const items = Array.isArray(tpl.items) ? tpl.items : [];
    for (let idx = 0; idx < items.length; idx++) {
      const it = items[idx];
      const rawServiceId = str(it.serviceId || it.id || '').trim();
      const rawName = str(it.name || '').trim();
      let resolvedServiceId = null;

      if (rawServiceId) {
        const svcById = await conn.query("SELECT id, nombre, precio, modo_cantidad FROM servicios WHERE id = ? LIMIT 1", [rawServiceId]);
        if (svcById.length > 0) {
          resolvedServiceId = str(svcById[0].id);
        }
      }
      if (!resolvedServiceId && rawName) {
        const svcByName = await conn.query("SELECT id, nombre, precio, modo_cantidad FROM servicios WHERE LOWER(TRIM(nombre)) = LOWER(TRIM(?)) LIMIT 1", [rawName]);
        if (svcByName.length > 0) {
          resolvedServiceId = str(svcByName[0].id);
        }
      }

      const itemId = str(it.id).trim() || `${tplId}_item_${idx + 1}_${Math.random().toString(36).slice(2, 6)}`;
      await conn.query(
        `INSERT INTO plantillas_cotizacion_items
           (id, id_plantilla, id_servicio, nombre_servicio, cantidad, precio_unitario, modo_cantidad, orden)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          itemId,
          tplId,
          resolvedServiceId,
          rawName || null,
          Number(it.qty) || 1,
          it.price !== undefined && it.price !== null ? Number(it.price) : null,
          String(it.quantityMode || 'MANUAL').trim(),
          idx + 1
        ]
      );
    }

    await conn.commit();

    const allTemplates = await readPlantillasFromTables(conn);
    await conn.query(
      `INSERT INTO app_state_kv (clave, valor_json) VALUES ('quickTemplates', ?), ('quoteServiceTemplates', ?)
       ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
      [JSON.stringify(allTemplates), JSON.stringify(allTemplates)]
    ).catch(() => null);

    emitServerChange('plantilla', 'updated', { id: tplId });
    const saved = allTemplates.find(t => t.id === tplId);
    return saved || { id: tplId, name: tplName, items };
  } catch (err) {
    if (conn) await conn.rollback();
    throw err;
  } finally {
    if (conn) conn.release();
  }
}

async function deletePlantillaFromTable(id) {
  let conn;
  try {
    conn = await pool.getConnection();
    const pid = str(id).trim();
    await conn.query("DELETE FROM plantillas_cotizacion WHERE id = ?", [pid]);
    const allTemplates = await readPlantillasFromTables(conn);
    await conn.query(
      `INSERT INTO app_state_kv (clave, valor_json) VALUES ('quickTemplates', ?), ('quoteServiceTemplates', ?)
       ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
      [JSON.stringify(allTemplates), JSON.stringify(allTemplates)]
    ).catch(() => null);

    emitServerChange('plantilla', 'deleted', { id: pid });
    return { ok: true, id: pid };
  } finally {
    if (conn) conn.release();
  }
}

async function ensureQuoteVersionStructure() {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.query(`
      CREATE TABLE IF NOT EXISTS cotizacion_versiones_evento (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        id_evento VARCHAR(30) NOT NULL,
        version_num INT NOT NULL,
        subtotal DECIMAL(12,2) NOT NULL DEFAULT 0,
        descuento_tipo VARCHAR(12) NOT NULL DEFAULT 'AMOUNT',
        descuento_valor DECIMAL(12,2) NOT NULL DEFAULT 0,
        descuento_monto DECIMAL(12,2) NOT NULL DEFAULT 0,
        total_neto DECIMAL(12,2) NOT NULL DEFAULT 0,
        cotizado_en_iso VARCHAR(40) NULL,
        json_crudo LONGTEXT NULL,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY uq_cotizacion_version_evento (id_evento, version_num),
        KEY idx_cotizacion_version_evento (id_evento)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    await conn.query(`
      CREATE TABLE IF NOT EXISTS items_cotizacion_version_evento (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        id_evento VARCHAR(30) NOT NULL,
        version_num INT NOT NULL,
        fila_num INT NOT NULL,
        id_servicio VARCHAR(30) NULL,
        fecha_servicio DATE NULL,
        cantidad DECIMAL(12,2) NOT NULL DEFAULT 0,
        precio DECIMAL(12,2) NOT NULL DEFAULT 0,
        nombre TEXT NOT NULL,
        descripcion TEXT NULL,
        PRIMARY KEY (id),
        KEY idx_items_cotizacion_version_evento (id_evento, version_num)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    const versionTableMeta = await conn.query(
      `SELECT table_name, table_collation
       FROM information_schema.tables
       WHERE table_schema = ? AND table_name IN ('cotizacion_versiones_evento','items_cotizacion_version_evento')`,
      [DB_NAME]
    );
    for (const row of versionTableMeta) {
      const tableName = String(row.table_name || "");
      const collation = String(row.table_collation || "").toLowerCase();
      if (tableName && !collation.startsWith("utf8mb4_")) {
        await conn.query(`ALTER TABLE ${tableName} CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
      }
    }

    const itemCols = await conn.query(
      `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = ? AND table_name IN ('items_cotizacion_evento','items_cotizacion_version_evento')`,
      [DB_NAME]
    );
    const itemMap = new Map();
    for (const row of itemCols) {
      const t = String(row.table_name || "").toLowerCase();
      const c = String(row.column_name || "").toLowerCase();
      if (!itemMap.has(t)) itemMap.set(t, new Set());
      itemMap.get(t).add(c);
    }
    const itemTables = ["items_cotizacion_evento", "items_cotizacion_version_evento"];
    for (const table of itemTables) {
      const set = itemMap.get(table) || new Set();
      if (!set.has("precio_unitario")) {
        await conn.query(`ALTER TABLE ${table} ADD COLUMN precio_unitario DECIMAL(12,2) NOT NULL DEFAULT 0`);
      }
      if (!set.has("modo_cantidad")) {
        await conn.query(`ALTER TABLE ${table} ADD COLUMN modo_cantidad VARCHAR(12) NOT NULL DEFAULT 'MANUAL'`);
      }
      if (!set.has("total_linea")) {
        await conn.query(`ALTER TABLE ${table} ADD COLUMN total_linea DECIMAL(12,2) NOT NULL DEFAULT 0`);
      }
    }

    const cotizacionCols = await conn.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = ? AND table_name = 'cotizaciones_evento'`,
      [DB_NAME]
    );
    const cotizacionColSet = new Set(cotizacionCols.map((r) => String(r.column_name || "").toLowerCase()));
    if (!cotizacionColSet.has("version_actual")) {
      await conn.query("ALTER TABLE cotizaciones_evento ADD COLUMN version_actual INT NOT NULL DEFAULT 1");
    }
    if (!cotizacionColSet.has("subtotal")) {
      await conn.query("ALTER TABLE cotizaciones_evento ADD COLUMN subtotal DECIMAL(12,2) NOT NULL DEFAULT 0");
    }
    if (!cotizacionColSet.has("descuento_tipo")) {
      await conn.query("ALTER TABLE cotizaciones_evento ADD COLUMN descuento_tipo VARCHAR(12) NOT NULL DEFAULT 'AMOUNT'");
    }
    if (!cotizacionColSet.has("descuento_valor")) {
      await conn.query("ALTER TABLE cotizaciones_evento ADD COLUMN descuento_valor DECIMAL(12,2) NOT NULL DEFAULT 0");
    }
    if (!cotizacionColSet.has("descuento_monto")) {
      await conn.query("ALTER TABLE cotizaciones_evento ADD COLUMN descuento_monto DECIMAL(12,2) NOT NULL DEFAULT 0");
    }
    if (!cotizacionColSet.has("total_neto")) {
      await conn.query("ALTER TABLE cotizaciones_evento ADD COLUMN total_neto DECIMAL(12,2) NOT NULL DEFAULT 0");
    }
    if (!cotizacionColSet.has("propina_tipo")) {
      await conn.query("ALTER TABLE cotizaciones_evento ADD COLUMN propina_tipo VARCHAR(12) NOT NULL DEFAULT 'PERCENT'");
    }
    if (!cotizacionColSet.has("propina_valor")) {
      await conn.query("ALTER TABLE cotizaciones_evento ADD COLUMN propina_valor DECIMAL(12,2) NOT NULL DEFAULT 0");
    }
    if (!cotizacionColSet.has("propina_monto")) {
      await conn.query("ALTER TABLE cotizaciones_evento ADD COLUMN propina_monto DECIMAL(12,2) NOT NULL DEFAULT 0");
    }

    const versionCols = await conn.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = ? AND table_name = 'cotizacion_versiones_evento'`,
      [DB_NAME]
    );
    const versionColSet = new Set(versionCols.map((r) => String(r.column_name || "").toLowerCase()));
    if (!versionColSet.has("subtotal")) {
      await conn.query("ALTER TABLE cotizacion_versiones_evento ADD COLUMN subtotal DECIMAL(12,2) NOT NULL DEFAULT 0");
    }
    if (!versionColSet.has("descuento_tipo")) {
      await conn.query("ALTER TABLE cotizacion_versiones_evento ADD COLUMN descuento_tipo VARCHAR(12) NOT NULL DEFAULT 'AMOUNT'");
    }
    if (!versionColSet.has("descuento_valor")) {
      await conn.query("ALTER TABLE cotizacion_versiones_evento ADD COLUMN descuento_valor DECIMAL(12,2) NOT NULL DEFAULT 0");
    }
    if (!versionColSet.has("descuento_monto")) {
      await conn.query("ALTER TABLE cotizacion_versiones_evento ADD COLUMN descuento_monto DECIMAL(12,2) NOT NULL DEFAULT 0");
    }
    if (!versionColSet.has("total_neto")) {
      await conn.query("ALTER TABLE cotizacion_versiones_evento ADD COLUMN total_neto DECIMAL(12,2) NOT NULL DEFAULT 0");
    }
    if (!versionColSet.has("propina_tipo")) {
      await conn.query("ALTER TABLE cotizacion_versiones_evento ADD COLUMN propina_tipo VARCHAR(12) NOT NULL DEFAULT 'PERCENT'");
    }
    if (!versionColSet.has("propina_valor")) {
      await conn.query("ALTER TABLE cotizacion_versiones_evento ADD COLUMN propina_valor DECIMAL(12,2) NOT NULL DEFAULT 0");
    }
    if (!versionColSet.has("propina_monto")) {
      await conn.query("ALTER TABLE cotizacion_versiones_evento ADD COLUMN propina_monto DECIMAL(12,2) NOT NULL DEFAULT 0");
    }
  } finally {
    if (conn) conn.release();
  }
}

async function ensureQuotePropinasStructure() {
  let conn;
  try {
    conn = await pool.getConnection();
    const cotizacionCols = await conn.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = ? AND table_name = 'cotizaciones_evento'`,
      [DB_NAME]
    );
    const cotizacionColSet = new Set((cotizacionCols || []).map((r) => String(r.column_name || "").toLowerCase()));
    if (!cotizacionColSet.has("propina_tipo")) {
      await conn.query("ALTER TABLE cotizaciones_evento ADD COLUMN propina_tipo VARCHAR(12) NOT NULL DEFAULT 'PERCENT'");
    }
    if (!cotizacionColSet.has("propina_valor")) {
      await conn.query("ALTER TABLE cotizaciones_evento ADD COLUMN propina_valor DECIMAL(12,2) NOT NULL DEFAULT 0");
    }
    if (!cotizacionColSet.has("propina_monto")) {
      await conn.query("ALTER TABLE cotizaciones_evento ADD COLUMN propina_monto DECIMAL(12,2) NOT NULL DEFAULT 0");
    }

    const versionCols = await conn.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = ? AND table_name = 'cotizacion_versiones_evento'`,
      [DB_NAME]
    );
    const versionColSet = new Set((versionCols || []).map((r) => String(r.column_name || "").toLowerCase()));
    if (!versionColSet.has("propina_tipo")) {
      await conn.query("ALTER TABLE cotizacion_versiones_evento ADD COLUMN propina_tipo VARCHAR(12) NOT NULL DEFAULT 'PERCENT'");
    }
    if (!versionColSet.has("propina_valor")) {
      await conn.query("ALTER TABLE cotizacion_versiones_evento ADD COLUMN propina_valor DECIMAL(12,2) NOT NULL DEFAULT 0");
    }
    if (!versionColSet.has("propina_monto")) {
      await conn.query("ALTER TABLE cotizacion_versiones_evento ADD COLUMN propina_monto DECIMAL(12,2) NOT NULL DEFAULT 0");
    }
  } finally {
    if (conn) conn.release();
  }
}

async function ensureEventDateRangeStructure() {
  let conn;
  try {
    conn = await pool.getConnection();
    const cols = await conn.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = ? AND table_name = 'eventos'`,
      [DB_NAME]
    );
    const colSet = new Set(cols.map((r) => String(r.column_name || "").toLowerCase()));
    if (!colSet.has("fecha_inicio_reserva")) {
      await conn.query("ALTER TABLE eventos ADD COLUMN fecha_inicio_reserva DATE NULL AFTER fecha_evento");
    }
    if (!colSet.has("fecha_fin_reserva")) {
      await conn.query("ALTER TABLE eventos ADD COLUMN fecha_fin_reserva DATE NULL AFTER fecha_inicio_reserva");
    }
  } finally {
    if (conn) conn.release();
  }
}

async function ensurePaxCompartidoStructure() {
  let conn;
  try {
    conn = await pool.getConnection();
    const cols = await conn.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = ? AND table_name = 'eventos'`,
      [DB_NAME]
    );
    const colSet = new Set(cols.map((r) => String(r.column_name || "").toLowerCase()));
    if (!colSet.has("pax_compartido")) {
      await conn.query("ALTER TABLE eventos ADD COLUMN pax_compartido TINYINT(1) NOT NULL DEFAULT 1 AFTER pax");
    }
  } finally {
    if (conn) conn.release();
  }
}

async function ensureSlotPaxStructure() {
  let conn;
  try {
    conn = await pool.getConnection();
    const cols = await conn.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = ? AND table_name = 'eventos'`,
      [DB_NAME]
    );
    const colSet = new Set(cols.map((r) => String(r.column_name || "").toLowerCase()));
    if (!colSet.has("slot_pax")) {
      await conn.query("ALTER TABLE eventos ADD COLUMN slot_pax INT NULL AFTER pax_compartido");
    }
  } finally {
    if (conn) conn.release();
  }
}

// Salon principal designado por el usuario cuando el evento tiene varios salones.
// Se persiste por slot-expanded (todos los slots de un mismo id_grupo comparten el mismo salon_principal)
// porque la tabla eventos tiene una fila por slot expandido.
async function ensureMainSalonStructure() {
  let conn;
  try {
    conn = await pool.getConnection();
    const cols = await conn.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = ? AND table_name = 'eventos'`,
      [DB_NAME]
    );
    const colSet = new Set(cols.map((r) => String(r.column_name || "").toLowerCase()));
    if (!colSet.has("salon_principal")) {
      await conn.query("ALTER TABLE eventos ADD COLUMN salon_principal VARCHAR(200) NULL AFTER nombre_salon");
    }

    // Alinear informes_eventos con el slot correspondiente al salon_principal
    try {
      const principalSlots = await conn.query(`
        SELECT id, id_grupo, nombre_salon, salon_principal
        FROM eventos
        WHERE salon_principal IS NOT NULL 
          AND TRIM(salon_principal) != ''
          AND TRIM(nombre_salon) = TRIM(salon_principal)
      `);
      for (const p of principalSlots) {
        const baseId = String(p.id_grupo || p.id).replace(/_(s|slot)\d+_\d{6,}$/, '');
        await conn.query(
          `UPDATE informes_eventos
           SET id_ocupacion = ?
           WHERE (id_ocupacion = ? OR id_ocupacion LIKE CONCAT(?, '_%'))
             AND id_ocupacion != ?
             AND id_ocupacion NOT IN (SELECT id FROM eventos)`,
          [p.id, baseId, baseId, p.id]
        );
      }
    } catch (alignErr) {
      console.warn('[Migration ensureMainSalonStructure align informes]', alignErr.message);
    }
  } finally {
    if (conn) conn.release();
  }
}

// Migración para reparar informes con días/fechas/salones desfasados por cambio de slots (ej. People in Need #1146)
async function ensureRepairDesyncedInformes() {
  let conn;
  try {
    conn = await pool.getConnection();
    // 1. Reparar específicamente el informe 1146 (People in Need)
    // El informe 1146 pertenece a la serie evt_10dcf44a, y su comida ("Caldo de res")
    // es para el día 2026-09-24 en el salón "Mesa Reservada" (19:00:00 - 21:00:00).
    const inf1146 = await conn.query("SELECT id, id_ocupacion FROM informes_eventos WHERE id = 1146 OR id_ocupacion LIKE '%10dcf44a%'");
    for (const inf of inf1146) {
      // Re-vincular a slot del 24 de septiembre: 'evt_10dcf44a'
      await conn.query("UPDATE informes_eventos SET id_ocupacion = 'evt_10dcf44a' WHERE id = ?", [inf.id]);

      // Restaurar día 1 a 2026-09-24, salón Mesa Reservada, horario 19:00:00 - 21:00:00
      const dias = await conn.query("SELECT id, fecha_evento, descripcion_montaje FROM informe_dias_detalle WHERE informe_id = ? ORDER BY id ASC LIMIT 1", [inf.id]);
      if (dias.length > 0) {
        const d1 = dias[0];
        let parsed = {};
        try {
          parsed = typeof d1.descripcion_montaje === 'string' ? JSON.parse(d1.descripcion_montaje) : (d1.descripcion_montaje || {});
        } catch { parsed = {}; }
        parsed._v = 2;
        parsed.salon = 'Mesa Reservada';
        parsed.horario = '19:00:00 - 21:00:00';
        if (Array.isArray(parsed.montajes) && parsed.montajes.length > 0) {
          parsed.montajes[0].salon = 'Mesa Reservada';
          parsed.montajes[0].horario = '19:00:00 - 21:00:00';
        } else {
          parsed.montajes = [{ salon: 'Mesa Reservada', horario: '19:00:00 - 21:00:00', tipo: 'Personalizado' }];
        }
        await conn.query(
          "UPDATE informe_dias_detalle SET fecha_evento = '2026-09-24', descripcion_montaje = ? WHERE id = ?",
          [JSON.stringify(parsed), d1.id]
        );
        console.log(`[MIGRACIÓN] Informe #${inf.id} reparado: Día 1 en 2026-09-24 (Mesa Reservada 19:00 - 21:00).`);
      }
    }
  } catch (err) {
    console.warn('[ensureRepairDesyncedInformes]', err.message);
  } finally {
    if (conn) conn.release();
  }
}

// Migración para blindaje de informes ante modificación de reservas (tabla de slots, estados, soft-delete e índices)
async function ensureInformeConflictGuardStructure() {
  let conn;
  try {
    conn = await pool.getConnection();

    // 1. Tabla de slots por salón y fecha (reserva_salones_fechas)
    await conn.query(`
      CREATE TABLE IF NOT EXISTS reserva_salones_fechas (
        id VARCHAR(64) PRIMARY KEY,
        reserva_id VARCHAR(64) NOT NULL,
        salon VARCHAR(100) NOT NULL,
        fecha_inicio DATE NOT NULL,
        fecha_fin DATE NOT NULL,
        hora_inicio TIME NOT NULL,
        hora_fin TIME NOT NULL,
        is_principal TINYINT(1) DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        deleted_at DATETIME NULL,
        INDEX idx_reserva_id (reserva_id),
        INDEX idx_fechas_salon (fecha_inicio, fecha_fin, salon),
        INDEX idx_deleted_at (deleted_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 2. Columnas evolutivas de blindaje en informes_eventos
    const infCols = await conn.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = ? AND table_name = 'informes_eventos'`,
      [DB_NAME]
    );
    const infColSet = new Set(infCols.map(r => String(r.column_name || '').toLowerCase()));

    if (!infColSet.has('id_reserva_origen')) {
      await conn.query(`ALTER TABLE informes_eventos ADD COLUMN id_reserva_origen VARCHAR(64) NULL AFTER id_ocupacion`);
    }
    if (!infColSet.has('estado')) {
      await conn.query(`ALTER TABLE informes_eventos ADD COLUMN estado VARCHAR(32) DEFAULT 'activo' AFTER version`);
    }
    if (!infColSet.has('deleted_at')) {
      await conn.query(`ALTER TABLE informes_eventos ADD COLUMN deleted_at DATETIME NULL AFTER estado`);
    }
    if (!infColSet.has('deleted_by')) {
      await conn.query(`ALTER TABLE informes_eventos ADD COLUMN deleted_by INT NULL AFTER deleted_at`);
    }

    // 3. Columna en informe_dias_detalle
    const diasCols = await conn.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = ? AND table_name = 'informe_dias_detalle'`,
      [DB_NAME]
    );
    const diasColSet = new Set(diasCols.map(r => String(r.column_name || '').toLowerCase()));
    if (!diasColSet.has('slot_detalle_id')) {
      await conn.query(`ALTER TABLE informe_dias_detalle ADD COLUMN slot_detalle_id VARCHAR(64) NULL AFTER informe_id`);
    }

    // 4. Columna en informe_historial
    const histCols = await conn.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = ? AND table_name = 'informe_historial'`,
      [DB_NAME]
    );
    const histColSet = new Set(histCols.map(r => String(r.column_name || '').toLowerCase()));
    if (!histColSet.has('rol_usuario')) {
      await conn.query(`ALTER TABLE informe_historial ADD COLUMN rol_usuario VARCHAR(50) NULL AFTER usuario_id`);
    }

    // 5. Flexibilización en cotizaciones_evento (id_empresa y id_encargado opcionales)
    try {
      await conn.query(`ALTER TABLE cotizaciones_evento MODIFY COLUMN id_empresa VARCHAR(200) NULL DEFAULT NULL, MODIFY COLUMN id_encargado VARCHAR(200) NULL DEFAULT NULL`);
    } catch (_) {}

    // 6. Índices de rendimiento
    try {
      await conn.query(`CREATE INDEX IF NOT EXISTS idx_informes_id_reserva_origen ON informes_eventos (id_reserva_origen)`);
      await conn.query(`CREATE INDEX IF NOT EXISTS idx_informes_estado ON informes_eventos (estado)`);
      await conn.query(`CREATE INDEX IF NOT EXISTS idx_informes_deleted_at ON informes_eventos (deleted_at)`);
      await conn.query(`CREATE INDEX IF NOT EXISTS idx_informe_dias_slot ON informe_dias_detalle (slot_detalle_id)`);
      await conn.query(`CREATE INDEX IF NOT EXISTS idx_informe_dias_fecha ON informe_dias_detalle (fecha_evento)`);
    } catch (_) {}
  } catch (err) {
    console.warn('[ensureInformeConflictGuardStructure]', err.message);
  } finally {
    if (conn) conn.release();
  }
}


// Migracion: para empresas que tienen `encargado_principal` legacy pero NO
// tienen managers formales en `encargados_empresa`, autogenera un manager
// copiando el nombre del `encargado_principal` y los datos de contacto
// (email, telefono, direccion) de la propia empresa.
// Es idempotente: si la empresa ya tiene managers, no hace nada.
async function ensureManagersFromOwnerMigration() {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const rows = await conn.query(`
      SELECT e.id, e.nombre, e.encargado_principal, e.correo, e.telefono, e.direccion
      FROM empresas e
      LEFT JOIN (
        SELECT id_empresa, COUNT(*) AS total
        FROM encargados_empresa
        GROUP BY id_empresa
      ) m ON m.id_empresa = e.id
      WHERE e.encargado_principal IS NOT NULL
        AND TRIM(e.encargado_principal) <> ''
        AND (m.total IS NULL OR m.total = 0)
    `);
    if (rows.length === 0) {
      await conn.commit();
      return;
    }
    console.log(`[MIGRACIÓN] Generando manager para ${rows.length} empresa(s) con encargado_principal legacy...`);
    for (const row of rows) {
      const companyId = String(row.id || '').trim();
      if (!companyId) continue;
      const managerName = String(row.encargado_principal || '').trim();
      if (!managerName) continue;
      const managerId = `mgr_mig_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      await conn.query(
        `INSERT INTO encargados_empresa
          (id, id_empresa, nombre, telefono, correo, direccion)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          managerId,
          companyId,
          managerName,
          String(row.telefono || '').trim() || null,
          String(row.correo || '').trim() || null,
          String(row.direccion || '').trim() || null,
        ]
      );
      console.log(`[MIGRACIÓN]   - ${row.nombre} -> manager "${managerName}" (${managerId})`);
    }
    await conn.commit();
    console.log(`[MIGRACIÓN] ✅ ${rows.length} manager(s) generado(s) desde encargado_principal`);
  } catch (err) {
    if (conn) {
      try { await conn.rollback(); } catch (_) {}
    }
    console.error('[MIGRACIÓN] Error generando managers desde encargado_principal:', err.message);
  } finally {
    if (conn) conn.release();
  }
}

// Tabla de posibles ventas: leads capturados por recepción y asignados a un vendedor.
async function ensurePosiblesVentasStructure() {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.query(`
      CREATE TABLE IF NOT EXISTS posibles_ventas (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        nombre_cliente VARCHAR(200) NOT NULL,
        telefono VARCHAR(80) NULL,
        correo VARCHAR(200) NULL,
        fecha_evento DATE NULL,
        salones_json TEXT NULL,
        pax INT NULL,
        servicios_json TEXT NULL,
        notas TEXT NULL,
        vendedor_id VARCHAR(120) NULL,
        creado_por_id VARCHAR(120) NULL,
        estado VARCHAR(30) NOT NULL DEFAULT 'pendiente',
        ultimo_seguimiento_en TIMESTAMP NULL DEFAULT NULL,
        evento_id VARCHAR(120) NULL,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        deleted_at TIMESTAMP NULL DEFAULT NULL,
        deleted_por_id VARCHAR(120) NULL,
        deleted_por_nombre VARCHAR(200) NULL,
        PRIMARY KEY (id),
        KEY idx_posibles_ventas_vendedor (vendedor_id),
        KEY idx_posibles_ventas_creador (creado_por_id),
        KEY idx_posibles_ventas_estado (estado),
        KEY idx_posibles_ventas_deleted_at (deleted_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  } finally {
    if (conn) conn.release();
  }
}

// Soft delete: agrega columnas de borrado lógico a posibles_ventas en bases existentes
async function ensurePosiblesVentasSoftDelete() {
  let conn;
  try {
    conn = await pool.getConnection();
    const cols = await conn.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = ? AND table_name = 'posibles_ventas'`,
      [DB_NAME]
    );
    const colSet = new Set(cols.map((r) => String(r.column_name || "").toLowerCase()));
    if (!colSet.has("deleted_at")) {
      await conn.query("ALTER TABLE posibles_ventas ADD COLUMN deleted_at TIMESTAMP NULL DEFAULT NULL");
    }
    if (!colSet.has("deleted_por_id")) {
      await conn.query("ALTER TABLE posibles_ventas ADD COLUMN deleted_por_id VARCHAR(120) NULL");
    }
    if (!colSet.has("deleted_por_nombre")) {
      await conn.query("ALTER TABLE posibles_ventas ADD COLUMN deleted_por_nombre VARCHAR(200) NULL");
    }
    // Índice para acelerar filtros por deleted_at
    const [idxCheck] = await conn.query(
      `SELECT 1 FROM information_schema.statistics WHERE table_schema = ? AND table_name = 'posibles_ventas' AND index_name = 'idx_posibles_ventas_deleted_at' LIMIT 1`,
      [DB_NAME]
    );
    if (!idxCheck) {
      await conn.query("ALTER TABLE posibles_ventas ADD KEY idx_posibles_ventas_deleted_at (deleted_at)");
    }
  } finally {
    if (conn) conn.release();
  }
}

// Bitácora de acciones sobre posibles ventas (created, updated, deleted, restored, estado_changed)
async function ensureHistorialPosiblesVentas() {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.query(`
      CREATE TABLE IF NOT EXISTS historial_posibles_ventas (
        id VARCHAR(100) NOT NULL,
        id_posible_venta BIGINT UNSIGNED NOT NULL,
        accion VARCHAR(40) NOT NULL,
        id_usuario_actor VARCHAR(120) NULL,
        nombre_usuario_actor VARCHAR(200) NULL,
        snapshot_json LONGTEXT NULL,
        detalle TEXT NULL,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_hist_pv_id (id_posible_venta),
        KEY idx_hist_pv_accion (accion),
        KEY idx_hist_pv_fecha (creado_en)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  } finally {
    if (conn) conn.release();
  }
}

// Agrega la columna de último seguimiento a posibles_ventas en bases existentes
async function ensurePosiblesVentasSeguimiento() {
  let conn;
  try {
    conn = await pool.getConnection();
    const cols = await conn.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = ? AND table_name = 'posibles_ventas'`,
      [DB_NAME]
    );
    const colSet = new Set(cols.map((r) => String(r.column_name || "").toLowerCase()));
    if (!colSet.has("ultimo_seguimiento_en")) {
      await conn.query("ALTER TABLE posibles_ventas ADD COLUMN ultimo_seguimiento_en TIMESTAMP NULL DEFAULT NULL");
    }
  } finally {
    if (conn) conn.release();
  }
}

// Agrega la columna evento_id (reserva creada a partir de la posible venta) en bases existentes
async function ensurePosiblesVentasEventoId() {
  let conn;
  try {
    conn = await pool.getConnection();
    const cols = await conn.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = ? AND table_name = 'posibles_ventas'`,
      [DB_NAME]
    );
    const colSet = new Set(cols.map((r) => String(r.column_name || "").toLowerCase()));
    if (!colSet.has("evento_id")) {
      await conn.query("ALTER TABLE posibles_ventas ADD COLUMN evento_id VARCHAR(120) NULL");
    }
  } finally {
    if (conn) conn.release();
  }
}

// Captura el momento del PRIMER seguimiento (no se sobreescribe). Se setea una sola vez
// al primer cambio de estado. Permite medir "tiempo de respuesta" real (creadoEn → primerSeg).
async function ensurePosiblesVentasPrimerSeguimiento() {
  let conn;
  try {
    conn = await pool.getConnection();
    const cols = await conn.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = ? AND table_name = 'posibles_ventas'`,
      [DB_NAME]
    );
    const colSet = new Set(cols.map((r) => String(r.column_name || "").toLowerCase()));
    if (!colSet.has("primer_seguimiento_en")) {
      await conn.query("ALTER TABLE posibles_ventas ADD COLUMN primer_seguimiento_en TIMESTAMP NULL DEFAULT NULL");
    }
  } finally {
    if (conn) conn.release();
  }
}

// Captura el momento de la ASIGNACIÓN (cuando el lead recibió un vendedor por primera vez
// o cuando se reasignó). Se usa para calcular "tiempo de respuesta" real
// (asignadoEn → primer_seguimiento_en). NULL en leads históricos; el reporte usa
// creado_en como fallback en esos casos.
async function ensurePosiblesVentasAsignadoEn() {
  let conn;
  try {
    conn = await pool.getConnection();
    const cols = await conn.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = ? AND table_name = 'posibles_ventas'`,
      [DB_NAME]
    );
    const colSet = new Set(cols.map((r) => String(r.column_name || "").toLowerCase()));
    if (!colSet.has("asignado_en")) {
      await conn.query("ALTER TABLE posibles_ventas ADD COLUMN asignado_en TIMESTAMP NULL DEFAULT NULL");
    }
    // Índice para acelerar filtros por fecha de asignación
    const [idxCheck] = await conn.query(
      `SELECT 1 FROM information_schema.statistics
        WHERE table_schema = ? AND table_name = 'posibles_ventas'
          AND index_name = 'idx_posibles_ventas_asignado_en' LIMIT 1`,
      [DB_NAME]
    );
    if (!idxCheck) {
      await conn.query("ALTER TABLE posibles_ventas ADD KEY idx_posibles_ventas_asignado_en (asignado_en)");
    }
    // Backfill asignado_en para leads históricos con vendedor
    await conn.query("UPDATE posibles_ventas SET asignado_en = creado_en WHERE asignado_en IS NULL AND vendedor_id IS NOT NULL");
    // Backfill primer_seguimiento_en y ultimo_seguimiento_en desde eventos vinculados
    await conn.query(`
      UPDATE posibles_ventas pv
      JOIN eventos e ON e.id = pv.evento_id OR e.id = SUBSTRING_INDEX(pv.evento_id, '_s', 1)
      SET pv.primer_seguimiento_en = COALESCE(pv.primer_seguimiento_en, e.creado_en),
          pv.ultimo_seguimiento_en = COALESCE(pv.ultimo_seguimiento_en, e.actualizado_en, e.creado_en)
      WHERE pv.evento_id IS NOT NULL AND pv.primer_seguimiento_en IS NULL
    `).catch(() => {});
  } finally {
    if (conn) conn.release();
  }
}

// One-time: renombra notificaciones viejas de "Nueva posible venta asignada"
// a "Nuevo evento asignado" (consistencia con el rename de UI del 2026-08-16).
// Idempotente: solo actualiza si encuentra el texto viejo.
async function ensurePosiblesVentasNotificacionesRenombradas() {
  let conn;
  try {
    conn = await pool.getConnection();
    // Primero el caso "nuevo" (que se genera desde 2026-08-16)
    await conn.query(
      `UPDATE notificaciones
          SET titulo = 'Nuevo evento asignado'
        WHERE tipo = 'posible_venta'
          AND titulo IN ('Nueva posible venta asignada', 'Nueva posible venta', 'Posible venta asignada')`
    );
    // Y el caso "reasignado" (re-asignación por admin/recepción)
    await conn.query(
      `UPDATE notificaciones
          SET titulo = 'Evento reasignado'
        WHERE tipo = 'posible_venta'
          AND titulo IN ('Reasignación de posible venta', 'Posible venta reasignada', 'Reasignada')`
    );
  } finally {
    if (conn) conn.release();
  }
}

// Saneamiento de eventos fantasma huérfanos de 1970 y cotizaciones contagiadas
async function ensureCleanPhantomAndContaminatedQuotes() {
  let conn;
  try {
    conn = await pool.getConnection();
    // 1. Eliminar eventos fantasma huérfanos sin nombre y de fecha 1970
    await conn.query(`
      DELETE FROM eventos 
       WHERE (nombre = '(sin nombre)' OR nombre IS NULL) 
         AND (fecha_evento = '1970-01-01' OR fecha_evento LIKE '1970-01-01%')
    `);
    // 2. Limpiar cotizaciones contagiadas con BODA BURDIN VALENCIA en reservas que no son dicha boda
    await conn.query(`
      UPDATE eventos 
         SET cotizacion_json = NULL 
       WHERE id NOT LIKE '25249%' 
         AND (nombre IS NULL OR nombre NOT LIKE '%BURDIN%') 
         AND cotizacion_json LIKE '%BURDIN VALENCIA%'
    `);
  } catch (err) {
    console.error('[MIGRATIONS] Error en ensureCleanPhantomAndContaminatedQuotes:', err.message || err);
  } finally {
    if (conn) conn.release();
  }
}

async function ensureAdvancesStructure() {
  let conn;
  try {
    conn = await pool.getConnection();
    const idMetaRows = await conn.query(
      `SELECT column_type, character_set_name, collation_name
       FROM information_schema.columns
       WHERE table_schema = ? AND table_name = 'eventos' AND column_name = 'id'
       LIMIT 1`,
      [DB_NAME]
    );
    const idMeta = idMetaRows?.[0] || {};
    const colType = String(idMeta.column_type || "varchar(30)").trim();
    const charset = String(idMeta.character_set_name || "").trim();
    const collation = String(idMeta.collation_name || "").trim();
    const idEventoColumnSql = [
      colType,
      charset ? `CHARACTER SET ${charset}` : "",
      collation ? `COLLATE ${collation}` : "",
      "NOT NULL",
    ].filter(Boolean).join(" ");

    await conn.query(`
      CREATE TABLE IF NOT EXISTS anticipos_evento (
        id VARCHAR(100) NOT NULL,
        id_evento ${idEventoColumnSql},
        fecha_anticipo DATE NOT NULL,
        monto DECIMAL(12,2) NOT NULL DEFAULT 0,
        tipo_pago VARCHAR(40) NOT NULL DEFAULT 'Efectivo',
        descripcion VARCHAR(255) NULL,
        creado_en_iso VARCHAR(50) NULL,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_anticipos_evento (id_evento, fecha_anticipo)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    try {
      await conn.query(`ALTER TABLE anticipos_evento MODIFY COLUMN id_evento ${idEventoColumnSql}`);
    } catch (_) {
      // Keep startup resilient even if existing data/definition blocks MODIFY.
    }

    const eventosTableRows = await conn.query(
      `SELECT engine
       FROM information_schema.tables
       WHERE table_schema = ? AND table_name = 'eventos'
       LIMIT 1`,
      [DB_NAME]
    );
    const eventosEngine = String(eventosTableRows?.[0]?.engine || "").trim().toUpperCase();
    const fkRows = await conn.query(
      `SELECT constraint_name
       FROM information_schema.table_constraints
       WHERE table_schema = ? AND table_name = 'anticipos_evento' AND constraint_type = 'FOREIGN KEY'`,
      [DB_NAME]
    );
    const fkSet = new Set(fkRows.map((r) => String(r.constraint_name || "").toLowerCase()));

    if (eventosEngine === "INNODB" && !fkSet.has("fk_anticipos_evento")) {
      try {
        await conn.query(`
          ALTER TABLE anticipos_evento
          ADD CONSTRAINT fk_anticipos_evento
            FOREIGN KEY (id_evento) REFERENCES eventos(id)
            ON DELETE CASCADE
            ON UPDATE CASCADE
        `);
      } catch (fkError) {
        console.warn("No se pudo agregar FK fk_anticipos_evento:", fkError?.message || fkError);
      }
    }

    // === Migracion: columnas adicionales para normalizar pagos ===
    const migrationColumns = [
      { name: "numero_boleta", sql: "ALTER TABLE anticipos_evento ADD COLUMN numero_boleta VARCHAR(100) NULL" },
      { name: "id_usuario_creador", sql: "ALTER TABLE anticipos_evento ADD COLUMN id_usuario_creador VARCHAR(100) NULL" },
      { name: "nombre_usuario_creador", sql: "ALTER TABLE anticipos_evento ADD COLUMN nombre_usuario_creador VARCHAR(255) NULL" },
      { name: "nombre_evidencia", sql: "ALTER TABLE anticipos_evento ADD COLUMN nombre_evidencia VARCHAR(255) NULL" },
      { name: "tipo_evidencia", sql: "ALTER TABLE anticipos_evento ADD COLUMN tipo_evidencia VARCHAR(100) NULL" },
      { name: "datos_evidencia", sql: "ALTER TABLE anticipos_evento ADD COLUMN datos_evidencia MEDIUMTEXT NULL" },
      { name: "editado_por_id", sql: "ALTER TABLE anticipos_evento ADD COLUMN editado_por_id VARCHAR(100) NULL" },
      { name: "editado_por_nombre", sql: "ALTER TABLE anticipos_evento ADD COLUMN editado_por_nombre VARCHAR(255) NULL" },
      { name: "editado_en_iso", sql: "ALTER TABLE anticipos_evento ADD COLUMN editado_en_iso VARCHAR(50) NULL" },
    ];
    for (const col of migrationColumns) {
      try {
        const exists = await conn.query(
          `SELECT 1 FROM information_schema.columns WHERE table_schema = ? AND table_name = 'anticipos_evento' AND column_name = ? LIMIT 1`,
          [DB_NAME, col.name]
        );
        if (exists.length === 0) {
          await conn.query(col.sql);
        }
      } catch (_) {}
    }

    // === Crear tabla historial_anticipos para bitacora de operaciones ===
    await conn.query(`
      CREATE TABLE IF NOT EXISTS historial_anticipos (
        id VARCHAR(100) NOT NULL,
        id_anticipo VARCHAR(100) NOT NULL,
        id_evento ${idEventoColumnSql},
        accion VARCHAR(20) NOT NULL DEFAULT 'added',
        id_usuario_actor VARCHAR(100) NULL,
        nombre_usuario_actor VARCHAR(255) NULL,
        detalle TEXT NULL,
        creado_en_iso VARCHAR(50) NULL,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_historial_anticipos_evento (id_evento),
        KEY idx_historial_anticipos_anticipo (id_anticipo)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  } finally {
    if (conn) conn.release();
  }
}

async function ensureMenuMontajeCatalogStructure() {
  // Catalogo de menus y montajes deshabilitado / removido.
}

async function ensureHabitacionesStructure() {
  let conn;
  try {
    conn = await pool.getConnection();

    // 1. habitacion_reservas
    await conn.query(`
      CREATE TABLE IF NOT EXISTS habitacion_reservas (
        id VARCHAR(100) NOT NULL PRIMARY KEY,
        nombre_huesped VARCHAR(255) NOT NULL,
        telefono VARCHAR(50) NULL,
        correo VARCHAR(150) NULL,
        id_vendedor VARCHAR(100) NULL,
        vendedor_nombre VARCHAR(150) NULL,
        id_medio_contacto VARCHAR(100) NULL,
        medio_contacto_nombre VARCHAR(100) NULL,
        fecha_check_in DATE NOT NULL,
        fecha_check_out DATE NOT NULL,
        noches INT NOT NULL DEFAULT 1,
        cantidad_habitaciones INT NOT NULL DEFAULT 1,
        no_folio VARCHAR(100) NULL,
        id_tipo_cliente VARCHAR(100) NULL,
        tipo_cliente_nombre VARCHAR(100) NULL,
        id_tipo_habitacion VARCHAR(100) NULL,
        tipo_habitacion_nombre VARCHAR(150) NULL,
        modulo VARCHAR(100) NULL,
        tarifa_diaria DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        monto_total DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        id_empresa VARCHAR(200) NULL,
        empresa_nombre VARCHAR(255) NULL,
        id_forma_pago VARCHAR(100) NULL,
        forma_pago_nombre VARCHAR(100) NULL,
        estado VARCHAR(50) NOT NULL DEFAULT 'Confirmada',
        observaciones TEXT NULL,
        ultimo_contacto DATETIME NULL,
        ultimo_contacto_tipo VARCHAR(50) NULL,
        creado_por VARCHAR(100) NULL,
        creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_hab_checkin (fecha_check_in),
        INDEX idx_hab_checkout (fecha_check_out),
        INDEX idx_hab_vendedor (id_vendedor),
        INDEX idx_hab_telefono (telefono),
        INDEX idx_hab_correo (correo),
        INDEX idx_hab_empresa (id_empresa),
        INDEX idx_hab_estado (estado)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Migración defensiva: asegurar eliminación física de columnas no_reserva y solicito si existen
    try {
      const [hasNoReserva] = await conn.query(
        `SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'habitacion_reservas' AND COLUMN_NAME = 'no_reserva'`
      );
      if (hasNoReserva && hasNoReserva.length > 0) {
        await conn.query('ALTER TABLE habitacion_reservas DROP COLUMN no_reserva');
      }
    } catch (_) {}

    try {
      const [hasSolicito] = await conn.query(
        `SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'habitacion_reservas' AND COLUMN_NAME = 'solicito'`
      );
      if (hasSolicito && hasSolicito.length > 0) {
        await conn.query('ALTER TABLE habitacion_reservas DROP COLUMN solicito');
      }
    } catch (_) {}

    // Migración defensiva: asegurar columnas tipo_plantilla e imagen_url en habitacion_catalogos
    try {
      const [hasTipoPlantilla] = await conn.query(
        `SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'habitacion_catalogos' AND COLUMN_NAME = 'tipo_plantilla'`
      );
      if (!hasTipoPlantilla || hasTipoPlantilla.length === 0) {
        await conn.query(`ALTER TABLE habitacion_catalogos ADD COLUMN tipo_plantilla VARCHAR(50) NOT NULL DEFAULT 'confirmacion' AFTER descripcion`);
      }
    } catch (_) {}

    try {
      const [hasImagenUrl] = await conn.query(
        `SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'habitacion_catalogos' AND COLUMN_NAME = 'imagen_url'`
      );
      if (!hasImagenUrl || hasImagenUrl.length === 0) {
        await conn.query(`ALTER TABLE habitacion_catalogos ADD COLUMN imagen_url TEXT NULL AFTER plantilla_correo_cuerpo`);
      }
    } catch (_) {}

    // 2. habitacion_catalogos
    await conn.query(`
      CREATE TABLE IF NOT EXISTS habitacion_catalogos (
        id VARCHAR(100) NOT NULL PRIMARY KEY,
        categoria VARCHAR(50) NOT NULL,
        nombre VARCHAR(150) NOT NULL,
        descripcion VARCHAR(255) NULL,
        tipo_plantilla VARCHAR(50) NOT NULL DEFAULT 'confirmacion',
        tarifa_base DECIMAL(12,2) NULL DEFAULT 0.00,
        plantilla_whatsapp TEXT NULL,
        plantilla_correo_asunto VARCHAR(255) NULL,
        plantilla_correo_cuerpo TEXT NULL,
        imagen_url TEXT NULL,
        activo TINYINT(1) NOT NULL DEFAULT 1,
        orden INT NOT NULL DEFAULT 0,
        creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_cat_categoria (categoria, activo)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 3. habitacion_metas
    await conn.query(`
      CREATE TABLE IF NOT EXISTS habitacion_metas (
        id VARCHAR(100) NOT NULL PRIMARY KEY,
        mes VARCHAR(7) NOT NULL,
        id_usuario VARCHAR(100) NULL,
        monto DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uk_hab_meta (mes, id_usuario)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 4. Semillas predeterminadas de catalogos si la tabla esta vacia
    const [countRows] = await conn.query('SELECT COUNT(*) as cnt FROM habitacion_catalogos');
    const cntVal = countRows && countRows.length > 0 ? (countRows[0].cnt ?? countRows[0].CNT ?? 0) : 0;
    if (cntVal === 0) {
      const defaultCatalogos = [
        // Medios de contacto
        { id: 'cat_mc_1', categoria: 'medios_contacto', nombre: 'Llamada Recepción', orden: 1 },
        { id: 'cat_mc_2', categoria: 'medios_contacto', nombre: 'WhatsApp Recepción', orden: 2 },
        { id: 'cat_mc_3', categoria: 'medios_contacto', nombre: 'Correo Recepción', orden: 3 },
        { id: 'cat_mc_4', categoria: 'medios_contacto', nombre: 'WhatsApp Vendedor', orden: 4 },
        { id: 'cat_mc_5', categoria: 'medios_contacto', nombre: 'Presencial / Walk-in', orden: 5 },
        { id: 'cat_mc_6', categoria: 'medios_contacto', nombre: 'Booking / OTA', orden: 6 },

        // Tipos de habitacion
        { id: 'cat_th_1', categoria: 'tipos_habitacion', nombre: 'Habitación Sencilla', descripcion: '1 Cama Matrimonial o Queen', tarifa_base: 450.00, orden: 1 },
        { id: 'cat_th_2', categoria: 'tipos_habitacion', nombre: 'Habitación Doble', descripcion: '2 Camas Matrimoniales', tarifa_base: 650.00, orden: 2 },
        { id: 'cat_th_3', categoria: 'tipos_habitacion', nombre: 'Habitación Triple', descripcion: '3 Camas o Suite Familiar', tarifa_base: 850.00, orden: 3 },
        { id: 'cat_th_4', categoria: 'tipos_habitacion', nombre: 'Suite Nupcial', descripcion: 'Cama King con vista al lago', tarifa_base: 1100.00, orden: 4 },

        // Segmentos / Tipos de cliente (Bancos, ONGs, Corporativo, etc.)
        { id: 'cat_seg_bancos', categoria: 'tipos_cliente', nombre: 'Bancos e Instituciones Financieras', descripcion: 'Sector bancario, cooperativas y microfinanzas', orden: 1 },
        { id: 'cat_seg_ong', categoria: 'tipos_cliente', nombre: 'ONGs y Cooperación Internacional', descripcion: 'Organizaciones no gubernamentales y agencias de desarrollo', orden: 2 },
        { id: 'cat_seg_corp', categoria: 'tipos_cliente', nombre: 'Corporativo / Empresas Privadas', descripcion: 'Empresas comerciales, industriales y servicios corporativos', orden: 3 },
        { id: 'cat_seg_gob', categoria: 'tipos_cliente', nombre: 'Gobierno e Instituciones Públicas', descripcion: 'Ministerios, secretarías y entidades del estado', orden: 4 },
        { id: 'cat_seg_tur', categoria: 'tipos_cliente', nombre: 'Turismo y Particulares', descripcion: 'Huéspedes particulares, parejas y familias por turismo', orden: 5 },
        { id: 'cat_seg_agen', categoria: 'tipos_cliente', nombre: 'Agencias y Tour Operadores', descripcion: 'Agencias de viajes, mayoristas y operadores turísticos', orden: 6 },

        // Formas de pago
        { id: 'cat_fp_1', categoria: 'formas_pago', nombre: 'Efectivo', orden: 1 },
        { id: 'cat_fp_2', categoria: 'formas_pago', nombre: 'Tarjeta de Crédito / Débito', orden: 2 },
        { id: 'cat_fp_3', categoria: 'formas_pago', nombre: 'Transferencia Bancaria', orden: 3 },
        { id: 'cat_fp_4', categoria: 'formas_pago', nombre: 'Cheque', orden: 4 },
        { id: 'cat_fp_5', categoria: 'formas_pago', nombre: 'Crédito Corporativo', orden: 5 },
        { id: 'cat_fp_6', categoria: 'formas_pago', nombre: 'Pendiente de Pago', orden: 6 },

        // Plantillas
        {
          id: 'cat_pl_1',
          categoria: 'plantillas',
          tipo_plantilla: 'confirmacion',
          nombre: 'Confirmación de Reservación',
          plantilla_whatsapp: '¡Hola {nombre_huesped}! Te confirmamos tu reservación con Folio #{no_folio} en Jardines del Lago del {check_in} al {check_out} ({noches} noche(s)) en {tipo_habitacion}. Total: Q{monto_total}. ¡Esperamos darte la bienvenida!',
          plantilla_correo_asunto: 'Confirmación de Reservación (Folio #{no_folio}) - Jardines del Lago',
          plantilla_correo_cuerpo: 'Estimado/a {nombre_huesped},\\n\\nEs un placer confirmar su reservación en Jardines del Lago.\\n\\nDetalles de su estadía:\\n- No. Folio: {no_folio}\\n- Fechas: Del {check_in} al {check_out} ({noches} noche(s))\\n- Tipo de Habitación: {tipo_habitacion}\\n- Cantidad: {cantidad_habitaciones}\\n- Monto Total: Q{monto_total}\\n\\nSi tiene alguna consulta o requerimiento especial, con gusto le atenderemos.\\n\\nAtentamente,\\nJardines del Lago',
          orden: 1
        },
        {
          id: 'cat_pl_2',
          categoria: 'plantillas',
          tipo_plantilla: 'confirmacion',
          nombre: 'Recordatorio de Check-in',
          plantilla_whatsapp: 'Hola {nombre_huesped}, te recordamos que tu check-in en Jardines del Lago está programado para el {check_in}. Tu reservación Folio #{no_folio} ({tipo_habitacion}) está lista. ¡Te esperamos!',
          plantilla_correo_asunto: 'Recordatorio de Check-in para el {check_in} - Jardines del Lago',
          plantilla_correo_cuerpo: 'Estimado/a {nombre_huesped},\\n\\nLe recordamos que su estadía con nosotros inicia este {check_in}.\\n\\nSu reservación Folio #{no_folio} en {tipo_habitacion} se encuentra debidamente confirmada.\\n\\n¡Le deseamos un excelente viaje!\\nJardines del Lago',
          orden: 2
        },
        {
          id: 'cat_pl_promo_1',
          categoria: 'plantillas',
          tipo_plantilla: 'promocion',
          nombre: 'Oferta Especial de Temporada',
          descripcion: 'Plantilla para lanzamiento de promociones con descuento a sectores específicos',
          plantilla_whatsapp: '¡Hola {nombre_huesped}! 🌿 En Jardines del Lago tenemos una tarifa especial exclusiva para el sector {segmento}: {descuento}% de descuento en estadías. Válido hasta: {vigencia}. Vive una experiencia inolvidable frente al lago. Consulta fechas disponibles respondiendo a este mensaje.',
          plantilla_correo_asunto: 'Oferta Especial Exclusiva ({segmento}) - Jardines del Lago',
          plantilla_correo_cuerpo: 'Estimado/a {nombre_huesped},\\n\\nEn Jardines del Lago queremos premiar su preferencia con una promoción especial diseñada para el sector {segmento}:\\n\\n✨ {descuento}% de descuento en su próxima estadía de habitación\\n📅 Vigencia de la oferta: {vigencia}\\n\\nIncluye:\\n- Habitación con vista privilegiada al lago\\n- Desayuno típico incluido\\n- Acceso a todas nuestras áreas de relajación y jardines\\n\\nPara hacer válida su reserva o solicitar una cotización especial, no dude en contactarnos respondiendo a este correo o al WhatsApp 59511723.\\n\\n¡Esperamos recibirle pronto!\\nAtentamente,\\nEquipo de Reservaciones - Jardines del Lago',
          orden: 3
        },

        // Módulos / Sectores
        { id: 'cat_mod_1', categoria: 'modulos', nombre: 'Módulo Jardín', descripcion: 'Frente a áreas verdes y jardines', orden: 1 },
        { id: 'cat_mod_2', categoria: 'modulos', nombre: 'Módulo Lago', descripcion: 'Frente al lago / vista panorámica', orden: 2 },
        { id: 'cat_mod_3', categoria: 'modulos', nombre: 'Módulo Principal', descripcion: 'Cercano a recepción y restaurante', orden: 3 },
        { id: 'cat_mod_4', categoria: 'modulos', nombre: 'Sector Cabañas', descripcion: 'Área privada de cabañas', orden: 4 }
      ];

      for (const item of defaultCatalogos) {
        await conn.query(
          `INSERT INTO habitacion_catalogos (id, categoria, nombre, descripcion, tipo_plantilla, tarifa_base, plantilla_whatsapp, plantilla_correo_asunto, plantilla_correo_cuerpo, orden, activo)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          [
            item.id,
            item.categoria,
            item.nombre,
            item.descripcion || null,
            item.tipo_plantilla || 'confirmacion',
            item.tarifa_base || 0.00,
            item.plantilla_whatsapp || null,
            item.plantilla_correo_asunto || null,
            item.plantilla_correo_cuerpo || null,
            item.orden || 0
          ]
        );
      }
    } else {
      // Asegurar semillas de modulos si no existen aun en la BD existente
      const [modulosRows] = await conn.query('SELECT COUNT(*) as cnt FROM habitacion_catalogos WHERE categoria = "modulos"');
      const modCnt = modulosRows && modulosRows.length > 0 ? (modulosRows[0].cnt ?? modulosRows[0].CNT ?? 0) : 0;
      if (modCnt === 0) {
        const defaultModulos = [
          { id: 'cat_mod_1', categoria: 'modulos', nombre: 'Módulo Jardín', descripcion: 'Frente a áreas verdes y jardines', orden: 1 },
          { id: 'cat_mod_2', categoria: 'modulos', nombre: 'Módulo Lago', descripcion: 'Frente al lago / vista panorámica', orden: 2 },
          { id: 'cat_mod_3', categoria: 'modulos', nombre: 'Módulo Principal', descripcion: 'Cercano a recepción y restaurante', orden: 3 },
          { id: 'cat_mod_4', categoria: 'modulos', nombre: 'Sector Cabañas', descripcion: 'Área privada de cabañas', orden: 4 }
        ];
        for (const m of defaultModulos) {
          await conn.query(
            `INSERT INTO habitacion_catalogos (id, categoria, nombre, descripcion, orden, activo)
             VALUES (?, ?, ?, ?, ?, 1)`,
            [m.id, m.categoria, m.nombre, m.descripcion, m.orden]
          );
        }
      }

      // Asegurar semillas de segmentos (Bancos, ONGs, etc.) en BD existente si no existen
      try {
        const defaultSegmentos = [
          { id: 'cat_seg_bancos', nombre: 'Bancos e Instituciones Financieras', descripcion: 'Sector bancario, cooperativas y microfinanzas', orden: 1 },
          { id: 'cat_seg_ong', nombre: 'ONGs y Cooperación Internacional', descripcion: 'Organizaciones no gubernamentales y agencias de desarrollo', orden: 2 },
          { id: 'cat_seg_corp', nombre: 'Corporativo / Empresas Privadas', descripcion: 'Empresas comerciales, industriales y servicios corporativos', orden: 3 },
          { id: 'cat_seg_gob', nombre: 'Gobierno e Instituciones Públicas', descripcion: 'Ministerios, secretarías y entidades del estado', orden: 4 },
          { id: 'cat_seg_tur', nombre: 'Turismo y Particulares', descripcion: 'Huéspedes particulares, parejas y familias por turismo', orden: 5 },
          { id: 'cat_seg_agen', nombre: 'Agencias y Tour Operadores', descripcion: 'Agencias de viajes, mayoristas y operadores turísticos', orden: 6 }
        ];
        for (const seg of defaultSegmentos) {
          const [exists] = await conn.query(
            'SELECT id FROM habitacion_catalogos WHERE categoria = "tipos_cliente" AND (nombre = ? OR id = ?)',
            [seg.nombre, seg.id]
          );
          if (!exists || exists.length === 0) {
            await conn.query(
              `INSERT INTO habitacion_catalogos (id, categoria, nombre, descripcion, orden, activo)
               VALUES (?, 'tipos_cliente', ?, ?, ?, 1)`,
              [seg.id, seg.nombre, seg.descripcion, seg.orden]
            );
          }
        }
      } catch (_) {}

      // Asegurar plantilla de promocion en BD existente si no existe
      try {
        const [hasPromoTmpl] = await conn.query(
          'SELECT id FROM habitacion_catalogos WHERE categoria = "plantillas" AND (tipo_plantilla = "promocion" OR id = "cat_pl_promo_1")'
        );
        if (!hasPromoTmpl || hasPromoTmpl.length === 0) {
          await conn.query(
            `INSERT INTO habitacion_catalogos (id, categoria, tipo_plantilla, nombre, descripcion, plantilla_whatsapp, plantilla_correo_asunto, plantilla_correo_cuerpo, orden, activo)
             VALUES (?, 'plantillas', 'promocion', ?, ?, ?, ?, ?, 3, 1)`,
            [
              'cat_pl_promo_1',
              'Oferta Especial de Temporada',
              'Plantilla para lanzamiento de promociones con descuento a sectores específicos',
              '¡Hola {nombre_huesped}! 🌿 En Jardines del Lago tenemos una tarifa especial exclusiva para el sector {segmento}: {descuento}% de descuento en estadías. Válido hasta: {vigencia}. Vive una experiencia inolvidable frente al lago. Consulta fechas disponibles respondiendo a este mensaje.',
              'Oferta Especial Exclusiva ({segmento}) - Jardines del Lago',
              'Estimado/a {nombre_huesped},\\n\\nEn Jardines del Lago queremos premiar su preferencia con una promoción especial diseñada para el sector {segmento}:\\n\\n✨ {descuento}% de descuento en su próxima estadía de habitación\\n📅 Vigencia de la oferta: {vigencia}\\n\\nIncluye:\\n- Habitación con vista privilegiada al lago\\n- Desayuno típico incluido\\n- Acceso a todas nuestras áreas de relajación y jardines\\n\\nPara hacer válida su reserva o solicitar una cotización especial, no dude en contactarnos respondiendo a este correo o al WhatsApp 59511723.\\n\\n¡Esperamos recibirle pronto!\\nAtentamente,\\nEquipo de Reservaciones - Jardines del Lago'
            ]
          );
        }
      } catch (_) {}
    }
  } catch (err) {
    console.error('[MIGRACIÓN] Error en ensureHabitacionesStructure:', err.message);
  } finally {
    if (conn) conn.release();
  }
}

async function ensureQuoteItemPrimaryKeyColumnSize() {
  let conn;
  try {
    conn = await pool.getConnection();
    const cols = await conn.query(
      `SELECT column_name, character_maximum_length FROM information_schema.columns WHERE table_schema = ? AND table_name = 'items_cotizacion_evento' AND column_name = 'id'`,
      [DB_NAME]
    );
    if (cols.length > 0) {
      const currentLen = Number(cols[0].character_maximum_length);
      if (currentLen < 200) {
        await conn.query("ALTER TABLE items_cotizacion_evento MODIFY COLUMN id VARCHAR(200) NOT NULL");
      }
    }
  } finally {
    if (conn) conn.release();
  }
}

async function ensureQuoteItemNombreColumnSize() {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.query("SET FOREIGN_KEY_CHECKS = 0");
    const targets = [
      { table: 'items_cotizacion_evento', column: 'nombre' },
      { table: 'items_cotizacion_version_evento', column: 'nombre' },
      { table: 'servicios', column: 'nombre' }
    ];
    for (const t of targets) {
      const cols = await conn.query(
        `SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = ? AND table_name = ? AND column_name = ?`,
        [DB_NAME, t.table, t.column]
      );
      if (cols.length > 0 && String(cols[0].data_type).toLowerCase() !== 'text') {
        try {
          await conn.query(`ALTER TABLE ${t.table} MODIFY COLUMN ${t.column} TEXT NOT NULL`);
          console.log(`[MIGRACIÓN] ${t.table}.${t.column} modificado a TEXT.`);
        } catch (alterErr) {
          console.warn(`[MIGRACIÓN] No se pudo alterar ${t.table}.${t.column}:`, alterErr.message);
        }
      }
    }
  } finally {
    if (conn) {
      try {
        await conn.query("SET FOREIGN_KEY_CHECKS = 1");
      } catch (_) {}
      conn.release();
    }
  }
}

async function ensureEncargadosEmpresaColumnSize() {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.query("SET FOREIGN_KEY_CHECKS = 0");
    const cols = await conn.query(
      `SELECT column_name, character_maximum_length FROM information_schema.columns WHERE table_schema = ? AND table_name = 'encargados_empresa' AND column_name IN ('id','id_empresa')`,
      [DB_NAME]
    );
    for (const col of cols) {
      const currentLen = Number(col.character_maximum_length);
      if (currentLen < 100) {
        try {
          await conn.query(`ALTER TABLE encargados_empresa MODIFY COLUMN ${col.column_name} VARCHAR(200) NOT NULL`);
        } catch (alterErr) {
          console.warn(`[MIGRACIÓN] No se pudo alterar encargados_empresa.${col.column_name}:`, alterErr.message);
        }
      }
    }
  } finally {
    if (conn) {
      try {
        await conn.query("SET FOREIGN_KEY_CHECKS = 1");
      } catch (_) {}
      conn.release();
    }
  }
}

async function ensureEmpresasColumnSize() {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.query("SET FOREIGN_KEY_CHECKS = 0");
    const cols = await conn.query(
      `SELECT column_name, character_maximum_length FROM information_schema.columns WHERE table_schema = ? AND table_name = 'empresas' AND column_name = 'id'`,
      [DB_NAME]
    );
    for (const col of cols) {
      const currentLen = Number(col.character_maximum_length);
      if (currentLen < 100) {
        try {
          try { await conn.query("ALTER TABLE encargados_empresa DROP FOREIGN KEY fk_encargados_empresa"); } catch (_) {}
          await conn.query("ALTER TABLE empresas MODIFY COLUMN id VARCHAR(200) NOT NULL");
          await conn.query("ALTER TABLE encargados_empresa MODIFY COLUMN id_empresa VARCHAR(200) NOT NULL");
          try {
            await conn.query("ALTER TABLE encargados_empresa ADD CONSTRAINT fk_encargados_empresa FOREIGN KEY (id_empresa) REFERENCES empresas(id) ON DELETE CASCADE ON UPDATE CASCADE");
          } catch (_) {}
          console.log("[MIGRACIÓN] ✅ empresas.id ampliado a VARCHAR(200)");
        } catch (alterErr) {
          console.warn("[MIGRACIÓN] No se pudo alterar empresas.id:", alterErr.message);
        }
      }
    }
  } finally {
    if (conn) {
      try {
        await conn.query("SET FOREIGN_KEY_CHECKS = 1");
      } catch (_) {}
      conn.release();
    }
  }
}

async function ensureCotizacionesEventoColumnSize() {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.query("SET FOREIGN_KEY_CHECKS = 0");
    const cols = await conn.query(
      `SELECT column_name, character_maximum_length FROM information_schema.columns WHERE table_schema = ? AND table_name = 'cotizaciones_evento' AND column_name IN ('id_empresa','id_encargado')`,
      [DB_NAME]
    );
    for (const col of cols) {
      const currentLen = Number(col.character_maximum_length);
      if (currentLen < 100) {
        try {
          await conn.query(`ALTER TABLE cotizaciones_evento MODIFY COLUMN ${col.column_name} VARCHAR(200) NOT NULL`);
        } catch (alterErr) {
          console.warn(`[MIGRACIÓN] No se pudo alterar cotizaciones_evento.${col.column_name}:`, alterErr.message);
        }
      }
    }
  } finally {
    if (conn) {
      try {
        await conn.query("SET FOREIGN_KEY_CHECKS = 1");
      } catch (_) {}
      conn.release();
    }
  }
}

async function ensureRequiredTables() {
  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = ?`,
      [DB_NAME]
    );
    const existing = new Set(rows.map((r) => String(r.table_name || "").toLowerCase()));
    const missing = REQUIRED_TABLES.filter((t) => !existing.has(t));
    if (missing.length) {
      throw new Error(`Faltan tablas requeridas: ${missing.join(", ")}`);
    }
  } finally {
    if (conn) conn.release();
  }
}

async function readStateFromTables() {
  let conn;
  try {
    conn = await pool.getConnection();

    const [
      salones,
      usuarios,
      empresas,
      encargados,
      eventos,
      historial,
      recordatorios,
      appStateRows,
      dbAnticipos,
    ] = await Promise.all([
      conn.query("SELECT id, nombre FROM salones ORDER BY id"),
      conn.query("SELECT id, nombre, nombre_usuario, nombre_completo, correo, telefono, contrasena, activo, influye_meta_ventas, metas_mensuales_json, tiers_comision_json, rol, equipo_id, NULL AS firma_data_url, NULL AS avatar_data_url, puede_autorizar_descuento, puede_usar_checklist FROM usuarios ORDER BY creado_en, id"),
      conn.query("SELECT id, nombre, encargado_principal, correo, nit, razon_social, tipo_evento, direccion, telefono, notas FROM empresas ORDER BY creado_en, id"),
      conn.query("SELECT id, id_empresa, nombre, telefono, correo, direccion FROM encargados_empresa ORDER BY creado_en, id"),
      conn.query("SELECT id, id_grupo, nombre, nombre_salon, salon_principal, fecha_evento, fecha_inicio_reserva, fecha_fin_reserva, hora_inicio, hora_fin, estado, id_usuario, pax, pax_compartido, slot_pax, notas, cotizacion_json FROM eventos ORDER BY fecha_evento, hora_inicio, id"),
      conn.query("SELECT clave_evento, cambiado_en_iso, id_usuario_actor, nombre_actor, cambio_texto FROM historial_evento ORDER BY id DESC"),
      conn.query("SELECT id, clave_evento, fecha_recordatorio, hora_recordatorio, medio, notas, creado_en_iso, id_usuario_creador, finalizado FROM recordatorios_evento ORDER BY id"),
      conn.query("SELECT clave, valor_json FROM app_state_kv WHERE clave IN ('services','serviceCategories','quickTemplates','quoteServiceTemplates','contractTemplates','disabledCompanies','disabledServices','disabledManagers','disabledSalones','globalMonthlyGoals','checklistTemplates','checklistTemplateItems','checklistTemplateSections','menuMontajeSections','menuMontajeBebidas','eventChecklists','occupancyWeeklyOps','salonCapacities','salonOccupancyEnabled','salonConflictDisabled','exchangeRate','appointmentReminderOffset','pastEventEditGraceDays','informe_tiempos_orden','informe_tipos_montaje','maintenanceMode')"),
      conn.query("SELECT id, id_evento, fecha_anticipo, monto, tipo_pago, descripcion, numero_boleta, id_usuario_creador, nombre_usuario_creador, nombre_evidencia, tipo_evidencia, (datos_evidencia IS NOT NULL AND datos_evidencia != '') AS tiene_evidencia, creado_en_iso FROM anticipos_evento ORDER BY fecha_anticipo, id"),
    ]);

    // ── Auto-transition expired events to "Perdido" ──
    const PERDIDO_AUTO_STATUSES = new Set([
      'Reserva sin Cotizacion',
      '1er Cotizacion',
      'Seguimiento',
      'Lista de Espera',
      'Pre reserva'
    ]);
    const todayStr = new Date().toISOString().slice(0, 10);
    const expiredEvents = eventos.filter(e => {
      const eventDate = toIsoDate(e.fecha_evento);
      return eventDate && eventDate < todayStr && e.estado && PERDIDO_AUTO_STATUSES.has(String(e.estado).trim());
    });
    if (expiredEvents.length > 0) {
      const expiredIds = expiredEvents.map(e => e.id);
      await conn.query(
        "UPDATE eventos SET estado = 'Perdido' WHERE id IN (" + expiredIds.map(() => '?').join(',') + ")",
        expiredIds
      );
      for (const e of eventos) {
        if (expiredIds.includes(e.id)) {
          e.estado = 'Perdido';
        }
      }
      console.log(`[${new Date().toLocaleTimeString()}] \u{1F3F3}\uFE0F ${expiredEvents.length} evento(s) expirado(s) marcado(s) como Perdido autom\u00E1ticamente.`);
    }

    let dbServicesList = [];
    let dbServiceCategories = null;
    try {
      const svcRows = await conn.query("SELECT s.id, s.nombre, s.precio, s.descripcion, s.id_categoria, s.id_subcategoria, s.modo_cantidad, s.activo, c.nombre AS cat_nombre, sc.nombre AS sub_nombre FROM servicios s LEFT JOIN categorias_servicio c ON c.id = s.id_categoria LEFT JOIN subcategorias_servicio sc ON sc.id = s.id_subcategoria ORDER BY s.id");
      dbServicesList = svcRows.map((r) => ({
        id: str(r.id),
        name: str(r.nombre).trim(),
        price: Number(r.precio || 0),
        description: str(r.descripcion || "").trim(),
        category: str(r.cat_nombre || "").trim() || "General",
        subcategory: str(r.sub_nombre || "").trim(),
        quantityMode: String(r.modo_cantidad || "MANUAL").trim(),
        active: Number(r.activo) !== 0
      }));
      // Read categories from tables too
      const catRows = await conn.query("SELECT c.id, c.nombre, c.activo, sc.id AS sc_id, sc.nombre AS sc_nombre, sc.activo AS sc_activo FROM categorias_servicio c LEFT JOIN subcategorias_servicio sc ON sc.id_categoria = c.id ORDER BY c.id, sc.id");
      const catMap = {};
      for (const r of catRows) {
        const catId = String(r.id);
        if (!catMap[catId]) {
          catMap[catId] = { id: catId, name: str(r.nombre).trim(), subcategories: [] };
        }
        if (r.sc_id) {
          catMap[catId].subcategories.push({ id: String(r.sc_id), name: str(r.sc_nombre).trim() });
        }
      }
      dbServiceCategories = Object.values(catMap);
    } catch (_) {
      // Fallback to app_state_kv on error
      try {
        const servicesRow = appStateRows.find((r) => String(r.clave) === "services");
        if (servicesRow?.valor_json) {
          const parsed = JSON.parse(servicesRow.valor_json);
          if (Array.isArray(parsed)) {
            dbServicesList = parsed.map((s) => ({
              id: String(s.id),
              name: String(s.name),
              price: Number(s.price || 0),
              description: String(s.description || s.desc || ""),
              category: String(s.category || 'General'),
              subcategory: String(s.subcategory || ''),
              quantityMode: String(s.quantityMode || 'MANUAL'),
              active: s.active !== false
            }));
          }
        }
      } catch (__) {}
    }

    let dbPlantillasList = [];
    try {
      dbPlantillasList = await readPlantillasFromTables(conn);
    } catch (_) {
      try {
        const tplRow = appStateRows.find((r) => str(r.clave) === "quickTemplates" || str(r.clave) === "quoteServiceTemplates");
        if (tplRow?.valor_json) {
          const parsed = JSON.parse(tplRow.valor_json);
          if (Array.isArray(parsed)) dbPlantillasList = parsed;
        }
      } catch (__) {}
    }
    let dbExchangeRateHistory = [];
    try {
      const tchRows = await conn.query(
        "SELECT id, fecha_vigencia, tasa, notas, creado_en FROM tipo_cambio_historial ORDER BY fecha_vigencia ASC, creado_en ASC"
      );
      dbExchangeRateHistory = tchRows.map((r) => ({
        id: str(r.id),
        fechaVigencia: toIsoDate(r.fecha_vigencia) || str(r.fecha_vigencia).slice(0, 10),
        tasa: Number(r.tasa),
        notas: str(r.notas || ""),
      }));
    } catch (_) {}
    const bebidasCatalog = [];

    const hasData = salones.length || usuarios.length || empresas.length || eventos.length;
    if (!hasData) return null;

    const dbPlatosFuertes = [];
    const dbPreparaciones = [];
    const dbSalsas = [];
    const dbGuarniciones = [];
    const dbPostres = [];
    const dbBebidas = [];
    const dbComentarios = [];
    const dbMontajeTipos = [];
    const dbMontajeAdicionales = [];
    const sugSalsas = [];
    const sugPostres = [];
    const sugGuarniciones = [];
    const sugBebidas = [];
    const sugMontajeTipos = [];
    const sugMontajeAdicionales = [];

    const menuCatalogList = [];
    for (const r of dbPlatosFuertes) {
      menuCatalogList.push({
        id: Number(r.id),
        kind: "plato_fuerte",
        name: str(r.nombre),
        active: Number(r.activo) !== 0,
        dishType: str(r.tipo_plato || "NORMAL"),
        noProtein: Number(r.es_sin_proteina) !== 0,
      });
    }
    for (const r of dbPreparaciones) {
      menuCatalogList.push({
        id: Number(r.id),
        kind: "preparacion",
        name: str(r.nombre),
        active: Number(r.activo) !== 0,
        proteinId: String(r.id_plato_fuerte),
      });
    }
    for (const r of dbSalsas) {
      menuCatalogList.push({
        id: Number(r.id),
        kind: "salsa",
        name: str(r.nombre),
        active: Number(r.activo) !== 0,
      });
    }
    for (const r of dbGuarniciones) {
      menuCatalogList.push({
        id: Number(r.id),
        kind: "guarnicion",
        name: str(r.nombre),
        active: Number(r.activo) !== 0,
      });
    }
    for (const r of dbPostres) {
      menuCatalogList.push({
        id: Number(r.id),
        kind: "postre",
        name: str(r.nombre),
        active: Number(r.activo) !== 0,
      });
    }
    for (const r of dbBebidas) {
      menuCatalogList.push({
        id: Number(r.id),
        kind: "bebida",
        name: str(r.nombre),
        active: Number(r.activo) !== 0,
      });
    }
    for (const r of dbComentarios) {
      menuCatalogList.push({
        id: Number(r.id),
        kind: "comentario",
        name: str(r.nombre),
        active: Number(r.activo) !== 0,
      });
    }
    for (const r of dbMontajeTipos) {
      menuCatalogList.push({
        id: Number(r.id),
        kind: "montaje_tipo",
        name: str(r.nombre),
        active: Number(r.activo) !== 0,
      });
    }
    for (const r of dbMontajeAdicionales) {
      menuCatalogList.push({
        id: Number(r.id),
        kind: "montaje_adicional",
        name: str(r.nombre),
        active: Number(r.activo) !== 0,
        tipo: str(r.tipo),
      });
    }

    const suggestionsMap = new Map();
    function getOrCreateSuggestion(pfId, prepId) {
      const key = `${pfId}|${prepId}`;
      if (!suggestionsMap.has(key)) {
        suggestionsMap.set(key, {
          proteinId: String(pfId),
          preparationId: String(prepId),
          salsas: [],
          guarniciones: [],
          postres: [],
          bebidas: [],
          montajeTipos: [],
          montajeAdicionales: [],
        });
      }
      return suggestionsMap.get(key);
    }
    for (const r of sugSalsas) {
      const s = getOrCreateSuggestion(r.id_plato_fuerte, r.id_preparacion);
      s.salsas.push(Number(r.id_salsa));
    }
    for (const r of sugPostres) {
      const s = getOrCreateSuggestion(r.id_plato_fuerte, r.id_preparacion);
      s.postres.push(Number(r.id_postre));
    }
    for (const r of sugGuarniciones) {
      const s = getOrCreateSuggestion(r.id_plato_fuerte, r.id_preparacion);
      s.guarniciones.push(Number(r.id_guarnicion));
    }
    for (const r of sugBebidas) {
      const s = getOrCreateSuggestion(r.id_plato_fuerte, r.id_preparacion);
      s.bebidas.push(Number(r.id_bebida));
    }
    for (const r of sugMontajeTipos) {
      const s = getOrCreateSuggestion(r.id_plato_fuerte, r.id_preparacion);
      s.montajeTipos.push(Number(r.id_montaje_tipo));
    }
    for (const r of sugMontajeAdicionales) {
      const s = getOrCreateSuggestion(r.id_plato_fuerte, r.id_preparacion);
      s.montajeAdicionales.push(Number(r.id_adicional));
    }
    const menuSuggestionsList = Array.from(suggestionsMap.values());

    const managersByCompany = new Map();
    for (const m of encargados) {
      const companyId = str(m.id_empresa);
      if (!companyId) continue;
      if (!managersByCompany.has(companyId)) managersByCompany.set(companyId, []);
      managersByCompany.get(companyId).push({
        id: str(m.id),
        name: str(m.nombre),
        phone: str(m.telefono),
        email: str(m.correo),
        address: str(m.direccion),
      });
    }

    const state = {
      salones: salones.map((r) => str(r.nombre)).filter(Boolean),
      users: usuarios.map((u) => {
        let monthlyGoals = [];
        try {
          const parsed = JSON.parse(str(u.metas_mensuales_json) || "[]");
          if (Array.isArray(parsed)) {
            monthlyGoals = parsed
              .map((g) => ({
                month: str(g?.month),
                amount: Number(g?.amount || 0),
              }))
              .filter((g) => /^\d{4}-\d{2}$/.test(g.month) && Number.isFinite(g.amount) && g.amount > 0);
          }
        } catch (_) { }
        let goalTiers = [];
        try {
          const parsed = JSON.parse(str(u.tiers_comision_json) || "[]");
          if (Array.isArray(parsed)) {
            goalTiers = parsed
              .map((t) => ({
                name: str(t?.name || ''),
                amount: Math.max(0, Number(t?.amount || 0)),
                percentage: Math.max(0, Number(t?.percentage || 0)),
              }))
              .filter((t) => t.amount > 0);
          }
        } catch (_) { }
        return {
          id: str(u.id),
          name: str(u.nombre || u.nombre_completo),
          username: str(u.nombre_usuario),
          fullName: str(u.nombre_completo || u.nombre),
          email: str(u.correo),
          phone: str(u.telefono),
          password: str(u.contrasena),
          signatureDataUrl: str(u.firma_data_url),
          avatarDataUrl: str(u.avatar_data_url),
          active: Number(u.activo) !== 0,
          salesTargetEnabled: Number(u.influye_meta_ventas) !== 0,
          monthlyGoals,
          goalTiers,
          role: str(u.rol || 'vendedor'),
          teamId: u.equipo_id ? Number(u.equipo_id) : null,
          canAuthorizeDiscount: Number(u.puede_autorizar_descuento) !== 0,
          canUseChecklist: Number(u.puede_usar_checklist) !== 0,
        };
      }).filter((u) => u.id && (u.name || u.fullName)),
      companies: empresas.map((c) => ({
        id: str(c.id),
        name: str(c.nombre),
        owner: str(c.encargado_principal),
        email: str(c.correo),
        nit: str(c.nit) || "CF",
        businessName: str(c.razon_social) || str(c.nombre),
        billTo: str(c.razon_social) || str(c.nombre),
        eventType: str(c.tipo_evento) || "Social",
        address: str(c.direccion),
        phone: str(c.telefono),
        notes: str(c.notas || c.notes),
        managers: managersByCompany.get(str(c.id)) || [],
      })),
      services: dbServicesList,
      quickTemplates: dbPlantillasList,
      quoteServiceTemplates: dbPlantillasList,
      contractTemplates: [],
      disabledCompanies: [],
      disabledServices: [],
      disabledManagers: [],
      disabledSalones: [],
      globalMonthlyGoals: [],
      checklistTemplates: [],
      checklistTemplateItems: [],
      checklistTemplateSections: ["General"],
      menuMontajeSections: ["General"],
      menuMontajeBebidas: (Array.isArray(bebidasCatalog) ? bebidasCatalog : []).map((b) => ({
        id: str(b.id),
        nombre: str(b.nombre),
        activo: Number(b.activo) !== 0,
      })),
      menuCatalog: menuCatalogList,
      menuSuggestions: menuSuggestionsList,
      eventChecklists: {},
      occupancyWeeklyOps: {},
      salonCapacities: {},
      changeHistory: {},
      reminders: {},
      events: (() => {
        const advancesByBaseEvent = new Map();
        for (const a of dbAnticipos) {
          const eid = str(a.id_evento);
          if (!eid) continue;
          const baseId = eid.replace(/_(s|slot)\d+_\d{6,}$/, '');
          if (!advancesByBaseEvent.has(baseId)) advancesByBaseEvent.set(baseId, []);
          advancesByBaseEvent.get(baseId).push({
            id: str(a.id),
            amount: Number(a.monto),
            paymentType: str(a.tipo_pago),
            date: toIsoDate(a.fecha_anticipo),
            voucherNumber: str(a.numero_boleta || ""),
            description: str(a.descripcion || ""),
            evidenceDataUrl: Number(a.tiene_evidencia) !== 0 ? `/api/anticipos/${a.id}/evidencia` : "",
            evidenceName: str(a.nombre_evidencia || ""),
            evidenceType: str(a.tipo_evidencia || ""),
            createdAt: str(a.creado_en_iso || ""),
            createdByUserId: str(a.id_usuario_creador || ""),
            createdByName: str(a.nombre_usuario_creador || ""),
          });
        }

        const exchangeRateRow = appStateRows.find((r) => str(r.clave) === "exchangeRate");
        let activeExchangeRate = 7.75;
        try {
          if (exchangeRateRow?.valor_json) {
            const parsedRate = Number(JSON.parse(exchangeRateRow.valor_json));
            if (Number.isFinite(parsedRate) && parsedRate > 0) activeExchangeRate = parsedRate;
          }
        } catch (_) {}

        function resolveRateForEvent(evDateStr) {
          if (!dbExchangeRateHistory.length) return { rate: activeExchangeRate, effectiveDate: null };
          const d = String(evDateStr || "").trim().slice(0, 10);
          if (!d) {
            const last = dbExchangeRateHistory[dbExchangeRateHistory.length - 1];
            return { rate: last.tasa, effectiveDate: last.fechaVigencia };
          }
          let match = null;
          for (const row of dbExchangeRateHistory) {
            if (row.fechaVigencia <= d) {
              match = row;
            } else {
              break;
            }
          }
          if (!match) match = dbExchangeRateHistory[0];
          return { rate: match.tasa, effectiveDate: match.fechaVigencia };
        }

        // Pre-indexar cotizaciones con items por evento base y grupo para herencia automática
        const quotesByBaseEvent = new Map();
        for (const ev of eventos) {
          if (ev.cotizacion_json) {
            try {
              const parsed = JSON.parse(ev.cotizacion_json);
              if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
                const bId = str(ev.id).replace(/_(s|slot)\d+.*$/, '');
                const gId = str(ev.id_grupo || '').trim();
                if (bId && !quotesByBaseEvent.has(bId)) quotesByBaseEvent.set(bId, parsed);
                if (gId && !quotesByBaseEvent.has(gId)) quotesByBaseEvent.set(gId, parsed);
              }
            } catch (_) {}
          }
        }

        return eventos.map((e) => {
          let quote = null;
          if (e.cotizacion_json) {
            try {
              quote = JSON.parse(e.cotizacion_json);
            } catch (_) {
              quote = null;
            }
          }
          const baseId = str(e.id).replace(/_(s|slot)\d+.*$/, '');
          const groupId = str(e.id_grupo || '').trim();
          const hasOwnItems = quote && Array.isArray(quote.items) && quote.items.length > 0;
          if (!hasOwnItems) {
            const inherited = quotesByBaseEvent.get(baseId) || (groupId ? quotesByBaseEvent.get(groupId) : null);
            if (inherited) {
              quote = JSON.parse(JSON.stringify(inherited));
            }
          }
          const tableAdvances = advancesByBaseEvent.get(baseId);
          if (!quote || typeof quote !== "object") quote = {};
          const advancesMap = new Map();
          if (Array.isArray(quote.advances)) {
            for (const adv of quote.advances) {
              if (adv && adv.id) advancesMap.set(str(adv.id), adv);
            }
          }
          if (tableAdvances && tableAdvances.length > 0) {
            for (const adv of tableAdvances) {
              if (adv && adv.id) advancesMap.set(str(adv.id), adv);
            }
          }
          quote.advances = Array.from(advancesMap.values());
          const eventDateForRate = toIsoDate(e.fecha_inicio_reserva) || toIsoDate(e.fecha_evento) || toIsoDate(e.fecha_fin_reserva) || "";
          const resolvedRate = resolveRateForEvent(eventDateForRate);
          if (quote && typeof quote === "object") {
            normalizeQuoteFinancials(quote, resolvedRate);
          }
          return {
            id: str(e.id),
            groupId: e.id_grupo ? str(e.id_grupo) : null,
            name: str(e.nombre),
            salon: str(e.nombre_salon),
            mainSalon: str(e.salon_principal || e.nombre_salon || ''),
            date: toIsoDate(e.fecha_evento),
            eventDateStart: toIsoDate(e.fecha_inicio_reserva) || toIsoDate(e.fecha_evento),
            eventDateEnd: toIsoDate(e.fecha_fin_reserva) || toIsoDate(e.fecha_inicio_reserva) || toIsoDate(e.fecha_evento),
            endDate: toIsoDate(e.fecha_fin_reserva) || toIsoDate(e.fecha_inicio_reserva) || toIsoDate(e.fecha_evento),
            status: str(e.estado),
            startTime: toHHmm(e.hora_inicio),
            endTime: toHHmm(e.hora_fin),
            userId: str(e.id_usuario),
            pax: e.pax === null || e.pax === undefined ? null : Number(e.pax),
            paxCompartido: Number(e.pax_compartido) === 2 ? 'principal' : (Number(e.pax_compartido) === 1),
            paxTipo: Number(e.pax_compartido) === 2 ? 'principal' : (Number(e.pax_compartido) === 1 ? 'compartido' : 'no_compartido'),
            pax_compartido: Number(e.pax_compartido),
            slotPax: e.slot_pax === null || e.slot_pax === undefined ? null : Number(e.slot_pax),
            notes: str(e.notas || e.notes),
            quote,
          };
        });
      })(),
    };

    for (const row of historial) {
      const key = str(row.clave_evento);
      if (!key) continue;
      if (!Array.isArray(state.changeHistory[key])) state.changeHistory[key] = [];
      state.changeHistory[key].push({
        at: str(row.cambiado_en_iso) || new Date().toISOString(),
        actorUserId: str(row.id_usuario_actor),
        actorName: str(row.nombre_actor) || "Sistema",
        change: str(row.cambio_texto),
      });
    }

    const contractTemplatesRow = appStateRows.find((r) => str(r.clave) === "contractTemplates");
    if (!state.quickTemplates || state.quickTemplates.length === 0) {
      const quickTemplatesRow = appStateRows.find((r) => str(r.clave) === "quickTemplates");
      if (quickTemplatesRow?.valor_json) {
        try {
          const parsed = JSON.parse(quickTemplatesRow.valor_json);
          state.quickTemplates = Array.isArray(parsed) ? parsed : [];
        } catch (_) {
          state.quickTemplates = [];
        }
      }
    }
    if (!state.quoteServiceTemplates || state.quoteServiceTemplates.length === 0) {
      const quoteServiceTemplatesRow = appStateRows.find((r) => str(r.clave) === "quoteServiceTemplates");
      if (quoteServiceTemplatesRow?.valor_json) {
        try {
          const parsed = JSON.parse(quoteServiceTemplatesRow.valor_json);
          state.quoteServiceTemplates = Array.isArray(parsed) ? parsed : [];
        } catch (_) {
          state.quoteServiceTemplates = [];
        }
      }
    }
    if ((!state.quoteServiceTemplates || state.quoteServiceTemplates.length === 0) && state.quickTemplates?.length > 0) {
      state.quoteServiceTemplates = state.quickTemplates;
    }
    if ((!state.quickTemplates || state.quickTemplates.length === 0) && state.quoteServiceTemplates?.length > 0) {
      state.quickTemplates = state.quoteServiceTemplates;
    }
    if (contractTemplatesRow?.valor_json) {
      try {
        const parsed = JSON.parse(contractTemplatesRow.valor_json);
        state.contractTemplates = Array.isArray(parsed) ? parsed : [];
      } catch (_) {
        state.contractTemplates = [];
      }
    }
    if (!state.contractTemplates.length) {
      state.contractTemplates = [
        { id: 'ctpl_jardines', name: 'Jardines', filename: 'Jardines.html', headerImage: 'Encabezadojdl.png', footerImage: '' },
        { id: 'ctpl_servihosp', name: 'ServiHosp', filename: 'ServiHosp.html', headerImage: 'EncabezadoServ.jpg', footerImage: 'piedepaginajdl.png' },
      ];
    }
    const disabledCompaniesRow = appStateRows.find((r) => str(r.clave) === "disabledCompanies");
    const disabledServicesRow = appStateRows.find((r) => str(r.clave) === "disabledServices");
    const disabledManagersRow = appStateRows.find((r) => str(r.clave) === "disabledManagers");
    const disabledSalonesRow = appStateRows.find((r) => str(r.clave) === "disabledSalones");
    const globalMonthlyGoalsRow = appStateRows.find((r) => str(r.clave) === "globalMonthlyGoals");
    const checklistTemplatesRow = appStateRows.find((r) => str(r.clave) === "checklistTemplates");
    const checklistTemplateItemsRow = appStateRows.find((r) => str(r.clave) === "checklistTemplateItems");
    const checklistTemplateSectionsRow = appStateRows.find((r) => str(r.clave) === "checklistTemplateSections");
    const menuMontajeSectionsRow = appStateRows.find((r) => str(r.clave) === "menuMontajeSections");
    const menuMontajeBebidasRow = appStateRows.find((r) => str(r.clave) === "menuMontajeBebidas");
    const eventChecklistsRow = appStateRows.find((r) => str(r.clave) === "eventChecklists");
    const occupancyWeeklyOpsRow = appStateRows.find((r) => str(r.clave) === "occupancyWeeklyOps");
    const salonCapacitiesRow = appStateRows.find((r) => str(r.clave) === "salonCapacities");
    const salonOccupancyEnabledRow = appStateRows.find((r) => str(r.clave) === "salonOccupancyEnabled");
    const salonConflictDisabledRow = appStateRows.find((r) => str(r.clave) === "salonConflictDisabled");

    const parseArray = (row) => {
      if (!row?.valor_json) return [];
      try {
        const parsed = JSON.parse(row.valor_json);
        return Array.isArray(parsed) ? parsed.map((x) => str(x)).filter(Boolean) : [];
      } catch (_) {
        return [];
      }
    };
    state.disabledCompanies = parseArray(disabledCompaniesRow);
    state.disabledServices = parseArray(disabledServicesRow);
    state.disabledManagers = parseArray(disabledManagersRow);
    state.disabledSalones = parseArray(disabledSalonesRow);
    try {
      const parsed = JSON.parse(str(globalMonthlyGoalsRow?.valor_json) || "[]");
      state.globalMonthlyGoals = Array.isArray(parsed)
        ? parsed
          .map((g) => ({
            month: str(g?.month),
            amount: Math.max(0, Number(g?.amount || 0)),
            active: g?.active === false ? false : true,
          }))
          .filter((g) => /^\d{4}-\d{2}$/.test(g.month))
          .sort((a, b) => a.month.localeCompare(b.month))
        : [];
    } catch (_) {
      state.globalMonthlyGoals = [];
    }
    try {
      const parsed = JSON.parse(str(checklistTemplatesRow?.valor_json) || "[]");
      state.checklistTemplates = Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      state.checklistTemplates = [];
    }
    try {
      const parsed = JSON.parse(str(checklistTemplateItemsRow?.valor_json) || "[]");
      state.checklistTemplateItems = Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      state.checklistTemplateItems = [];
    }
    try {
      const parsed = JSON.parse(str(checklistTemplateSectionsRow?.valor_json) || '["General"]');
      state.checklistTemplateSections = Array.isArray(parsed)
        ? parsed.map((s) => str(s)).filter(Boolean)
        : ["General"];
      if (!state.checklistTemplateSections.length) state.checklistTemplateSections = ["General"];
    } catch (_) {
      state.checklistTemplateSections = ["General"];
    }
    try {
      const parsed = JSON.parse(str(menuMontajeSectionsRow?.valor_json) || '["General"]');
      state.menuMontajeSections = Array.isArray(parsed)
        ? parsed.map((s) => str(s)).filter(Boolean)
        : ["General"];
      if (!state.menuMontajeSections.length) state.menuMontajeSections = ["General"];
    } catch (_) {
      state.menuMontajeSections = ["General"];
    }
    if (!Array.isArray(state.menuMontajeBebidas) || !state.menuMontajeBebidas.length) {
      try {
        const parsed = JSON.parse(str(menuMontajeBebidasRow?.valor_json) || "[]");
        state.menuMontajeBebidas = Array.isArray(parsed)
          ? parsed
            .map((b) => ({
              id: str(b?.id),
              nombre: str(b?.nombre || b?.name),
              activo: b?.activo === false ? false : true,
            }))
            .filter((b) => b.id && b.nombre)
          : [];
      } catch (_) {
        state.menuMontajeBebidas = [];
      }
    }
    try {
      const chRows = await conn.query("SELECT id_evento, checklist_json FROM checklists_evento");
      if (chRows && chRows.length > 0) {
        const map = {};
        for (const r of chRows) {
          try {
            map[r.id_evento] = typeof r.checklist_json === 'string' ? JSON.parse(r.checklist_json) : r.checklist_json;
          } catch (_) {}
        }
        state.eventChecklists = map;
      } else {
        const parsed = JSON.parse(str(eventChecklistsRow?.valor_json) || "{}");
        state.eventChecklists = (parsed && typeof parsed === "object") ? parsed : {};
      }
    } catch (_) {
      state.eventChecklists = {};
    }
    try {
      const parsed = JSON.parse(str(occupancyWeeklyOpsRow?.valor_json) || "{}");
      state.occupancyWeeklyOps = (parsed && typeof parsed === "object") ? parsed : {};
    } catch (_) {
      state.occupancyWeeklyOps = {};
    }
    try {
      const parsed = JSON.parse(str(salonCapacitiesRow?.valor_json) || "{}");
      state.salonCapacities = (parsed && typeof parsed === "object") ? parsed : {};
    } catch (_) {
      state.salonCapacities = {};
    }
    try {
      const parsed = JSON.parse(str(salonOccupancyEnabledRow?.valor_json) || "[]");
      state.salonOccupancyEnabled = Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      state.salonOccupancyEnabled = [];
    }
    try {
      const parsed = JSON.parse(str(salonConflictDisabledRow?.valor_json) || "[]");
      state.salonConflictDisabled = Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      state.salonConflictDisabled = [];
    }

    if (dbServiceCategories && dbServiceCategories.length > 0) {
      state.serviceCategories = dbServiceCategories;
    } else {
      const serviceCategoriesRow = appStateRows.find((r) => str(r.clave) === "serviceCategories");
      try {
        const parsed = JSON.parse(str(serviceCategoriesRow?.valor_json) || "[]");
        state.serviceCategories = Array.isArray(parsed) ? parsed : [];
      } catch (_) {
        state.serviceCategories = [];
      }
    }

    const exchangeRateRow = appStateRows.find((r) => str(r.clave) === "exchangeRate");
    try {
      state.exchangeRate = exchangeRateRow?.valor_json ? Number(JSON.parse(exchangeRateRow.valor_json)) : 7.75;
    } catch (_) {
      state.exchangeRate = 7.75;
    }
    state.exchangeRateHistory = dbExchangeRateHistory;

    const appointmentReminderOffsetRow = appStateRows.find((r) => str(r.clave) === "appointmentReminderOffset");
    try {
      state.appointmentReminderOffset = appointmentReminderOffsetRow?.valor_json ? Number(JSON.parse(appointmentReminderOffsetRow.valor_json)) : 0;
    } catch (_) {
      state.appointmentReminderOffset = 0;
    }

    const pastEventEditGraceDaysRow = appStateRows.find((r) => str(r.clave) === "pastEventEditGraceDays");
    try {
      state.pastEventEditGraceDays = pastEventEditGraceDaysRow?.valor_json ? Number(JSON.parse(pastEventEditGraceDaysRow.valor_json)) : 0;
    } catch (_) {
      state.pastEventEditGraceDays = 0;
    }

    const maintenanceModeRow = appStateRows.find((r) => str(r.clave) === "maintenanceMode");
    try {
      state.maintenanceMode = maintenanceModeRow?.valor_json ? Boolean(JSON.parse(maintenanceModeRow.valor_json)) : false;
    } catch (_) {
      state.maintenanceMode = false;
    }

    const informeTiemposOrdenRow = appStateRows.find((r) => str(r.clave) === "informe_tiempos_orden");
    try {
      state.informe_tiempos_orden = informeTiemposOrdenRow?.valor_json ? JSON.parse(informeTiemposOrdenRow.valor_json) : null;
    } catch (_) {
      state.informe_tiempos_orden = null;
    }

    const informeTiposMontajeRow = appStateRows.find((r) => str(r.clave) === "informe_tipos_montaje");
    try {
      state.informe_tipos_montaje = informeTiposMontajeRow?.valor_json ? JSON.parse(informeTiposMontajeRow.valor_json) : null;
    } catch (_) {
      state.informe_tipos_montaje = null;
    }

    for (const row of recordatorios) {
      const key = str(row.clave_evento);
      if (!key) continue;
      if (!Array.isArray(state.reminders[key])) state.reminders[key] = [];
      state.reminders[key].push({
        id: str(row.id),
        date: toIsoDate(row.fecha_recordatorio),
        time: toHHmm(row.hora_recordatorio),
        channel: str(row.medio),
        notes: str(row.notas),
        createdAt: str(row.creado_en_iso) || new Date().toISOString(),
        createdByUserId: str(row.id_usuario_creador),
        finalizado: !!row.finalizado,
      });
    }

    // Cargar solicitudes de autorización de descuento
    try {
      const solicitudes = await conn.query(
        `SELECT * FROM solicitudes_autorizacion ORDER BY fecha_solicitud DESC LIMIT 200`
      );
      state.discountAuthRequests = solicitudes.map(r => ({
        id: Number(r.id),
        eventoId: str(r.evento_id),
        cotizacionId: str(r.cotizacion_id),
        solicitanteId: str(r.solicitante_id),
        autorizadorId: str(r.autorizador_id),
        tipoDescuento: str(r.tipo_descuento),
        valorDescuento: Number(r.valor_descuento),
        montoDescuento: Number(r.monto_descuento),
        estado: str(r.estado),
        eventoNombre: str(r.evento_nombre),
        eventoCliente: str(r.evento_cliente),
        eventoFecha: str(r.evento_fecha),
        eventoSalon: str(r.evento_salon),
        eventoTotal: Number(r.evento_total),
        respuestaMotivo: r.respuesta_motivo || null,
        fechaSolicitud: r.fecha_solicitud,
        fechaRespuesta: r.fecha_respuesta,
      }));
    } catch (_) {
      state.discountAuthRequests = [];
    }

    return { state, updatedAt: new Date().toISOString() };
  } finally {
    if (conn) conn.release();
  }
}

async function readSalonesFromTables() {
  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query("SELECT nombre FROM salones ORDER BY id");
    return rows.map((r) => str(r.nombre)).filter(Boolean);
  } finally {
    if (conn) conn.release();
  }
}

async function readCategoriasServicioFromTables() {
  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query("SELECT id, nombre, activo FROM categorias_servicio ORDER BY id");
    return rows.map((r) => ({ id: Number(r.id), nombre: str(r.nombre).trim(), activo: Number(r.activo) !== 0 }));
  } finally {
    if (conn) conn.release();
  }
}

async function readSubcategoriasServicioFromTables(categoriaId = null) {
  let conn;
  try {
    conn = await pool.getConnection();
    let rows;
    if (categoriaId) {
      rows = await conn.query("SELECT id, id_categoria, nombre, activo FROM subcategorias_servicio WHERE id_categoria = ? ORDER BY id", [Number(categoriaId)]);
    } else {
      rows = await conn.query("SELECT id, id_categoria, nombre, activo FROM subcategorias_servicio ORDER BY id_categoria, id");
    }
    return rows.map((r) => ({ id: Number(r.id), id_categoria: Number(r.id_categoria), nombre: str(r.nombre).trim(), activo: Number(r.activo) !== 0 }));
  } finally {
    if (conn) conn.release();
  }
}

async function emitServerChange(entity, action, data) {
  if (io) {
    io.emit('entity:changed', { entity, action, data, timestamp: new Date().toISOString() });
  }
}

/**
 * Detecta eventos que pasaron a `estado = 'Seguimiento'` entre el estado previo
 * y el nuevo, y limpia las notificaciones de tipo `posible_venta` ligadas a
 * esos eventos. Emite un evento de socket por cada limpieza.
 *
 * Implementa la lógica de "persistencia hasta Seguimiento" del plan: la notif
 * permanece visible hasta que la reserva tenga Seguimiento, y desaparece en
 * cuanto eso ocurre.
 *
 * Idempotente: si no hay nada que limpiar, no hace nada.
 */
async function cleanupNotificacionesPorSeguimiento(oldState, newState) {
  if (!oldState || !newState) return;
  const oldEvents = Array.isArray(oldState.events) ? oldState.events : [];
  const newEvents = Array.isArray(newState.events) ? newState.events : [];

  // Indexar por id para O(1) lookup.
  const oldById = new Map();
  for (const e of oldEvents) {
    if (e && e.id != null) oldById.set(String(e.id), e);
  }

  // Recoger eventos que pasaron a Seguimiento en este guardado.
  // Cada "reserva" puede tener varios slots; los ids de los slots comparten
  // `groupId`. La notificación de posible_venta apunta al base id del grupo
  // (posibles_ventas.evento_id), así que deduplicamos por base id.
  const baseIdsToSeg = new Set();
  const sampleSlotIdByBaseId = new Map();
  for (const e of newEvents) {
    if (!e || e.id == null) continue;
    if (String(e.status || '').trim() !== 'Seguimiento') continue;
    const oldE = oldById.get(String(e.id));
    if (oldE && String(oldE.status || '').trim() === 'Seguimiento') continue; // ya estaba en Seguimiento
    const rawId = String(e.id);
    const baseId = rawId.replace(/_(s|slot)\d+_\d{6,}$/, '') || rawId;
    baseIdsToSeg.add(baseId);
    if (!sampleSlotIdByBaseId.has(baseId)) sampleSlotIdByBaseId.set(baseId, rawId);
  }

  if (baseIdsToSeg.size === 0) return;

  let conn;
  try {
    conn = await pool.getConnection();
    let totalDeleted = 0;
    for (const baseId of baseIdsToSeg) {
      // Borrar las notifs de posible_venta cuyo idocupacion apunte a un
      // posible_venta cuyo evento_id matchee el id (o el base id) de este
      // grupo de slots. El OR cubre los formatos: el lead guarda el id
      // base o el id de un slot concreto; los eventos tienen ids con sufijo.
      const [result] = await conn.query(
        `DELETE n
           FROM notificaciones n
           INNER JOIN posibles_ventas pv ON pv.id = n.idocupacion
          WHERE n.tipo = 'posible_venta'
            AND pv.evento_id IS NOT NULL
            AND (
              pv.evento_id = ?
              OR pv.evento_id = SUBSTRING_INDEX(?, '_s', 1)
              OR SUBSTRING_INDEX(pv.evento_id, '_s', 1) = ?
              OR SUBSTRING_INDEX(pv.evento_id, '_s', 1) = SUBSTRING_INDEX(?, '_s', 1)
            )`,
        [baseId, baseId, baseId, baseId]
      );
      // Sincronizar fecha de seguimiento en posibles_ventas
      await conn.query(
        `UPDATE posibles_ventas
            SET primer_seguimiento_en = COALESCE(primer_seguimiento_en, CURRENT_TIMESTAMP),
                ultimo_seguimiento_en = CURRENT_TIMESTAMP
          WHERE evento_id IS NOT NULL
            AND (
              evento_id = ?
              OR evento_id = SUBSTRING_INDEX(?, '_s', 1)
              OR SUBSTRING_INDEX(evento_id, '_s', 1) = ?
              OR SUBSTRING_INDEX(evento_id, '_s', 1) = SUBSTRING_INDEX(?, '_s', 1)
            )`,
        [baseId, baseId, baseId, baseId]
      ).catch(() => {});
      if (result.affectedRows > 0) {
        totalDeleted += result.affectedRows;
        if (io) {
          // Notificar a los clientes para que refresquen su campana/drawer.
          // entity === 'evento_status' para que el frontend (NotificationBell
          // y Sidebar) pueda recargar la lista de notificaciones.
          const slotId = sampleSlotIdByBaseId.get(baseId) || baseId;
          io.emit('entity:changed', {
            entity: 'evento_status',
            action: 'updated',
            data: { id: slotId, estado: 'Seguimiento' },
            timestamp: new Date().toISOString(),
          });
        }
      }
    }
    if (totalDeleted > 0) {
      console.log(`[${new Date().toLocaleTimeString()}] 🧹 ${totalDeleted} notificación(es) de "posible_venta" eliminada(s) por paso a Seguimiento.`);
    }
  } catch (err) {
    // No fallamos la operación principal por esta limpieza; el filtro del
    // GET de notificaciones las ocultará igual en la próxima recarga.
    console.warn('⚠️ No se pudo limpiar notificaciones de posible_venta por Seguimiento:', err.message || err);
  } finally {
    if (conn) conn.release();
  }
}

async function createCategoriaServicioInTable(nombre) {
  let conn;
  try {
    conn = await pool.getConnection();
    const result = await conn.query("INSERT INTO categorias_servicio (nombre) VALUES (?)", [str(nombre).trim() || "Sin nombre"]);
    emitServerChange('categoria_servicio', 'created', { id: Number(result.insertId) });
    return { id: Number(result.insertId), nombre: str(nombre).trim(), activo: true };
  } finally {
    if (conn) conn.release();
  }
}

async function updateCategoriaServicioInTable(id, nombre) {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.query("UPDATE categorias_servicio SET nombre = ? WHERE id = ?", [str(nombre).trim() || "Sin nombre", Number(id)]);
    emitServerChange('categoria_servicio', 'updated', { id: Number(id) });
    return { id: Number(id), nombre: str(nombre).trim() };
  } finally {
    if (conn) conn.release();
  }
}

async function createSubcategoriaServicioInTable(idCategoria, nombre) {
  let conn;
  try {
    conn = await pool.getConnection();
    const result = await conn.query("INSERT INTO subcategorias_servicio (id_categoria, nombre) VALUES (?, ?)", [Number(idCategoria), str(nombre).trim() || "Sin nombre"]);
    emitServerChange('subcategoria_servicio', 'created', { id: Number(result.insertId), id_categoria: Number(idCategoria) });
    return { id: Number(result.insertId), id_categoria: Number(idCategoria), nombre: str(nombre).trim(), activo: true };
  } finally {
    if (conn) conn.release();
  }
}

async function updateSubcategoriaServicioInTable(id, idCategoria, nombre) {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.query("UPDATE subcategorias_servicio SET id_categoria = ?, nombre = ? WHERE id = ?", [Number(idCategoria), str(nombre).trim() || "Sin nombre", Number(id)]);
    emitServerChange('subcategoria_servicio', 'updated', { id: Number(id) });
    return { id: Number(id), id_categoria: Number(idCategoria), nombre: str(nombre).trim() };
  } finally {
    if (conn) conn.release();
  }
}

async function setCategoriaServicioActivoInTable(id, activo) {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.query("UPDATE categorias_servicio SET activo = ? WHERE id = ?", [activo ? 1 : 0, Number(id)]);
    emitServerChange('categoria_servicio', 'updated', { id: Number(id) });
    return { id: Number(id), activo: !!activo };
  } finally {
    if (conn) conn.release();
  }
}

async function setSubcategoriaServicioActivoInTable(id, activo) {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.query("UPDATE subcategorias_servicio SET activo = ? WHERE id = ?", [activo ? 1 : 0, Number(id)]);
    emitServerChange('subcategoria_servicio', 'updated', { id: Number(id) });
    return { id: Number(id), activo: !!activo };
  } finally {
    if (conn) conn.release();
  }
}

async function deleteCategoriaServicioFromTable(id) {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.query("DELETE FROM categorias_servicio WHERE id = ?", [Number(id)]);
    emitServerChange('categoria_servicio', 'deleted', { id: Number(id) });
    return { deleted: true };
  } finally {
    if (conn) conn.release();
  }
}

async function deleteSubcategoriaServicioFromTable(id) {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.query("DELETE FROM subcategorias_servicio WHERE id = ?", [Number(id)]);
    emitServerChange('subcategoria_servicio', 'deleted', { id: Number(id) });
    return { deleted: true };
  } finally {
    if (conn) conn.release();
  }
}

// ==================== SERVICE CRUD HELPERS ====================

async function readServiciosFromTables() {
  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query(
      "SELECT s.id, s.nombre, s.precio, s.descripcion, s.id_categoria, s.id_subcategoria, s.modo_cantidad, s.activo, c.nombre AS cat_nombre, sc.nombre AS sub_nombre FROM servicios s LEFT JOIN categorias_servicio c ON c.id = s.id_categoria LEFT JOIN subcategorias_servicio sc ON sc.id = s.id_subcategoria ORDER BY s.id"
    );
    return rows.map((r) => ({
      id: str(r.id),
      name: str(r.nombre).trim(),
      price: Number(r.precio || 0),
      description: str(r.descripcion || "").trim(),
      category: str(r.cat_nombre || "").trim() || "General",
      subcategory: str(r.sub_nombre || "").trim(),
      quantityMode: str(r.modo_cantidad || "MANUAL").trim(),
      id_categoria: r.id_categoria ? Number(r.id_categoria) : null,
      id_subcategoria: r.id_subcategoria ? Number(r.id_subcategoria) : null,
      active: Number(r.activo) !== 0,
    }));
  } finally {
    if (conn) conn.release();
  }
}

async function resolveCategoryAndSubcategoryIds(conn, catName, subName, explicitCatId = null, explicitSubId = null) {
  let catId = explicitCatId ? Number(explicitCatId) : null;
  let subId = explicitSubId ? Number(explicitSubId) : null;

  const cleanCat = str(catName || "").trim();
  if (!catId && cleanCat) {
    const existingCat = await conn.query(
      "SELECT id FROM categorias_servicio WHERE LOWER(TRIM(nombre)) = LOWER(TRIM(?)) LIMIT 1",
      [cleanCat]
    );
    if (existingCat.length > 0) {
      catId = Number(existingCat[0].id);
    } else {
      const catRes = await conn.query(
        "INSERT INTO categorias_servicio (nombre, activo) VALUES (?, 1)",
        [cleanCat]
      );
      catId = Number(catRes.insertId);
      emitServerChange('categoria_servicio', 'created', { id: catId, nombre: cleanCat });
    }
  }

  const cleanSub = str(subName || "").trim();
  if (!subId && cleanSub && catId) {
    const existingSub = await conn.query(
      "SELECT id FROM subcategorias_servicio WHERE id_categoria = ? AND LOWER(TRIM(nombre)) = LOWER(TRIM(?)) LIMIT 1",
      [catId, cleanSub]
    );
    if (existingSub.length > 0) {
      subId = Number(existingSub[0].id);
    } else {
      const subRes = await conn.query(
        "INSERT INTO subcategorias_servicio (id_categoria, nombre, activo) VALUES (?, ?, 1)",
        [catId, cleanSub]
      );
      subId = Number(subRes.insertId);
      emitServerChange('subcategoria_servicio', 'created', { id: subId, id_categoria: catId, nombre: cleanSub });
    }
  }

  return { catId, subId };
}

async function createServicioInTable(svc) {
  let conn;
  try {
    conn = await pool.getConnection();
    const svcId = str(svc.id).trim() || ("svc_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7));
    const { catId, subId } = await resolveCategoryAndSubcategoryIds(
      conn,
      svc.category,
      svc.subcategory,
      svc.id_categoria,
      svc.id_subcategoria
    );
    await conn.query(
      "INSERT INTO servicios (id, nombre, precio, descripcion, id_categoria, id_subcategoria, modo_cantidad, activo) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [
        svcId,
        str(svc.name || "Sin nombre").trim(),
        Number(svc.price || 0),
        str(svc.description || "").trim() || null,
        catId,
        subId,
        String(svc.quantityMode || "MANUAL").trim(),
        svc.active !== false ? 1 : 0,
      ]
    );
    emitServerChange('servicio', 'created', { id: svcId });
    return {
      id: svcId,
      name: str(svc.name || "Sin nombre").trim(),
      price: Number(svc.price || 0),
      description: str(svc.description || "").trim(),
      category: str(svc.category || "General").trim(),
      subcategory: str(svc.subcategory || "").trim(),
      quantityMode: String(svc.quantityMode || "MANUAL").trim(),
      id_categoria: catId,
      id_subcategoria: subId,
      active: svc.active !== false,
    };
  } finally {
    if (conn) conn.release();
  }
}

async function updateServicioInTable(svc) {
  let conn;
  try {
    conn = await pool.getConnection();
    const svcId = str(svc.id).trim();
    if (!svcId) {
      throw new Error("ID de servicio requerido para actualizar");
    }
    const existing = await conn.query("SELECT id FROM servicios WHERE id = ?", [svcId]);
    if (existing.length === 0) {
      return await createServicioInTable(svc);
    }
    const { catId, subId } = await resolveCategoryAndSubcategoryIds(
      conn,
      svc.category,
      svc.subcategory,
      svc.id_categoria,
      svc.id_subcategoria
    );
    await conn.query(
      "UPDATE servicios SET nombre = ?, precio = ?, descripcion = ?, id_categoria = ?, id_subcategoria = ?, modo_cantidad = ?, activo = ? WHERE id = ?",
      [
        str(svc.name || "Sin nombre").trim(),
        Number(svc.price || 0),
        str(svc.description || "").trim() || null,
        catId,
        subId,
        String(svc.quantityMode || "MANUAL").trim(),
        svc.active !== false ? 1 : 0,
        svcId,
      ]
    );

    // Sincronizar en plantillas_cotizacion_items y actualizar caché de plantillas
    try {
      await conn.query(
        `UPDATE plantillas_cotizacion_items
         SET nombre_servicio = ?, modo_cantidad = ?
         WHERE id_servicio = ?`,
        [
          str(svc.name || "Sin nombre").trim(),
          String(svc.quantityMode || "MANUAL").trim(),
          svcId
        ]
      );
      const allTemplates = await readPlantillasFromTables(conn);
      await conn.query(
        `INSERT INTO app_state_kv (clave, valor_json) VALUES ('quickTemplates', ?), ('quoteServiceTemplates', ?)
         ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
        [JSON.stringify(allTemplates), JSON.stringify(allTemplates)]
      ).catch(() => null);
    } catch (_) {}

    emitServerChange('servicio', 'updated', { id: svcId });
    emitServerChange('plantilla', 'updated', { serviceId: svcId });
    return {
      id: svcId,
      name: str(svc.name || "Sin nombre").trim(),
      price: Number(svc.price || 0),
      description: str(svc.description || "").trim(),
      category: str(svc.category || "General").trim(),
      subcategory: str(svc.subcategory || "").trim(),
      quantityMode: String(svc.quantityMode || "MANUAL").trim(),
      id_categoria: catId,
      id_subcategoria: subId,
      active: svc.active !== false,
    };
  } finally {
    if (conn) conn.release();
  }
}

async function deleteServicioFromTable(id) {
  let conn;
  try {
    conn = await pool.getConnection();
    const svcId = str(id).trim();
    await conn.query("DELETE FROM servicios WHERE id = ?", [svcId]);
    try {
      const allTemplates = await readPlantillasFromTables(conn);
      await conn.query(
        `INSERT INTO app_state_kv (clave, valor_json) VALUES ('quickTemplates', ?), ('quoteServiceTemplates', ?)
         ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
        [JSON.stringify(allTemplates), JSON.stringify(allTemplates)]
      ).catch(() => null);
    } catch (_) {}
    emitServerChange('servicio', 'deleted', { id: svcId });
    emitServerChange('plantilla', 'updated', { deletedServiceId: svcId });
    return { deleted: true };
  } finally {
    if (conn) conn.release();
  }
}

async function recoverServiceCatalogFromServices(options = {}) {
  return { updated: 0, categoriesCreated: 0 };
}

async function readSimpleMenuCatalog(kind) {
  return [];
}

async function createSimpleMenuCatalog(kind, nombre, extras = {}) {
  return;
}

async function readPreparacionesByPlato(idPlatoFuerte) {
  return [];
}

async function createPreparacionForPlato(idPlatoFuerte, nombre) {
  return;
}

async function updateSimpleMenuCatalog(kind, id, changes = {}) {
  return;
}

async function updatePreparacionById(id, changes = {}) {
  return;
}

async function readMenuSuggestionLinks({ idPlatoFuerte, idPreparacion }) {
  return {
    salsaIds: [],
    postreIds: [],
    guarnicionIds: [],
    bebidaIds: [],
    montajeTipoIds: [],
    montajeAdicionalIds: []
  };
}

async function saveMenuSuggestionLinks({ idPlatoFuerte, idPreparacion, salsaIds, postreIds, guarnicionIds, bebidaIds, montajeTipoIds, montajeAdicionalIds }) {
  return;
}

async function readLoginUsers() {
  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query(
      `
        SELECT id, nombre, nombre_usuario, nombre_completo, avatar_data_url, firma_data_url, rol, puede_autorizar_descuento, puede_usar_checklist
        FROM usuarios
        WHERE activo = 1
        ORDER BY nombre_completo, nombre_usuario, nombre
      `
    );
    return rows
      .map((r) => ({
        id: str(r.id),
        name: str(r.nombre),
        fullName: str(r.nombre_completo) || str(r.nombre),
        username: str(r.nombre_usuario),
        avatarDataUrl: str(r.avatar_data_url),
        signatureDataUrl: str(r.firma_data_url),
        role: str(r.rol || 'vendedor'),
        canAuthorizeDiscount: Number(r.puede_autorizar_descuento) !== 0,
        canUseChecklist: Number(r.puede_usar_checklist) !== 0,
      }))
      .filter((u) => u.id);
  } finally {
    if (conn) conn.release();
  }
}

async function authenticateUser(userId, password) {
  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query(
      `
        SELECT id, nombre, nombre_usuario, nombre_completo, correo, contrasena, avatar_data_url, firma_data_url, rol, equipo_id, puede_autorizar_descuento, puede_usar_checklist
        FROM usuarios
        WHERE id = ? AND activo = 1
        LIMIT 1
      `,
      [str(userId).trim()]
    );
    const row = rows?.[0];
    if (!row) return null;
    const ok = await verifyPassword(password, str(row.contrasena));
    if (!ok) return null;

    // 🛡️ SEGURIDAD: Si la contraseña era texto plano o formato legacy, migrar automáticamente a scrypt
    if (ok && !str(row.contrasena).startsWith("scrypt$")) {
      try {
        const secureHash = await ensurePasswordHash(password);
        await conn.query("UPDATE usuarios SET contrasena = ? WHERE id = ?", [secureHash, row.id]);
        console.log(`[SEGURIDAD] Contraseña legacy de usuario ${row.id} migrada exitosamente a scrypt.`);
      } catch (hashErr) {
        console.warn(`[SEGURIDAD] No se pudo migrar contraseña legacy de ${row.id}:`, hashErr.message);
      }
    }
    return {
      id: str(row.id),
      name: str(row.nombre),
      fullName: str(row.nombre_completo) || str(row.nombre),
      username: str(row.nombre_usuario),
      email: str(row.correo),
      avatarDataUrl: str(row.avatar_data_url),
      signatureDataUrl: str(row.firma_data_url),
      role: str(row.rol || 'vendedor'),
      equipo_id: row.equipo_id ? Number(row.equipo_id) : null,
      canAuthorizeDiscount: Number(row.puede_autorizar_descuento) !== 0,
      canUseChecklist: Number(row.puede_usar_checklist) !== 0,
    };
  } finally {
    if (conn) conn.release();
  }
}
/**
 * Crea la tabla migration_log si no existe.
 * Esta tabla registra qué migraciones ya se aplicaron para evitar repetirlas.
 */
// ═══════════════════════════════════════════════════════
// WEB PUSH: Tabla de suscripciones push
// ═══════════════════════════════════════════════════════

async function ensurePushSubscriptionsTable() {
  let conn;
  try {
    conn = await pool.getConnection();
    // Limpiar tabla antigua de FCM y tabla duplicada obsoleta
    await conn.query("DROP TABLE IF EXISTS usuarios_fcm_tokens");
    await conn.query("DROP TABLE IF EXISTS usuarios_push_subscriptions");
    await conn.query(`
      CREATE TABLE IF NOT EXISTS push_subscriptions (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        usuario_id VARCHAR(120) NOT NULL,
        endpoint TEXT NOT NULL,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL,
        user_agent VARCHAR(500) NULL,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_push_subscriptions_usuario (usuario_id),
        UNIQUE KEY uq_push_endpoint (endpoint(500))
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  } finally {
    if (conn) conn.release();
  }
}

// ═══════════════════════════════════════════════════════
// FIN WEB PUSH
// ═══════════════════════════════════════════════════════

async function ensureMigrationLogTable() {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.query(`
      CREATE TABLE IF NOT EXISTS migration_log (
        name VARCHAR(120) NOT NULL PRIMARY KEY,
        applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  } finally {
    if (conn) conn.release();
  }
}


async function ensureNotificacionesIndexes() {
  let conn;
  try {
    conn = await pool.getConnection();
    // Índice compuesto para las consultas principales de notificaciones
    try {
      await conn.query(`
        CREATE INDEX IF NOT EXISTS idx_notificaciones_usuario_leido
        ON notificaciones (usuario_id, leido, fecha_creacion DESC)
      `);
    } catch (e) {
      // MariaDB < 10.6 no soporta CREATE INDEX IF NOT EXISTS
      // Fallback: verificar si existe antes de crearlo
      const existing = await conn.query(
        `SELECT 1 FROM information_schema.statistics
         WHERE table_schema = ? AND table_name = 'notificaciones' AND index_name = 'idx_notificaciones_usuario_leido'
         LIMIT 1`,
        [DB_NAME]
      );
      if (existing.length === 0) {
        await conn.query(
          'CREATE INDEX idx_notificaciones_usuario_leido ON notificaciones (usuario_id, leido, fecha_creacion DESC)'
        );
      }
    }
    // Índice para ordenar por fecha cuando el filtro es por usuario NULL
    try {
      await conn.query(`
        CREATE INDEX IF NOT EXISTS idx_notificaciones_fecha
        ON notificaciones (fecha_creacion DESC)
      `);
    } catch (e) {
      const existing = await conn.query(
        `SELECT 1 FROM information_schema.statistics
         WHERE table_schema = ? AND table_name = 'notificaciones' AND index_name = 'idx_notificaciones_fecha'
         LIMIT 1`,
        [DB_NAME]
      );
      if (existing.length === 0) {
        await conn.query(
          'CREATE INDEX idx_notificaciones_fecha ON notificaciones (fecha_creacion DESC)'
        );
      }
    }
  } finally {
    if (conn) conn.release();
  }
}

async function ensurePerformanceIndexes() {
  let conn;
  try {
    conn = await pool.getConnection();

    // 1. Index on creado_en for empresas
    try {
      await conn.query("CREATE INDEX IF NOT EXISTS idx_empresas_creado_en ON empresas (creado_en)");
    } catch (_) {
      const existing = await conn.query(
        "SELECT 1 FROM information_schema.statistics WHERE table_schema = ? AND table_name = 'empresas' AND index_name = 'idx_empresas_creado_en' LIMIT 1",
        [DB_NAME]
      );
      if (existing.length === 0) {
        await conn.query("CREATE INDEX idx_empresas_creado_en ON empresas (creado_en)");
      }
    }

    // 2. Index on nit for empresas
    try {
      await conn.query("CREATE INDEX IF NOT EXISTS idx_empresas_nit ON empresas (nit)");
    } catch (_) {
      const existing = await conn.query(
        "SELECT 1 FROM information_schema.statistics WHERE table_schema = ? AND table_name = 'empresas' AND index_name = 'idx_empresas_nit' LIMIT 1",
        [DB_NAME]
      );
      if (existing.length === 0) {
        await conn.query("CREATE INDEX idx_empresas_nit ON empresas (nit)");
      }
    }

    // 3. Index on correo for empresas
    try {
      await conn.query("CREATE INDEX IF NOT EXISTS idx_empresas_correo ON empresas (correo)");
    } catch (_) {
      const existing = await conn.query(
        "SELECT 1 FROM information_schema.statistics WHERE table_schema = ? AND table_name = 'empresas' AND index_name = 'idx_empresas_correo' LIMIT 1",
        [DB_NAME]
      );
      if (existing.length === 0) {
        await conn.query("CREATE INDEX idx_empresas_correo ON empresas (correo)");
      }
    }

    // 4. Index on nombre_usuario for usuarios
    try {
      await conn.query("CREATE INDEX IF NOT EXISTS idx_usuarios_nombre_usuario ON usuarios (nombre_usuario)");
    } catch (_) {
      const existing = await conn.query(
        "SELECT 1 FROM information_schema.statistics WHERE table_schema = ? AND table_name = 'usuarios' AND index_name = 'idx_usuarios_nombre_usuario' LIMIT 1",
        [DB_NAME]
      );
      if (existing.length === 0) {
        await conn.query("CREATE INDEX idx_usuarios_nombre_usuario ON usuarios (nombre_usuario)");
      }
    }

    // 5. Index on correo for usuarios
    try {
      await conn.query("CREATE INDEX IF NOT EXISTS idx_usuarios_correo ON usuarios (correo)");
    } catch (_) {
      const existing = await conn.query(
        "SELECT 1 FROM information_schema.statistics WHERE table_schema = ? AND table_name = 'usuarios' AND index_name = 'idx_usuarios_correo' LIMIT 1",
        [DB_NAME]
      );
      if (existing.length === 0) {
        await conn.query("CREATE INDEX idx_usuarios_correo ON usuarios (correo)");
      }
    }

  } finally {
    if (conn) conn.release();
  }
}

async function ensureOcupacionPerformanceIndexes() {
  let conn;
  try {
    conn = await pool.getConnection();

    // 1. Index on idocupacion for event_notas
    try {
      await conn.query("CREATE INDEX IF NOT EXISTS idx_event_notas_idocupacion ON event_notas (idocupacion)");
    } catch (_) {
      const existing = await conn.query(
        "SELECT 1 FROM information_schema.statistics WHERE table_schema = ? AND table_name = 'event_notas' AND index_name = 'idx_event_notas_idocupacion' LIMIT 1",
        [DB_NAME]
      );
      if (existing.length === 0) {
        await conn.query("CREATE INDEX idx_event_notas_idocupacion ON event_notas (idocupacion)");
      }
    }

    // 2. Index on id_ocupacion for informes_eventos
    try {
      await conn.query("CREATE INDEX IF NOT EXISTS idx_informes_eventos_id_ocupacion ON informes_eventos (id_ocupacion)");
    } catch (_) {
      const existing = await conn.query(
        "SELECT 1 FROM information_schema.statistics WHERE table_schema = ? AND table_name = 'informes_eventos' AND index_name = 'idx_informes_eventos_id_ocupacion' LIMIT 1",
        [DB_NAME]
      );
      if (existing.length === 0) {
        await conn.query("CREATE INDEX idx_informes_eventos_id_ocupacion ON informes_eventos (id_ocupacion)");
      }
    }

    // 3. Eliminar columna residual Columna 19 de eventos si existe
    try {
      await conn.query("ALTER TABLE eventos DROP COLUMN IF EXISTS `Columna 19`");
    } catch (_) {
      const colCheck = await conn.query(
        "SELECT 1 FROM information_schema.columns WHERE table_schema = ? AND table_name = 'eventos' AND column_name = 'Columna 19' LIMIT 1",
        [DB_NAME]
      );
      if (colCheck.length > 0) {
        await conn.query("ALTER TABLE eventos DROP COLUMN `Columna 19`");
      }
    }
  } finally {
    if (conn) conn.release();
  }
}

async function ensureUnifyPushSubscriptions() {
  let conn;
  try {
    conn = await pool.getConnection();
    // 1. Asegurar tabla canónica push_subscriptions
    await conn.query(`
      CREATE TABLE IF NOT EXISTS push_subscriptions (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        usuario_id VARCHAR(120) NOT NULL,
        endpoint TEXT NOT NULL,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL,
        user_agent VARCHAR(500) DEFAULT NULL,
        creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_push_endpoint (endpoint(255)),
        KEY idx_push_subscriptions_usuario (usuario_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 2. Si usuarios_push_subscriptions existe, migrar datos no duplicados
    const tblCheck = await conn.query(
      "SELECT 1 FROM information_schema.tables WHERE table_schema = ? AND table_name = 'usuarios_push_subscriptions' LIMIT 1",
      [DB_NAME]
    );
    if (tblCheck.length > 0) {
      const rows = await conn.query("SELECT usuario_id, endpoint, p256dh, auth, creado_en FROM usuarios_push_subscriptions");
      let count = 0;
      for (const r of rows) {
        if (!r.endpoint) continue;
        await conn.query(
          `INSERT INTO push_subscriptions (usuario_id, endpoint, p256dh, auth, creado_en)
           VALUES (?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             usuario_id = VALUES(usuario_id),
             p256dh = VALUES(p256dh),
             auth = VALUES(auth)`,
          [String(r.usuario_id).trim(), String(r.endpoint).trim(), String(r.p256dh).trim(), String(r.auth).trim(), r.creado_en]
        );
        count++;
      }
      // 3. Eliminar la tabla duplicada una vez migrados
      await conn.query("DROP TABLE IF EXISTS usuarios_push_subscriptions");
      console.log(`[MIGRATION] ✅ ${count} suscripciones push migradas y usuarios_push_subscriptions eliminada`);
    }
  } finally {
    if (conn) conn.release();
  }
}

async function ensureChecklistsEventoTableAndMigration() {
  let conn;
  try {
    conn = await pool.getConnection();
    // 1. Asegurar tabla checklists_evento
    await conn.query(`
      CREATE TABLE IF NOT EXISTS checklists_evento (
        id_evento VARCHAR(120) NOT NULL PRIMARY KEY,
        checklist_json LONGTEXT NOT NULL,
        actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_checklist_actualizado (actualizado_en)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    // 2. Asegurar tabla checklist_links_publicos
    await conn.query(`
      CREATE TABLE IF NOT EXISTS checklist_links_publicos (
        id VARCHAR(120) NOT NULL PRIMARY KEY,
        token VARCHAR(120) NOT NULL UNIQUE,
        id_evento VARCHAR(120) NOT NULL,
        datos_json LONGTEXT NOT NULL,
        creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_clp_token (token),
        INDEX idx_clp_evento (id_evento)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    // 3. Migrar automáticamente datos desde app_state_kv si checklists_evento está vacía
    const countRows = await conn.query("SELECT COUNT(*) AS total FROM checklists_evento");
    const currentCount = Number(countRows[0]?.total || 0);

    if (currentCount === 0) {
      const kvRows = await conn.query("SELECT valor_json FROM app_state_kv WHERE clave = 'eventChecklists' LIMIT 1");
      if (kvRows && kvRows.length > 0 && kvRows[0].valor_json) {
        try {
          const map = JSON.parse(kvRows[0].valor_json);
          const entries = Object.entries(map || {});
          for (const [evtId, val] of entries) {
            if (!evtId || !val) continue;
            const jsonStr = typeof val === 'object' ? JSON.stringify(val) : String(val);
            await conn.query(
              `INSERT INTO checklists_evento (id_evento, checklist_json)
               VALUES (?, ?)
               ON DUPLICATE KEY UPDATE checklist_json = VALUES(checklist_json)`,
              [String(evtId).trim(), jsonStr]
            );
          }
          console.log(`[MIGRATION] ✅ ${entries.length} checklists migrados automáticamente a checklists_evento`);
          await conn.query("UPDATE app_state_kv SET valor_json = '{}' WHERE clave = 'eventChecklists'");
        } catch (pErr) {
          console.warn('[MIGRATION] Error migrando checklists:', pErr.message);
        }
      }
    }

    // 4. Migrar automáticamente links públicos si checklist_links_publicos está vacía
    const countLinkRows = await conn.query("SELECT COUNT(*) AS total FROM checklist_links_publicos");
    const currentLinkCount = Number(countLinkRows[0]?.total || 0);

    if (currentLinkCount === 0) {
      const linkKvRows = await conn.query("SELECT valor_json FROM app_state_kv WHERE clave = 'checklistPublicLinks' LIMIT 1");
      if (linkKvRows && linkKvRows.length > 0 && linkKvRows[0].valor_json) {
        try {
          const linksMap = JSON.parse(linkKvRows[0].valor_json);
          let linkCount = 0;
          for (const link of Object.values(linksMap || {})) {
            if (!link || !link.id || !link.token) continue;
            await conn.query(
              `INSERT INTO checklist_links_publicos (id, token, id_evento, datos_json)
               VALUES (?, ?, ?, ?)
               ON DUPLICATE KEY UPDATE token = VALUES(token), id_evento = VALUES(id_evento), datos_json = VALUES(datos_json)`,
              [link.id, link.token, String(link.eventoId || '').trim(), JSON.stringify(link)]
            );
            linkCount++;
          }
          console.log(`[MIGRATION] ✅ ${linkCount} links públicos migrados automáticamente a checklist_links_publicos`);
          await conn.query("UPDATE app_state_kv SET valor_json = '{}' WHERE clave = 'checklistPublicLinks'");
        } catch (linkErr) {
          console.warn('[MIGRATION] Error migrando links públicos:', linkErr.message);
        }
      }
    }

    // 5. Eliminar claves huérfanas legacy de app_state_kv
    await conn.query("DELETE FROM app_state_kv WHERE clave IN ('checklistTemplateItems', 'checklistTemplateSections')");
  } finally {
    if (conn) conn.release();
  }
}

/**
 * Asegura que la columna comentario_id exista en la tabla notificaciones.
 * Limpia notificaciones obsoletas de tipo "informe" que ya no se emiten.
 */
async function ensureNotificacionesComentarioId() {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.query("DELETE FROM notificaciones WHERE tipo = 'informe'");
    try {
      await conn.query("ALTER TABLE notificaciones ADD COLUMN comentario_id VARCHAR(80) NULL AFTER idocupacion");
    } catch { /* ya existe */ }
  } finally {
    if (conn) conn.release();
  }
}

async function ensureDefaultUserCarlos() {
  let conn;
  try {
    conn = await pool.getConnection();
    const username = "csamalaj";
    const existing = await conn.query(
      "SELECT id FROM usuarios WHERE nombre_usuario = ? LIMIT 1",
      [username]
    );
    if (existing.length) return;
    const id = `usr_${Date.now()}`;
    const passwordHash = await ensurePasswordHash("12031991");
    await conn.query(
      `
        INSERT INTO usuarios
          (id, nombre, nombre_usuario, nombre_completo, correo, telefono, contrasena, firma_data_url, avatar_data_url, activo, rol)
        VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, 1, 'admin')
      `,
      [
        id,
        "Carlos Roberto Samalaj",
        username,
        "Carlos Roberto Samalaj",
        "sistemas@jardinesdellago.com",
        "54140195",
        passwordHash,
      ]
    );
  } finally {
    if (conn) conn.release();
  }
}

async function writeStateToTables(state, oldStateOpt = null) {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();
    await conn.query("SET FOREIGN_KEY_CHECKS = 0");

    let oldEvents = [];
    let oldCompanies = [];
    let oldUsers = [];
    let oldChangeHistory = {};
    let oldReminders = {};

    if (oldStateOpt && typeof oldStateOpt === 'object' && !Array.isArray(oldStateOpt)) {
      // oldStateOpt es el objeto de estado completo (ej. devuelto por readStateFromTables)
      const cur = oldStateOpt.state || oldStateOpt;
      oldEvents = cur.events || [];
      oldCompanies = cur.companies || [];
      oldUsers = cur.users || [];
      oldChangeHistory = cur.changeHistory || {};
      oldReminders = cur.reminders || {};
    } else if (Array.isArray(oldStateOpt)) {
      // Compatibilidad con pase directo de oldEvents
      oldEvents = oldStateOpt;
    } else {
      try {
        const currentResult = await readStateFromTables();
        if (currentResult && currentResult.state) {
          const cur = currentResult.state;
          oldEvents = cur.events || [];
          oldCompanies = cur.companies || [];
          oldUsers = cur.users || [];
          oldChangeHistory = cur.changeHistory || {};
          oldReminders = cur.reminders || {};
        }
      } catch (_) {}
    }

    const salones = Array.isArray(state.salones) ? state.salones : [];
    const users = Array.isArray(state.users) ? state.users : [];
    const companies = Array.isArray(state.companies) ? state.companies : [];
    const services = Array.isArray(state.services) ? state.services : [];
    const serviceCategories = Array.isArray(state.serviceCategories) ? state.serviceCategories : [];
    const quickTemplates = Array.isArray(state.quickTemplates) ? state.quickTemplates : [];
    const quoteServiceTemplates = Array.isArray(state.quoteServiceTemplates) ? state.quoteServiceTemplates : [];
    const contractTemplates = Array.isArray(state.contractTemplates) ? state.contractTemplates : [];
    const disabledCompanies = Array.isArray(state.disabledCompanies) ? state.disabledCompanies : [];
    const disabledServices = Array.isArray(state.disabledServices) ? state.disabledServices : [];
    const disabledManagers = Array.isArray(state.disabledManagers) ? state.disabledManagers : [];
    const disabledSalones = Array.isArray(state.disabledSalones) ? state.disabledSalones : [];
    const globalMonthlyGoals = Array.isArray(state.globalMonthlyGoals) ? state.globalMonthlyGoals : [];
    const checklistTemplates = Array.isArray(state.checklistTemplates) ? state.checklistTemplates : [];
    const checklistTemplateItems = Array.isArray(state.checklistTemplateItems) ? state.checklistTemplateItems : [];
    const checklistTemplateSections = Array.isArray(state.checklistTemplateSections) ? state.checklistTemplateSections : [];
    const menuMontajeSections = Array.isArray(state.menuMontajeSections) ? state.menuMontajeSections : [];
    const menuMontajeBebidas = Array.isArray(state.menuMontajeBebidas) ? state.menuMontajeBebidas : [];
    const eventChecklists = (state.eventChecklists && typeof state.eventChecklists === "object") ? state.eventChecklists : {};
    const occupancyWeeklyOps = (state.occupancyWeeklyOps && typeof state.occupancyWeeklyOps === "object") ? state.occupancyWeeklyOps : {};
    const salonCapacities = (state.salonCapacities && typeof state.salonCapacities === "object") ? state.salonCapacities : {};
    const salonOccupancyEnabled = Array.isArray(state.salonOccupancyEnabled) ? state.salonOccupancyEnabled : [];
    const salonConflictDisabled = Array.isArray(state.salonConflictDisabled) ? state.salonConflictDisabled : [];
    const events = Array.isArray(state.events)
      ? state.events.map((e) => ({ ...e, salon: e?.salon ?? "" }))
      : [];
    const changeHistory = (state.changeHistory && typeof state.changeHistory === "object") ? state.changeHistory : {};
    const reminders = (state.reminders && typeof state.reminders === "object") ? state.reminders : {};
    const usedQuoteCodes = new Set();
    let maxDesiredQuoteCodeNum = 0;

    for (const e of events) {
      const q = (e?.quote && typeof e.quote === "object") ? e.quote : null;
      if (!q) continue;
      const codeNum = parseQuoteCodeNumber(q.code);
      if (codeNum > maxDesiredQuoteCodeNum) maxDesiredQuoteCodeNum = codeNum;
    }
    if (maxDesiredQuoteCodeNum > 0) {
      await ensureDocSequenceAtLeast(conn, "COT", maxDesiredQuoteCodeNum);
    }

    // === UPSERT: salones, usuarios, empresas ===
    // NO borramos `encargados_empresa` de forma global: la limpieza es por
    // empresa (ver bloque "DELETE managers de empresas removidas" mas abajo).
    // Si hicieramos DELETE global aqui, los managers de empresas que el
    // cliente no modifico en este save se perderian permanentemente.
    await conn.query("DELETE FROM salones");

    if (salones.length > 0) {
      const salonValues = [];
      const salonParams = [];
      for (const roomName of salones) {
        const nombre = str(roomName).trim();
        if (!nombre) continue;
        salonValues.push("(?)");
        salonParams.push(nombre);
      }
      if (salonValues.length > 0) {
        await conn.query(`INSERT INTO salones (nombre) VALUES ${salonValues.join(",")}`, salonParams);
      }
    }

    // Delete usuarios que ya no están en el state entrante
    const incomingUserIds = users.map(u => str(u?.id).trim()).filter(Boolean);
    if (incomingUserIds.length > 0) {
      const placeholders = incomingUserIds.map(() => '?').join(',');
      await conn.query(`DELETE FROM usuarios WHERE id NOT IN (${placeholders})`, incomingUserIds);
    }

    // Validate no duplicate emails before inserting
    const seenEmails = new Set();
    const seenIds = new Set();
    for (const u of users) {
      const id = str(u?.id).trim();
      if (!id || seenIds.has(id)) continue;
      seenIds.add(id);

      const oldUser = oldUsers.find(o => String(o.id) === id);
      if (oldUser && JSON.stringify(u) === JSON.stringify(oldUser)) {
        continue;
      }

      const emailCheck = str(u?.email).trim().toLowerCase();
      if (emailCheck && seenEmails.has(emailCheck)) {
        console.warn(`[writeStateToTables] Email duplicado omitido: "${emailCheck}"`);
        continue;
      }
      if (emailCheck) seenEmails.add(emailCheck);
      const nombre = str(u?.name || u?.fullName).trim();
      const username = str(u?.username).trim() || null;
      const fullName = str(u?.fullName || u?.name).trim() || null;
      const email = str(u?.email).trim() || null;
      const phone = str(u?.phone).trim() || null;
      const passwordRaw = str(u?.password || u?.passwordHash).trim() || null;
      const password = passwordRaw ? await ensurePasswordHash(passwordRaw) : null;
      const signatureDataUrl = str(u?.signatureDataUrl).trim() || null;
      const avatarDataUrl = str(u?.avatarDataUrl).trim() || null;
      const active = u?.active === false ? 0 : 1;
      const salesTargetEnabled = u?.salesTargetEnabled === true ? 1 : 0;
      const monthlyGoals = Array.isArray(u?.monthlyGoals)
        ? u.monthlyGoals
          .map((g) => ({ month: str(g?.month), amount: Math.max(0, Number(g?.amount || 0)) }))
          .filter((g) => /^\d{4}-\d{2}$/.test(g.month) && Number.isFinite(g.amount) && g.amount > 0)
        : [];
      const goalTiers = Array.isArray(u?.goalTiers)
        ? u.goalTiers
          .map((t) => ({
            name: str(t?.name || ''),
            amount: Math.max(0, Number(t?.amount || 0)),
            percentage: Math.max(0, Number(t?.percentage || 0)),
          }))
          .filter((t) => t.amount > 0)
        : [];
      const rol = str(u?.role || u?.rol || 'vendedor').trim();
      const equipoId = u?.teamId ? Number(u.teamId) : null;
      const puedeAutorizar = u?.canAuthorizeDiscount === true ? 1 : 0;
      const puedeUsarChecklist = u?.canUseChecklist === true ? 1 : 0;
      if (!id || !nombre) continue;
      await conn.query(
        `
          INSERT INTO usuarios
            (id, nombre, nombre_usuario, nombre_completo, correo, telefono, contrasena, firma_data_url, avatar_data_url, activo, influye_meta_ventas, metas_mensuales_json, tiers_comision_json, rol, equipo_id, puede_autorizar_descuento, puede_usar_checklist)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            nombre = VALUES(nombre),
            nombre_usuario = VALUES(nombre_usuario),
            nombre_completo = VALUES(nombre_completo),
            correo = VALUES(correo),
            telefono = VALUES(telefono),
            contrasena = VALUES(contrasena),
            firma_data_url = IF(VALUES(firma_data_url) IS NULL OR VALUES(firma_data_url) = '', firma_data_url, VALUES(firma_data_url)),
            avatar_data_url = IF(VALUES(avatar_data_url) IS NULL OR VALUES(avatar_data_url) = '', avatar_data_url, VALUES(avatar_data_url)),
            activo = VALUES(activo),
            influye_meta_ventas = VALUES(influye_meta_ventas),
            metas_mensuales_json = VALUES(metas_mensuales_json),
            tiers_comision_json = VALUES(tiers_comision_json),
            rol = VALUES(rol),
            equipo_id = VALUES(equipo_id),
            puede_autorizar_descuento = VALUES(puede_autorizar_descuento),
            puede_usar_checklist = VALUES(puede_usar_checklist)
        `,
        [
          id,
          nombre,
          username,
          fullName,
          email,
          phone,
          password,
          signatureDataUrl,
          avatarDataUrl,
          active,
          salesTargetEnabled,
          JSON.stringify(monthlyGoals),
          JSON.stringify(goalTiers),
          rol,
          equipoId,
          puedeAutorizar,
          puedeUsarChecklist,
        ]
      );
    }

    for (const c of companies) {
      const id = str(c?.id).trim();
      if (!id) continue;

      const oldCompany = oldCompanies.find(o => String(o.id) === id);
      if (oldCompany && JSON.stringify(c) === JSON.stringify(oldCompany)) {
        // La empresa no cambio. Aun asi, no tocamos sus managers porque
        // ya estan correctamente guardados.
        continue;
      }

      await conn.query(
        `
          INSERT INTO empresas
            (id, nombre, encargado_principal, correo, nit, razon_social, tipo_evento, direccion, telefono, notas)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            nombre = VALUES(nombre),
            encargado_principal = VALUES(encargado_principal),
            correo = VALUES(correo),
            nit = VALUES(nit),
            razon_social = VALUES(razon_social),
            tipo_evento = VALUES(tipo_evento),
            direccion = VALUES(direccion),
            telefono = VALUES(telefono),
            notas = VALUES(notas)
        `,
        [
          id,
          str(c?.name).trim() || "Empresa",
          str(c?.owner).trim() || null,
          str(c?.email).trim() || null,
          str(c?.nit).trim() || null,
          str(c?.businessName).trim() || null,
          str(c?.eventType).trim() || null,
          str(c?.address).trim() || null,
          str(c?.phone).trim() || null,
          str(c?.notes).trim() || null,
        ]
      );

      // Reemplazar los managers de esta empresa por los del state actual.
      // Hacerlo por empresa (no global) evita perder managers de empresas
      // que el cliente no toco en este save.
      await conn.query('DELETE FROM encargados_empresa WHERE id_empresa = ?', [id]);
      const managers = Array.isArray(c?.managers) ? c.managers : [];
      for (const m of managers) {
        const managerId = str(m?.id).trim();
        const managerName = str(m?.name).trim();
        if (!managerId || !managerName) continue;
        await conn.query(
          `
            INSERT INTO encargados_empresa
              (id, id_empresa, nombre, telefono, correo, direccion)
            VALUES (?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
              nombre = VALUES(nombre),
              telefono = VALUES(telefono),
              correo = VALUES(correo),
              direccion = VALUES(direccion)
          `,
          [
            managerId,
            id,
            managerName,
            str(m?.phone).trim() || null,
            str(m?.email).trim() || null,
            str(m?.address).trim() || null,
          ]
        );
      }
    }

    // === DELETE managers de empresas removidas ===
    // Si una empresa estaba en el state anterior pero NO en el actual,
    // tambien hay que eliminar sus managers.
    const incomingCompanyIds = new Set(companies.map(c => str(c?.id).trim()).filter(Boolean));
    const removedCompanyIds = oldCompanies
      .map(o => str(o?.id).trim())
      .filter(id => id && !incomingCompanyIds.has(id));
    if (removedCompanyIds.length > 0) {
      const placeholders = removedCompanyIds.map(() => '?').join(',');
      await conn.query(
        `DELETE FROM encargados_empresa WHERE id_empresa IN (${placeholders})`,
        removedCompanyIds
      );
      // Y eliminar las empresas removidas
      await conn.query(
        `DELETE FROM empresas WHERE id IN (${placeholders})`,
        removedCompanyIds
      );
    }

    // Las tablas de servicios y categorias fueron eliminadas y se manejan en el modulo de informes.

    // === DELETE: eventos huérfanos de grupos no presentes en el estado entrante ===
    const incomingEventIds = new Set();
    const incomingGroupIds = new Set();
    for (const e of events) {
      const eid = str(e?.id).trim();
      const gid = str(e?.groupId).trim();
      if (eid) incomingEventIds.add(eid);
      if (gid) incomingGroupIds.add(gid);
    }
    if (incomingEventIds.size > 0 && incomingGroupIds.size > 0) {
      const idList = [...incomingEventIds];
      const groupList = [...incomingGroupIds];
      const idPlaceholders = idList.map(() => '?').join(',');
      const groupPlaceholders = groupList.map(() => '?').join(',');
      await conn.query(
        `DELETE FROM eventos WHERE id_grupo IN (${groupPlaceholders}) AND id NOT IN (${idPlaceholders})`,
        [...groupList, ...idList]
      );
    }

function isEventUnchanged(e, oldEvent) {
  if (!e || !oldEvent) return false;
  if (String(e.id || '') !== String(oldEvent.id || '')) return false;
  if (String(e.name || '').trim() !== String(oldEvent.name || '').trim()) return false;
  if (String(e.salon || '').trim() !== String(oldEvent.salon || '').trim()) return false;
  if (String(e.mainSalon || '').trim() !== String(oldEvent.mainSalon || '').trim()) return false;
  if (String(e.date || '').slice(0, 10) !== String(oldEvent.date || '').slice(0, 10)) return false;
  if (String(e.eventDateStart || '').slice(0, 10) !== String(oldEvent.eventDateStart || '').slice(0, 10)) return false;
  if (String(e.eventDateEnd || '').slice(0, 10) !== String(oldEvent.eventDateEnd || '').slice(0, 10)) return false;
  if (String(e.status || '').trim() !== String(oldEvent.status || '').trim()) return false;
  if (String(e.userId || '').trim() !== String(oldEvent.userId || '').trim()) return false;
  if (Number(e.pax || 0) !== Number(oldEvent.pax || 0)) return false;
  if (String(e.startTime || '').trim() !== String(oldEvent.startTime || '').trim()) return false;
  if (String(e.endTime || '').trim() !== String(oldEvent.endTime || '').trim()) return false;
  if (String(e.notes || '').trim() !== String(oldEvent.notes || '').trim()) return false;
  if (String(e.groupId || '').trim() !== String(oldEvent.groupId || '').trim()) return false;

  const qA = e.quote;
  const qB = oldEvent.quote;
  if (!qA && !qB) return true;
  if (!qA || !qB) return false;
  if (JSON.stringify(qA) !== JSON.stringify(qB)) return false;

  return true;
}

    // === UPSERT: eventos ===
    for (const e of events) {
      const id = str(e?.id).trim();
      if (!id) continue;

      const oldEvent = oldEvents.find(o => String(o.id) === id);
      if (oldEvent && (isEventUnchanged(e, oldEvent) || JSON.stringify(e) === JSON.stringify(oldEvent))) {
        if (e?.quote?.code) {
          const codeNum = parseQuoteCodeNumber(e.quote.code);
          const desiredCode = codeNum > 0 ? formatQuoteCode(codeNum) : "";
          if (desiredCode) usedQuoteCodes.add(desiredCode);
        }
        continue;
      }

      await conn.query(
        `
          INSERT INTO eventos
            (            id, id_grupo, nombre, nombre_salon, salon_principal, fecha_evento, fecha_inicio_reserva, fecha_fin_reserva, hora_inicio, hora_fin, estado, id_usuario, pax, pax_compartido, slot_pax, notas, cotizacion_json)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            id_grupo = VALUES(id_grupo),
            nombre = VALUES(nombre),
            nombre_salon = VALUES(nombre_salon),
            salon_principal = VALUES(salon_principal),
            fecha_evento = VALUES(fecha_evento),
            fecha_inicio_reserva = VALUES(fecha_inicio_reserva),
            fecha_fin_reserva = VALUES(fecha_fin_reserva),
            hora_inicio = VALUES(hora_inicio),
            hora_fin = VALUES(hora_fin),
            estado = VALUES(estado),
            id_usuario = VALUES(id_usuario),
            pax = VALUES(pax),
            pax_compartido = VALUES(pax_compartido),
            slot_pax = VALUES(slot_pax),
            notas = VALUES(notas),
            cotizacion_json = CASE
              WHEN VALUES(cotizacion_json) IS NOT NULL AND JSON_VALID(VALUES(cotizacion_json)) AND JSON_LENGTH(JSON_EXTRACT(VALUES(cotizacion_json), '$.items')) > 0
                THEN VALUES(cotizacion_json)
              WHEN eventos.cotizacion_json IS NOT NULL AND JSON_VALID(eventos.cotizacion_json) AND JSON_LENGTH(JSON_EXTRACT(eventos.cotizacion_json, '$.items')) > 0
                THEN eventos.cotizacion_json
              ELSE COALESCE(VALUES(cotizacion_json), eventos.cotizacion_json)
            END
        `,
        [
          id,
          str(e?.groupId).trim() || null,
          str(e?.name).trim() || "(sin nombre)",
          str(e?.salon).trim() || "(sin salon)",
          str(e?.mainSalon).trim() || str(e?.salon).trim() || null,
          asDate(e?.date) || "1970-01-01",
          asDate(e?.eventDateStart || e?.reservationDateStart || e?.seriesDateStart || e?.date) || "1970-01-01",
          asDate(e?.eventDateEnd || e?.reservationDateEnd || e?.seriesDateEnd || e?.endDate || e?.eventDateStart || e?.reservationDateStart || e?.seriesDateStart || e?.date) || "1970-01-01",
          asTime(e?.startTime) || "00:00:00",
          asTime(e?.endTime) || "00:30:00",
          str(e?.status).trim() || "Lista de Espera",
          str(e?.userId).trim() || null,
          e?.pax === null || e?.pax === undefined || e?.pax === "" ? null : Math.max(0, Number(e.pax)),
          e?.paxCompartido === 'principal' || e?.paxCompartido === 2 || e?.paxTipo === 'principal' || Number(e?.pax_compartido) === 2
            ? 2
            : (e?.paxCompartido === true || Number(e?.paxCompartido) === 1 || Number(e?.pax_compartido) === 1 ? 1 : 0),
          e?.slotPax === null || e?.slotPax === undefined || e?.slotPax === "" ? null : Math.max(0, Number(e.slotPax)),
          str(e?.notes).trim() || null,
          e?.quote && typeof e.quote === "object" ? JSON.stringify(normalizeQuoteFinancials(e.quote)) : null,
        ]
      );

      // Las fechas de los informes y menús no se desplazan automáticamente para evitar corromper menús planificados.

      // === UPSERT: anticipos_evento (solo para el ID base principal del evento, no para slots secundarios) ===
      const baseId = id.replace(/_(s|slot)\d+_\d{6,}$/, '');
      if (id === baseId) {
        const existingAdvancesById = new Map();
        try {
          const dbExisting = await conn.query("SELECT id, creado_en_iso, id_usuario_creador, nombre_usuario_creador, datos_evidencia FROM anticipos_evento WHERE id_evento = ? OR id_evento = ?", [baseId, id]);
          for (const ea of dbExisting) {
            existingAdvancesById.set(str(ea.id), {
              createdAt: str(ea.creado_en_iso || ""),
              createdByUserId: str(ea.id_usuario_creador || ""),
              createdByName: str(ea.nombre_usuario_creador || ""),
              datos_evidencia: str(ea.datos_evidencia || "")
            });
          }
        } catch (_) {}

        const advanceLogs = Array.isArray(e?.quote?.advanceLogs) ? e.quote.advanceLogs : [];
        const nowIso = new Date().toISOString();

        if (e?.quote && typeof e.quote === "object" && Array.isArray(e.quote.advances)) {
          const incomingAdvances = e.quote.advances;
          const incomingIds = new Set(incomingAdvances.map(a => str(a.id)));

          // Borrar solo los que ya no estan en la lista entrante y registrarlos en historial
          for (const [existingId, _] of existingAdvancesById) {
            if (!incomingIds.has(existingId)) {
              const delLog = advanceLogs.findLast(l => str(l.tone) === "deleted");
              const actorId = str(delLog?.actorId || "").trim() || null;
              const actorName = str(delLog?.actorName || "Sistema").trim();
              const detalle = str(delLog?.change || "Anticipo eliminado").trim();
              const logAt = str(delLog?.at || nowIso).trim();
              await conn.query(
                `INSERT INTO historial_anticipos (id, id_anticipo, id_evento, accion, id_usuario_actor, nombre_usuario_actor, detalle, creado_en_iso) VALUES (?, ?, ?, 'deleted', ?, ?, ?, ?)`,
                [`ha_${Date.now()}_${Math.random().toString(36).slice(2,7)}`, existingId, baseId, actorId, actorName, detalle, logAt]
              );
            }
          }

          const deleteIds = [...existingAdvancesById.keys()].filter(eid => !incomingIds.has(eid));
          if (deleteIds.length > 0) {
            const placeholders = deleteIds.map(() => "?").join(",");
            await conn.query(`DELETE FROM anticipos_evento WHERE (id_evento = ? OR id_evento = ?) AND id IN (${placeholders})`, [baseId, id, ...deleteIds]);
          }

          // Insertar o actualizar cada advance con ON DUPLICATE KEY UPDATE
          for (const adv of incomingAdvances) {
            const advId = str(adv.id).trim() || `adv_${Date.now()}_${Math.random().toString(36).slice(2,7)}`;
            const existingMeta = existingAdvancesById.get(advId);
            let editadoPorId = null;
            let editadoPorNombre = null;
            let editadoEnIso = null;
            if (existingMeta) {
              const editedLog = advanceLogs.findLast(l => str(l.tone) === "edited");
              editadoPorId = str(editedLog?.actorId || "").trim() || null;
              editadoPorNombre = str(editedLog?.actorName || "").trim() || null;
              editadoEnIso = str(editedLog?.at || "").trim() || null;
            }

            let datosEvidencia = null;
            const incomingUrl = str(adv.evidenceDataUrl || "").trim();
            if (incomingUrl.startsWith("data:")) {
              datosEvidencia = incomingUrl; // Nuevo archivo cargado
            } else if (incomingUrl.startsWith("/api/anticipos/") && existingMeta?.datos_evidencia) {
              datosEvidencia = existingMeta.datos_evidencia; // Conservar el archivo existente
            }

            await conn.query(
              `INSERT INTO anticipos_evento
                 (id, id_evento, fecha_anticipo, monto, tipo_pago, descripcion, numero_boleta, id_usuario_creador, nombre_usuario_creador, nombre_evidencia, tipo_evidencia, datos_evidencia, creado_en_iso, editado_por_id, editado_por_nombre, editado_en_iso)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON DUPLICATE KEY UPDATE
                 id_evento = VALUES(id_evento),
                 fecha_anticipo = VALUES(fecha_anticipo),
                 monto = VALUES(monto),
                 tipo_pago = VALUES(tipo_pago),
                 descripcion = VALUES(descripcion),
                 numero_boleta = VALUES(numero_boleta),
                 id_usuario_creador = COALESCE(VALUES(id_usuario_creador), anticipos_evento.id_usuario_creador),
                 nombre_usuario_creador = COALESCE(VALUES(nombre_usuario_creador), anticipos_evento.nombre_usuario_creador),
                 nombre_evidencia = VALUES(nombre_evidencia),
                 tipo_evidencia = VALUES(tipo_evidencia),
                 datos_evidencia = VALUES(datos_evidencia),
                 editado_por_id = VALUES(editado_por_id),
                 editado_por_nombre = VALUES(editado_por_nombre),
                 editado_en_iso = VALUES(editado_en_iso)`,
              [
                advId,
                baseId,
                asDate(adv.date || ""),
                Math.max(0, Number(adv.amount || 0)),
                str(adv.paymentType || "Efectivo").trim(),
                str(adv.description || "").trim() || null,
                str(adv.voucherNumber || "").trim() || null,
                str(adv.createdByUserId || "").trim() || existingMeta?.createdByUserId || null,
                str(adv.createdByName || "").trim() || existingMeta?.createdByName || null,
                str(adv.evidenceName || "").trim() || null,
                str(adv.evidenceType || "").trim() || null,
                datosEvidencia,
                existingMeta?.createdAt || str(adv.createdAt || "").trim() || null,
                editadoPorId,
                editadoPorNombre,
                editadoEnIso,
              ]
            );
            const accion = existingMeta ? "edited" : "added";
            const logEntry = advanceLogs.findLast(l => str(l.tone) === accion);
            let haActorId = str(logEntry?.actorId || "").trim() || null;
            let haActorName = str(logEntry?.actorName || "").trim() || "Sistema";
            let haDetalle = str(logEntry?.change || "").trim();
            let haAt = str(logEntry?.at || "").trim() || nowIso;
            if (!logEntry) {
              haActorId = str(adv.createdByUserId || "").trim() || null;
              haActorName = str(adv.createdByName || "").trim() || "Sistema";
              haDetalle = `${accion === "added" ? "Agregado" : "Editado"} anticipo: Q ${Math.max(0, Number(adv.amount || 0)).toFixed(2)}`;
              haAt = str(adv.createdAt || "").trim() || nowIso;
            }
            await conn.query(
              `INSERT INTO historial_anticipos (id, id_anticipo, id_evento, accion, id_usuario_actor, nombre_usuario_actor, detalle, creado_en_iso) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
              [`ha_${Date.now()}_${Math.random().toString(36).slice(2,7)}`, advId, id, accion, haActorId, haActorName, haDetalle, haAt]
            );
          }
        }
      }

      // === UPSERT: cotizaciones (solo para el ID base principal del evento, no para slots secundarios) ===
      const hasIncomingQuoteItems = e?.quote && typeof e.quote === "object" && Array.isArray(e.quote.items) && e.quote.items.length > 0;
      if (id === baseId && e?.quote && typeof e.quote === "object") {
        let canOverwriteRelationalQuote = hasIncomingQuoteItems;
        if (!canOverwriteRelationalQuote) {
          try {
            const existingItemsCheck = await conn.query(
              "SELECT COUNT(*) AS cnt FROM items_cotizacion_evento WHERE id_evento = ?",
              [id]
            );
            const existingCnt = Number(existingItemsCheck?.[0]?.cnt || 0);
            if (existingCnt === 0) {
              canOverwriteRelationalQuote = true;
            }
          } catch (_) {
            canOverwriteRelationalQuote = false;
          }
        }

        if (canOverwriteRelationalQuote) {
          const q = e.quote;
        const desiredCodeNum = parseQuoteCodeNumber(q.code);
        const desiredCode = desiredCodeNum > 0 ? formatQuoteCode(desiredCodeNum) : "";
        if (desiredCode && !usedQuoteCodes.has(desiredCode)) {
          q.code = desiredCode;
          usedQuoteCodes.add(desiredCode);
        } else {
          let nextCode = "";
          for (let guard = 0; guard < 5000; guard++) {
            const candidate = await reserveNextDocCodeInConn(conn, "COT");
            if (!usedQuoteCodes.has(candidate)) {
              nextCode = candidate;
              break;
            }
          }
          if (!nextCode) {
            throw new Error("No se pudo reservar un codigo de cotizacion unico.");
          }
          q.code = nextCode;
          usedQuoteCodes.add(nextCode);
        }
        const quoteTotals = calculateQuoteTotals(q);
        const currentVersion = Math.max(1, Number(q.version || 1));
        await conn.query(
          `
            INSERT INTO cotizaciones_evento
              (id_evento, id_empresa, id_encargado, nombre_empresa, nombre_encargado, contacto, correo, facturar_a, direccion, tipo_evento, lugar, horario_texto, codigo, fecha_documento, telefono, nit, personas, fecha_evento, folio, fecha_fin, fecha_max_pago, tipo_pago, notas_internas, notas, version_actual, subtotal, descuento_tipo, descuento_valor, descuento_monto, propina_tipo, propina_valor, propina_monto, total_neto, cotizado_en_iso, json_crudo)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
              id_empresa = VALUES(id_empresa),
              id_encargado = VALUES(id_encargado),
              nombre_empresa = VALUES(nombre_empresa),
              nombre_encargado = VALUES(nombre_encargado),
              contacto = VALUES(contacto),
              correo = VALUES(correo),
              facturar_a = VALUES(facturar_a),
              direccion = VALUES(direccion),
              tipo_evento = VALUES(tipo_evento),
              lugar = VALUES(lugar),
              horario_texto = VALUES(horario_texto),
              codigo = VALUES(codigo),
              fecha_documento = VALUES(fecha_documento),
              telefono = VALUES(telefono),
              nit = VALUES(nit),
              personas = VALUES(personas),
              fecha_evento = VALUES(fecha_evento),
              folio = VALUES(folio),
              fecha_fin = VALUES(fecha_fin),
              fecha_max_pago = VALUES(fecha_max_pago),
              tipo_pago = VALUES(tipo_pago),
              notas_internas = VALUES(notas_internas),
              notas = VALUES(notas),
              version_actual = VALUES(version_actual),
              subtotal = VALUES(subtotal),
              descuento_tipo = VALUES(descuento_tipo),
              descuento_valor = VALUES(descuento_valor),
              descuento_monto = VALUES(descuento_monto),
              propina_tipo = VALUES(propina_tipo),
              propina_valor = VALUES(propina_valor),
              propina_monto = VALUES(propina_monto),
              total_neto = VALUES(total_neto),
              cotizado_en_iso = VALUES(cotizado_en_iso),
              json_crudo = VALUES(json_crudo)
          `,
          [
            id,
            str(q.companyId).trim() || null,
            str(q.managerId).trim() || null,
            str(q.companyName).trim() || null,
            str(q.managerName).trim() || null,
            str(q.contact).trim() || null,
            str(q.email).trim() || null,
            str(q.billTo).trim() || null,
            str(q.address).trim() || null,
            str(q.eventType).trim() || null,
            str(q.venue).trim() || null,
            str(q.schedule).trim() || null,
            str(q.code).trim() || null,
            asDate(q.docDate),
            str(q.phone).trim() || null,
            str(q.nit).trim() || null,
            q.people === null || q.people === undefined || q.people === "" ? null : Math.max(0, Number(q.people)),
            asDate(q.eventDate),
            str(q.folio).trim() || null,
            asDate(q.endDate),
            asDate(q.dueDate),
            str(q.paymentType).trim() || null,
            str(q.internalNotes).trim() || null,
            str(q.notes).trim() || null,
            currentVersion,
            Number(quoteTotals.subtotal || 0),
            normalizeDiscountType(q.discountType),
            Number(quoteTotals.discountValue || 0),
            Number(quoteTotals.discountAmount || 0),
            normalizeTipType(q.tipType),
            Number(quoteTotals.tipValue || 0),
            Number(quoteTotals.tipAmount || 0),
            Number(quoteTotals.total || 0),
            str(q.quotedAt).trim() || null,
            safeJsonStringify(q),
          ]
        );

        // ── Guardado incremental de ítems (diff) ──────────────────────────────
        // En lugar de DELETE-todos + INSERT-todos, hacemos:
        //   1. Obtener IDs existentes en BD
        //   2. Borrar solo los que ya no están en la lista nueva
        //   3. INSERT … ON DUPLICATE KEY UPDATE los ítems actuales
        // Esto reduce el tiempo de guardado de ~2-3s a <500ms cuando solo
        // cambia un precio o una cantidad.
        const items = Array.isArray(q.items) ? q.items : [];

        // Construir la lista de IDs de ítems que vienen del cliente
        const incomingItemIds = [];
        const itemValues = [];
        const itemParams = [];
        for (let itemIdx = 0; itemIdx < items.length; itemIdx++) {
          const item = items[itemIdx];
          const itemId = buildQuoteItemPrimaryKey(id, item, itemIdx);
          incomingItemIds.push(itemId);
          itemValues.push("(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
          itemParams.push(
            itemId,
            id,
            str(item?.serviceId).trim() || null,
            asDate(item?.serviceDate),
            Number(item?.qty || 0),
            Number(item?.price || 0),
            Number(item?.unitPrice || item?.price || 0),
            normalizeQuantityMode(item?.quantityMode),
            Number(item?.qty || 0) * Number(item?.price || 0),
            str(item?.name || item?.description).trim() || "(sin descripcion)",
            str(item?.description).trim() || null
          );
        }

        // Obtener IDs existentes para calcular cuáles se eliminaron
        const existingItemRows = await conn.query(
          "SELECT id FROM items_cotizacion_evento WHERE id_evento = ?",
          [id]
        );
        const existingItemIds = existingItemRows.map(r => String(r.id));
        const incomingSet = new Set(incomingItemIds);
        const toDelete = existingItemIds.filter(eid => !incomingSet.has(eid));

        // Borrar solo los ítems eliminados
        if (toDelete.length > 0) {
          await conn.query(
            `DELETE FROM items_cotizacion_evento WHERE id_evento = ? AND id IN (${toDelete.map(() => '?').join(',')})`,
            [id, ...toDelete]
          );
        }

        // Insertar / actualizar los ítems actuales
        if (itemValues.length > 0) {
          await conn.query(
            `
              INSERT INTO items_cotizacion_evento
                (id, id_evento, id_servicio, fecha_servicio, cantidad, precio, precio_unitario, modo_cantidad, total_linea, nombre, descripcion)
              VALUES ${itemValues.join(",")}
              ON DUPLICATE KEY UPDATE
                id_evento = VALUES(id_evento),
                id_servicio = VALUES(id_servicio),
                fecha_servicio = VALUES(fecha_servicio),
                cantidad = VALUES(cantidad),
                precio = VALUES(precio),
                precio_unitario = VALUES(precio_unitario),
                modo_cantidad = VALUES(modo_cantidad),
                total_linea = VALUES(total_linea),
                nombre = VALUES(nombre),
                descripcion = VALUES(descripcion)
            `,
            itemParams
          );
        }


        // ── Guardado incremental de versiones ───────────────────────────────
        // En lugar de DELETE-todos + INSERT-todos conservamos las versiones
        // existentes y solo hacemos INSERT … ON DUPLICATE KEY UPDATE.
        // Así el historial de versiones nunca se pierde y el guardado es más rápido.
        const versionRows = [];
        const rawVersions = Array.isArray(q.versions) ? q.versions : [];
        for (const v of rawVersions) {
          if (!v || typeof v !== "object") continue;
          const versionNum = Math.max(1, Number(v.version || 0));
          versionRows.push({
            version: versionNum,
            snapshot: { ...v, version: versionNum, versions: [] },
          });
        }
        const currentVersionForRows = Math.max(1, Number(q.version || (versionRows.length + 1)));
        if (!versionRows.some((x) => Number(x.version) === currentVersionForRows)) {
          versionRows.push({
            version: currentVersionForRows,
            snapshot: { ...q, version: currentVersionForRows, versions: [] },
          });
        }
        versionRows.sort((a, b) => Number(a.version) - Number(b.version));

        if (versionRows.length > 0) {
          const versionValues = [];
          const versionParams = [];
          const versionItemValues = [];
          const versionItemParams = [];

          for (const v of versionRows) {
            const vTotals = calculateQuoteTotals(v.snapshot);
            versionValues.push("(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
            versionParams.push(
              id,
              Number(v.version),
              Number(vTotals.subtotal || 0),
              normalizeDiscountType(v.snapshot?.discountType),
              Number(vTotals.discountValue || 0),
              Number(vTotals.discountAmount || 0),
              normalizeTipType(v.snapshot?.tipType),
              Number(vTotals.tipValue || 0),
              Number(vTotals.tipAmount || 0),
              Number(vTotals.total || 0),
              str(v.snapshot?.quotedAt).trim() || null,
              safeJsonStringify(v.snapshot)
            );

            const itemsVersion = Array.isArray(v.snapshot?.items) ? v.snapshot.items : [];
            for (let idx = 0; idx < itemsVersion.length; idx++) {
              const item = itemsVersion[idx];
              versionItemValues.push("(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
              versionItemParams.push(
                id,
                Number(v.version),
                idx + 1,
                str(item?.serviceId).trim() || null,
                asDate(item?.serviceDate),
                Number(item?.qty || 0),
                Number(item?.price || 0),
                Number(item?.unitPrice || item?.price || 0),
                normalizeQuantityMode(item?.quantityMode),
                Number(item?.qty || 0) * Number(item?.price || 0),
                str(item?.name || item?.description).trim() || "(sin descripcion)",
                str(item?.description).trim() || null
              );
            }
          }

          if (versionValues.length > 0) {
            await conn.query(
              `
                INSERT INTO cotizacion_versiones_evento
                  (id_evento, version_num, subtotal, descuento_tipo, descuento_valor, descuento_monto, propina_tipo, propina_valor, propina_monto, total_neto, cotizado_en_iso, json_crudo)
                VALUES ${versionValues.join(",")}
                ON DUPLICATE KEY UPDATE
                  subtotal = VALUES(subtotal),
                  descuento_tipo = VALUES(descuento_tipo),
                  descuento_valor = VALUES(descuento_valor),
                  descuento_monto = VALUES(descuento_monto),
                  propina_tipo = VALUES(propina_tipo),
                  propina_valor = VALUES(propina_valor),
                  propina_monto = VALUES(propina_monto),
                  total_neto = VALUES(total_neto),
                  cotizado_en_iso = VALUES(cotizado_en_iso),
                  json_crudo = VALUES(json_crudo)
              `,
              versionParams
            );
          }

          if (versionItemValues.length > 0) {
            await conn.query(
              `
                INSERT INTO items_cotizacion_version_evento
                  (id_evento, version_num, fila_num, id_servicio, fecha_servicio, cantidad, precio, precio_unitario, modo_cantidad, total_linea, nombre, descripcion)
                VALUES ${versionItemValues.join(",")}
                ON DUPLICATE KEY UPDATE
                  id_servicio = VALUES(id_servicio),
                  fecha_servicio = VALUES(fecha_servicio),
                  cantidad = VALUES(cantidad),
                  precio = VALUES(precio),
                  precio_unitario = VALUES(precio_unitario),
                  modo_cantidad = VALUES(modo_cantidad),
                  total_linea = VALUES(total_linea),
                  nombre = VALUES(nombre),
                  descripcion = VALUES(descripcion)
              `,
              versionItemParams
            );
          }
        }
          // Re-escribir cotizacion_json en eventos por si el codigo fue reasignado (respetando el blindaje CASE)
          await conn.query(
            `UPDATE eventos SET cotizacion_json = CASE
              WHEN ? IS NOT NULL AND JSON_VALID(?) AND JSON_LENGTH(JSON_EXTRACT(?, '$.items')) > 0
                THEN ?
              WHEN eventos.cotizacion_json IS NOT NULL AND JSON_VALID(eventos.cotizacion_json) AND JSON_LENGTH(JSON_EXTRACT(eventos.cotizacion_json, '$.items')) > 0
                THEN eventos.cotizacion_json
              ELSE COALESCE(?, eventos.cotizacion_json)
            END WHERE id = ?`,
            [JSON.stringify(q), JSON.stringify(q), JSON.stringify(q), JSON.stringify(q), JSON.stringify(q), id]
          );
        }

        // Sincronizar último contacto en posibles_ventas vinculadas
        await conn.query(
          `UPDATE posibles_ventas
              SET primer_seguimiento_en = COALESCE(primer_seguimiento_en, CURRENT_TIMESTAMP),
                  ultimo_seguimiento_en = CURRENT_TIMESTAMP
            WHERE evento_id IS NOT NULL
              AND (
                evento_id = ?
                OR evento_id = ?
                OR evento_id = SUBSTRING_INDEX(?, '_s', 1)
                OR SUBSTRING_INDEX(evento_id, '_s', 1) = ?
              )`,
          [id, id, id, id]
        ).catch(() => {});
      }
    }

    // === SYNC: Reasignar informes_eventos al salón principal designado ===
    try {
      const groupsWithMain = new Map();
      for (const e of events) {
        const gid = str(e?.groupId || e?.id || '').trim();
        const sPrincipal = str(e?.mainSalon || '').trim();
        const sName = str(e?.salon || '').trim();
        if (gid && sPrincipal && sName === sPrincipal) {
          groupsWithMain.set(gid, str(e.id).trim());
        }
      }
      for (const [gid, principalSlotId] of groupsWithMain) {
        if (!principalSlotId) continue;
        const cleanPrincipalSlotId = str(principalSlotId).replace(/^#/, '').trim();
        const cleanBaseId = str(baseId).replace(/^#/, '').trim();
        await conn.query(
          `UPDATE informes_eventos
           SET id_ocupacion = ?
           WHERE (REPLACE(id_ocupacion, '#', '') = ? OR REPLACE(id_ocupacion, '#', '') LIKE CONCAT(?, '_%'))
             AND REPLACE(id_ocupacion, '#', '') != ?
             AND REPLACE(id_ocupacion, '#', '') NOT IN (SELECT REPLACE(id, '#', '') FROM eventos)`,
          [cleanPrincipalSlotId, cleanBaseId, cleanBaseId, cleanPrincipalSlotId]
        );
      }
    } catch (infSyncErr) {
      console.warn('[Sync informes_eventos main salon]', infSyncErr.message);
    }

    // === UPSERT: historial_evento (solo insertar registros nuevos incrementalmente para optimizar rendimiento) ===
    if (JSON.stringify(changeHistory) !== JSON.stringify(oldChangeHistory)) {
      for (const [eventKey, rows] of Object.entries(changeHistory)) {
        if (!Array.isArray(rows)) continue;
        const oldRows = oldChangeHistory[eventKey] || [];
        // Crear un conjunto de claves únicas para identificar registros existentes
        const oldSet = new Set(oldRows.map(o => `${str(o?.at).trim()}|${str(o?.actorUserId).trim()}|${str(o?.actorName).trim()}|${str(o?.change).trim()}`));

        for (const row of rows) {
          const at = str(row?.at).trim();
          const actorUserId = str(row?.actorUserId).trim();
          const actorName = str(row?.actorName).trim();
          const change = str(row?.change).trim();
          const lookupKey = `${at}|${actorUserId}|${actorName}|${change}`;

          if (!oldSet.has(lookupKey)) {
            await conn.query(
              `
                INSERT INTO historial_evento
                  (clave_evento, cambiado_en_iso, cambiado_en, id_usuario_actor, nombre_actor, cambio_texto)
                VALUES (?, ?, ?, ?, ?, ?)
              `,
              [
                str(eventKey).trim(),
                at || null,
                asDateTime(at),
                actorUserId || null,
                actorName || null,
                change || "",
              ]
            );
          }
        }
      }
    }

    // === UPSERT: recordatorios (preservar y agregar nuevos) ===
    if (JSON.stringify(reminders) !== JSON.stringify(oldReminders)) {
      for (const [eventKey, rows] of Object.entries(reminders)) {
        if (!Array.isArray(rows)) continue;
        for (const row of rows) {
          const reminderId = str(row?.id).trim() || `rem_${Math.random().toString(16).slice(2)}`;
          await conn.query(
            `
              INSERT INTO recordatorios_evento
                (id, clave_evento, fecha_recordatorio, hora_recordatorio, medio, notas, creado_en_iso, creado_en, id_usuario_creador, finalizado)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON DUPLICATE KEY UPDATE
                clave_evento = VALUES(clave_evento),
                fecha_recordatorio = VALUES(fecha_recordatorio),
                hora_recordatorio = VALUES(hora_recordatorio),
                medio = VALUES(medio),
                notas = VALUES(notas),
                creado_en_iso = VALUES(creado_en_iso),
                creado_en = VALUES(creado_en),
                id_usuario_creador = VALUES(id_usuario_creador),
                finalizado = VALUES(finalizado)
            `,
            [
              reminderId,
              str(eventKey).trim(),
              asDate(row?.date),
              asTime(row?.time),
              str(row?.channel).trim() || "(sin canal)",
              str(row?.notes).trim() || null,
              str(row?.createdAt).trim() || null,
              asDateTime(row?.createdAt),
              str(row?.createdByUserId).trim() || null,
              row?.finalizado ? 1 : 0,
            ]
          );
        }
      }

      // Sincronizar último contacto en posibles_ventas para los eventos con citas actualizadas
      for (const eventKey of Object.keys(reminders)) {
        await conn.query(
          `UPDATE posibles_ventas
              SET primer_seguimiento_en = COALESCE(primer_seguimiento_en, CURRENT_TIMESTAMP),
                  ultimo_seguimiento_en = CURRENT_TIMESTAMP
            WHERE evento_id IS NOT NULL
              AND (
                evento_id = ?
                OR evento_id = ?
                OR evento_id = SUBSTRING_INDEX(?, '_s', 1)
                OR SUBSTRING_INDEX(evento_id, '_s', 1) = ?
              )`,
          [eventKey, eventKey, eventKey, eventKey]
        ).catch(() => {});
      }
    }

    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('quickTemplates', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [JSON.stringify(quickTemplates)]
    );
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('quoteServiceTemplates', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [JSON.stringify(quoteServiceTemplates)]
    );
      await conn.query(
        `
          INSERT INTO app_state_kv (clave, valor_json)
          VALUES ('contractTemplates', ?)
          ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
        `,
        [JSON.stringify(contractTemplates)]
      );
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('disabledCompanies', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [JSON.stringify(disabledCompanies)]
    );
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('disabledServices', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [JSON.stringify(disabledServices)]
    );
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('disabledManagers', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [JSON.stringify(disabledManagers)]
    );
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('disabledSalones', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [JSON.stringify(disabledSalones)]
    );
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('globalMonthlyGoals', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [
        JSON.stringify(
          globalMonthlyGoals
            .map((g) => ({
              month: str(g?.month),
              amount: Math.max(0, Number(g?.amount || 0)),
              active: g?.active === false ? false : true,
            }))
            .filter((g) => /^\d{4}-\d{2}$/.test(g.month))
        ),
      ]
    );
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('checklistTemplates', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [JSON.stringify(checklistTemplates)]
    );
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('checklistTemplateItems', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [JSON.stringify(checklistTemplateItems)]
    );
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('checklistTemplateSections', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [JSON.stringify(checklistTemplateSections.map((s) => str(s)).filter(Boolean))]
    );
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('menuMontajeSections', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [JSON.stringify(menuMontajeSections.map((s) => str(s)).filter(Boolean))]
    );
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('menuMontajeBebidas', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [
        JSON.stringify(
          menuMontajeBebidas
            .map((b) => ({ id: str(b?.id), nombre: str(b?.nombre || b?.name), activo: b?.activo === false ? false : true }))
            .filter((b) => b.id && b.nombre)
        ),
      ]
    );
    if (eventChecklists && typeof eventChecklists === 'object' && Object.keys(eventChecklists).length > 0) {
      for (const [eventoId, data] of Object.entries(eventChecklists)) {
        if (!eventoId || !data) continue;
        await conn.query(
          `INSERT INTO checklists_evento (id_evento, checklist_json)
           VALUES (?, ?)
           ON DUPLICATE KEY UPDATE checklist_json = VALUES(checklist_json)`,
          [eventoId, typeof data === 'string' ? data : JSON.stringify(data)]
        );
      }
    }
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('eventChecklists', '{}')
        ON DUPLICATE KEY UPDATE valor_json = '{}'
      `
    );
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('occupancyWeeklyOps', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [JSON.stringify(occupancyWeeklyOps)]
    );
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('salonCapacities', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [JSON.stringify(salonCapacities)]
    );
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('salonOccupancyEnabled', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [JSON.stringify(salonOccupancyEnabled)]
    );
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('salonConflictDisabled', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [JSON.stringify(salonConflictDisabled)]
    );
    const exchangeRate = Number(state.exchangeRate || 7.75);
    const appointmentReminderOffset = Number(state.appointmentReminderOffset || 0);

    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('exchangeRate', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [JSON.stringify(exchangeRate)]
    );

    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('appointmentReminderOffset', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [JSON.stringify(appointmentReminderOffset)]
    );

    const pastEventEditGraceDays = Number(state.pastEventEditGraceDays || 0);
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('pastEventEditGraceDays', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [JSON.stringify(pastEventEditGraceDays)]
    );

    const maintenanceMode = state.maintenanceMode === true;
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('maintenanceMode', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [JSON.stringify(maintenanceMode)]
    );

    const informeTiemposOrden = Array.isArray(state.informe_tiempos_orden) ? state.informe_tiempos_orden : null;
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('informe_tiempos_orden', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [JSON.stringify(informeTiemposOrden)]
    );

    const informeTiposMontaje = Array.isArray(state.informe_tipos_montaje) ? state.informe_tipos_montaje : null;
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('informe_tipos_montaje', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [JSON.stringify(informeTiposMontaje)]
    );

    // Write to app_state_kv (backward compat)
    // Write to app_state_kv (backward compat)
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('services', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [JSON.stringify(services)]
    );
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('serviceCategories', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [JSON.stringify(serviceCategories)]
    );
    // Write services to dedicated tables
    await conn.query("DELETE FROM servicios");
    await conn.query("DELETE FROM subcategorias_servicio");
    await conn.query("DELETE FROM categorias_servicio");
    for (const cat of serviceCategories) {
      const catResult = await conn.query("INSERT INTO categorias_servicio (nombre) VALUES (?)", [str(cat.name || "").trim() || "Sin nombre"]);
      const catId = Number(catResult.insertId);
      const subs = Array.isArray(cat.subcategories) ? cat.subcategories : [];
      for (const sub of subs) {
        const subResult = await conn.query("INSERT INTO subcategorias_servicio (id_categoria, nombre) VALUES (?, ?)", [catId, str(sub.name || "").trim() || "Sin nombre"]);
        sub._dbId = Number(subResult.insertId);
      }
    }
    // Build a map of subcategory names to IDs for service linking
    const allSubs = await conn.query("SELECT id, nombre, id_categoria FROM subcategorias_servicio");
    const subByName = {};
    for (const srow of allSubs) {
      const key = String(srow.id_categoria) + "::" + str(srow.nombre).trim().toLowerCase();
      subByName[key] = Number(srow.id);
    }
    const allCats = await conn.query("SELECT id, nombre FROM categorias_servicio");
    const catByName = {};
    for (const crow of allCats) {
      catByName[str(crow.nombre).trim().toLowerCase()] = Number(crow.id);
    }
    for (const svc of services) {
      const catName = str(svc.category || "General").trim();
      const catId = catByName[catName.toLowerCase()] || null;
      let subId = null;
      const subName = str(svc.subcategory || "").trim();
      if (subName && catId) {
        subId = subByName[String(catId) + "::" + subName.toLowerCase()] || null;
      }
      const svcId = str(svc.id).trim();
      if (!svcId) continue;
      await conn.query(
        "INSERT INTO servicios (id, nombre, precio, descripcion, id_categoria, id_subcategoria, modo_cantidad, activo) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), precio = VALUES(precio), descripcion = VALUES(descripcion), id_categoria = VALUES(id_categoria), id_subcategoria = VALUES(id_subcategoria), modo_cantidad = VALUES(modo_cantidad), activo = VALUES(activo)",
        [svcId, str(svc.name || "Sin nombre").trim(), Number(svc.price || 0), str(svc.description || "").trim() || null, catId, subId, String(svc.quantityMode || "MANUAL").trim(), svc.active !== false ? 1 : 0]
      );
    }
    // Las tablas de menu y sugerencias de montaje fueron eliminadas y se manejan en el modulo de informes.

    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
    await conn.commit();
  } catch (error) {
    console.error("Error original en writeStateToTables:", sanitizeForLog(error));
    if (conn) {
      try {
        await conn.query("SET FOREIGN_KEY_CHECKS = 1");
      } catch (err) {}
      try {
        await conn.rollback();
      } catch (err) {}
    }
    throw error;
  } finally {
    if (conn) conn.release();
  }
}

app.get("/api/health", async (_req, res) => {
  try {
    let conn;
    try {
      conn = await pool.getConnection();
      await conn.query("SELECT 1");
    } finally {
      if (conn) conn.release();
    }
    return res.json({ ok: true, db: "connected" });
  } catch (error) {
    return res.status(500).json({ ok: false, db: "error", message: error.message });
  }
});

app.get("/api/maintenance-status", async (_req, res) => {
  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query(
      "SELECT clave, valor_json FROM app_state_kv WHERE clave IN ('maintenanceMode', 'maintenanceStartsAt')"
    );
    let maintenanceMode = false;
    let startsAt = null;
    for (const r of rows) {
      const claveStr = str(r.clave);
      const valorStr = str(r.valor_json);
      if (claveStr === 'maintenanceMode' && valorStr) {
        try { maintenanceMode = Boolean(JSON.parse(valorStr)); } catch (_) {}
      }
      if (claveStr === 'maintenanceStartsAt' && valorStr) {
        try { startsAt = JSON.parse(valorStr); } catch (_) {}
      }
    }
    return res.json({ maintenanceMode, startsAt });
  } catch (error) {
    console.error("Error checking maintenance status:", error);
    return res.json({ maintenanceMode: false, startsAt: null, error: error.message });
  } finally {
    if (conn) conn.release();
  }
});

const MAINTENANCE_ADMIN_CODE = "JDL-ADMIN-2026";

app.post("/api/maintenance/disable", async (req, res) => {
  const code = str(req.body?.code || req.query?.code || "").trim().toUpperCase();
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith("Bearer ") ? authHeader.split(" ")[1] : null;
  let isAuthorized = false;

  // 1. Autorizado si ingresa el código maestro de administrador
  if (code === MAINTENANCE_ADMIN_CODE) {
    isAuthorized = true;
  }

  // 2. O si tiene un token válido con rol de administrador
  if (!isAuthorized && token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
    const verInfo = typeof readAppVersion === 'function' ? readAppVersion() : null;
    if (verInfo && verInfo.version && verInfo.version !== '0.0.0-dev' && verInfo.forceLogout !== false) {
      if (!decoded.appVersion || decoded.appVersion !== verInfo.version) {
        return res.status(401).json({
          ok: false,
          code: 'VERSION_MISMATCH',
          version: verInfo.version,
          message: verInfo.message || 'Se ha desplegado una nueva versión del sistema. Inicie sesión nuevamente.'
        });
      }
    }
      const role = String(decoded?.role || "").trim().toLowerCase();
      if (['admin', 'administrador', 'superadmin'].includes(role)) {
        isAuthorized = true;
      }
    } catch (_) {}
  }

  if (!isAuthorized) {
    return res.status(401).json({
      ok: false,
      message: "Código de administrador incorrecto o no autorizado."
    });
  }

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('maintenanceMode', 'false')
        ON DUPLICATE KEY UPDATE valor_json = 'false'
      `
    );
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('maintenanceStartsAt', 'null')
        ON DUPLICATE KEY UPDATE valor_json = 'null'
      `
    );

    if (io) {
      io.emit("maintenance-status-changed", { maintenanceMode: false, startsAt: null });
      io.emit("state-updated", { timestamp: Date.now(), key: "maintenanceMode", value: false, startsAt: null });
    }

    return res.json({
      ok: true,
      maintenanceMode: false,
      message: "Modo mantenimiento desactivado correctamente."
    });
  } catch (error) {
    console.error("Error al desactivar modo mantenimiento:", error);
    return res.status(500).json({
      ok: false,
      message: "Error interno al desactivar modo mantenimiento.",
      detail: error.message
    });
  } finally {
    if (conn) conn.release();
  }
});

app.post("/api/maintenance/verify-code", (req, res) => {
  const code = str(req.body?.code || req.query?.code || "").trim().toUpperCase();
  if (code === MAINTENANCE_ADMIN_CODE) {
    return res.json({ ok: true, valid: true, message: "Código verificado correctamente." });
  }
  return res.status(401).json({ ok: false, valid: false, message: "Código incorrecto." });
});



// ==================== VERSIÓN DE LA APP (control de actualizaciones) ====================
// El script `npm run build` (vía bump-sw-version.cjs) escribe dist/version.json
// con { version, minVersion, required, message, deployedAt }.
// Aquí lo leemos en cada request — el archivo NO se cachea para que refleje el último
// deploy sin necesidad de reiniciar el server. Si el archivo no existe (modo dev sin build),
// devolvemos una versión "0.0.0-dev" para no romper el flujo.
// (fs y path ya están requeridos arriba en este archivo)
let cachedVersionRead = { value: null, mtimeMs: 0 };
let lastBroadcastedVersion = null;

function readAppVersion() {
  try {
    // En producción servimos dist/; en dev servimos la raíz del proyecto
    const candidates = [
      path.join(__dirname, "dist", "version.json"),
      path.join(__dirname, "public", "version.json"),
      path.join(__dirname, "version.json"),
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        const stat = fs.statSync(p);
        // Re-leer solo si cambió el mtime (evita I/O en cada request)
        if (cachedVersionRead.mtimeMs !== stat.mtimeMs || !cachedVersionRead.value) {
          const raw = fs.readFileSync(p, "utf8");
          const parsed = JSON.parse(raw);
          const previousVersion = cachedVersionRead.value ? cachedVersionRead.value.version : null;
          cachedVersionRead = { value: parsed, mtimeMs: stat.mtimeMs };

          // Si cambió la versión en caliente y hay Socket.IO activo, notificar de inmediato
          if (previousVersion && parsed.version !== previousVersion && parsed.version !== "0.0.0-dev") {
            lastBroadcastedVersion = parsed.version;
            if (typeof io !== "undefined" && io) {
              console.log(`[server] 🚀 Nueva versión detectada (${parsed.version}). Emitiendo system:force-logout a todos los clientes.`);
              io.emit("system:force-logout", {
                version: parsed.version,
                forceLogout: true,
                message: parsed.message || "Se ha desplegado una nueva versión del sistema.",
              });
            }
          }
        }
        return cachedVersionRead.value;
      }
    }
  } catch (err) {
    // Si falla el parse o lectura, devolvemos default
  }
  return {
    version: "0.0.0-dev",
    minVersion: "0.0.0-dev",
    required: false,
    forceLogout: false,
    message: "",
    deployedAt: new Date(0).toISOString(),
  };
}

global.__readAppVersion = readAppVersion;
// Watcher periódico cada 15 segundos para emitir force-logout apenas se termine un build
setInterval(() => {
  try {
    const info = readAppVersion();
    if (info && info.version && info.version !== "0.0.0-dev") {
      if (lastBroadcastedVersion && info.version !== lastBroadcastedVersion) {
        lastBroadcastedVersion = info.version;
        if (typeof io !== "undefined" && io) {
          console.log(`[server] 🚀 Watcher detectó cambio de versión a ${info.version}. Emitiendo system:force-logout.`);
          io.emit("system:force-logout", {
            version: info.version,
            forceLogout: true,
            message: info.message || "Se ha desplegado una nueva versión del sistema.",
          });
        }
      } else if (!lastBroadcastedVersion) {
        lastBroadcastedVersion = info.version;
      }
    }
  } catch (_) {}
}, 15000);

app.get("/api/version", (_req, res) => {
  // Sin caché — siempre devuelve la última versión
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  return res.json(readAppVersion());
});

// ==================== IMPORTACIÓN MASIVA DIRECTA A TABLAS ====================

app.post("/api/import/companies", authenticateJWT, requireRole("admin"), async (req, res) => {
  const companies = req.body && req.body.companies;
  if (!Array.isArray(companies) || !companies.length) {
    return res.status(400).json({ message: "Se requiere un array de empresas." });
  }
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const BATCH = 1000;
    for (let i = 0; i < companies.length; i += BATCH) {
      const batch = companies.slice(i, i + BATCH);
      const placeholders = batch.map(() => "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").join(", ");
      const values = [];
      for (const c of batch) {
        values.push(
          str(c?.id),
          str(c?.name).trim() || "Empresa",
          str(c?.owner).trim() || null,
          str(c?.email).trim() || null,
          str(c?.nit).trim() || null,
          str(c?.businessName).trim() || null,
          str(c?.eventType).trim() || null,
          str(c?.address).trim() || null,
          str(c?.phone).trim() || null,
          str(c?.notes).trim() || null
        );
      }
      await conn.query(
        `
          INSERT INTO empresas (id, nombre, encargado_principal, correo, nit, razon_social, tipo_evento, direccion, telefono, notas)
          VALUES ${placeholders}
          ON DUPLICATE KEY UPDATE
            nombre = VALUES(nombre),
            encargado_principal = VALUES(encargado_principal),
            correo = VALUES(correo),
            nit = VALUES(nit),
            razon_social = VALUES(razon_social),
            tipo_evento = VALUES(tipo_evento),
            direccion = VALUES(direccion),
            telefono = VALUES(telefono),
            notas = VALUES(notas)
        `,
        values
      );
    }
    await conn.commit();
    emitServerChange('empresa', 'bulk_import', { count: companies.length });
    console.log(`[${new Date().toLocaleTimeString()}] ✅ Importadas ${companies.length} empresas vía /api/import/companies`);
    return res.json({ ok: true, count: companies.length });
  } catch (error) {
    if (conn) {
      try {
        await conn.rollback();
      } catch (err) {}
    }
    console.error(`[${new Date().toLocaleTimeString()}] ❌ Error en /api/import/companies:`, error);
    return res.status(500).json({ message: "Error al importar empresas.", detail: error.message });
  } finally {
    if (conn) conn.release();
  }
});

app.post("/api/import/managers", authenticateJWT, requireRole("admin"), async (req, res) => {
  const managers = req.body && req.body.managers;
  if (!Array.isArray(managers) || !managers.length) {
    return res.status(400).json({ message: "Se requiere un array de encargados." });
  }
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const BATCH = 1000;
    for (let i = 0; i < managers.length; i += BATCH) {
      const batch = managers.slice(i, i + BATCH);
      const placeholders = batch.map(() => "(?, ?, ?, ?, ?, ?)").join(", ");
      const values = [];
      for (const m of batch) {
        values.push(
          str(m?.id),
          str(m?.companyId),
          str(m?.name).trim() || "Encargado",
          str(m?.phone).trim() || null,
          str(m?.email).trim() || null,
          str(m?.address).trim() || null
        );
      }
      await conn.query(
        `
          INSERT INTO encargados_empresa (id, id_empresa, nombre, telefono, correo, direccion)
          VALUES ${placeholders}
          ON DUPLICATE KEY UPDATE
            nombre = VALUES(nombre),
            telefono = VALUES(telefono),
            correo = VALUES(correo),
            direccion = VALUES(direccion)
        `,
        values
      );
    }
    await conn.commit();
    emitServerChange('encargado_empresa', 'bulk_import', { count: managers.length });
    console.log(`[${new Date().toLocaleTimeString()}] ✅ Importados ${managers.length} encargados vía /api/import/managers`);
    return res.json({ ok: true, count: managers.length });
  } catch (error) {
    if (conn) {
      try {
        await conn.rollback();
      } catch (err) {}
    }
    console.error(`[${new Date().toLocaleTimeString()}] ❌ Error en /api/import/managers:`, error);
    return res.status(500).json({ message: "Error al importar encargados.", detail: error.message });
  } finally {
    if (conn) conn.release();
  }
});

// ==========================================
// DEDICATED COMPANY & MANAGER REST ROUTES
// (Guarda de forma atómica <1KB sin enviar los 17MB de state)
// ==========================================

app.post("/api/companies", authenticateJWT, async (req, res) => {
  const c = req.body && req.body.company;
  if (!c || typeof c !== "object") {
    return res.status(400).json({ message: "Se requiere un objeto de empresa válido." });
  }

  const id = str(c.id).trim() || `cmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const name = str(c.name).trim();
  if (!name) {
    return res.status(400).json({ message: "El nombre de la empresa es obligatorio." });
  }

  const managers = Array.isArray(c.managers) ? c.managers : [];
  const primaryOwner = str(c.owner).trim() || (managers[0] ? str(managers[0].name).trim() : null);

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    await conn.query(
      `INSERT INTO empresas
        (id, nombre, encargado_principal, correo, nit, razon_social, tipo_evento, direccion, telefono, notas)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        nombre = VALUES(nombre),
        encargado_principal = VALUES(encargado_principal),
        correo = VALUES(correo),
        nit = VALUES(nit),
        razon_social = VALUES(razon_social),
        tipo_evento = VALUES(tipo_evento),
        direccion = VALUES(direccion),
        telefono = VALUES(telefono),
        notas = VALUES(notas)`,
      [
        id,
        name,
        primaryOwner,
        str(c.email).trim() || null,
        str(c.nit).trim() || "CF",
        str(c.businessName || c.billTo).trim() || name,
        str(c.eventType).trim() || "Social",
        str(c.address).trim() || null,
        str(c.phone).trim() || null,
        str(c.notes).trim() || null,
      ]
    );

    // Actualizar managers de esta empresa
    await conn.query('DELETE FROM encargados_empresa WHERE id_empresa = ?', [id]);
    const savedManagers = [];
    for (let i = 0; i < managers.length; i++) {
      const m = managers[i];
      const mId = str(m.id).trim() || `mgr_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`;
      const mName = str(m.name).trim();
      if (!mName) continue;
      const mPhone = str(m.phone).trim() || null;
      const mEmail = str(m.email).trim() || null;
      const mAddress = str(m.address).trim() || null;

      await conn.query(
        `INSERT INTO encargados_empresa (id, id_empresa, nombre, telefono, correo, direccion)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
          nombre = VALUES(nombre),
          telefono = VALUES(telefono),
          correo = VALUES(correo),
          direccion = VALUES(direccion)`,
        [mId, id, mName, mPhone, mEmail, mAddress]
      );
      savedManagers.push({ id: mId, name: mName, phone: mPhone || '', email: mEmail || '', address: mAddress || '' });
    }

    // Si active !== undefined, actualizar app_state_kv disabledCompanies
    if (c.active !== undefined) {
      const kvRows = await conn.query("SELECT valor_json FROM app_state_kv WHERE clave = 'disabledCompanies' LIMIT 1");
      let disabled = [];
      try {
        if (kvRows.length > 0 && kvRows[0].valor_json) {
          disabled = JSON.parse(kvRows[0].valor_json);
          if (!Array.isArray(disabled)) disabled = [];
        }
      } catch (_) {}
      const disabledSet = new Set(disabled.map(String));
      if (c.active === false) disabledSet.add(String(id));
      else disabledSet.delete(String(id));
      await conn.query(
        `INSERT INTO app_state_kv (clave, valor_json) VALUES ('disabledCompanies', ?)
         ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
        [JSON.stringify(Array.from(disabledSet))]
      );
    }

    await conn.commit();

    const companyResponse = {
      id,
      name,
      owner: primaryOwner || '',
      email: str(c.email).trim() || '',
      nit: str(c.nit).trim() || 'CF',
      businessName: str(c.businessName || c.billTo).trim() || name,
      billTo: str(c.businessName || c.billTo).trim() || name,
      eventType: str(c.eventType).trim() || 'Social',
      address: str(c.address).trim() || '',
      phone: str(c.phone).trim() || '',
      notes: str(c.notes).trim() || '',
      managers: savedManagers,
      active: c.active !== false
    };

    if (io) {
      io.emit("state-updated", { timestamp: Date.now(), entity: 'company', id });
    }
    emitServerChange('empresa', 'upsert', { id, name });

    console.log(`[${new Date().toLocaleTimeString()}] ✅ Empresa guardada de forma atómica (<1KB): "${name}" (${id}) con ${savedManagers.length} encargados.`);
    return res.json({ ok: true, company: companyResponse });
  } catch (err) {
    if (conn) {
      try { await conn.rollback(); } catch (_) {}
    }
    console.error(`[${new Date().toLocaleTimeString()}] ❌ Error en POST /api/companies:`, err);
    return res.status(500).json({ message: "Error al guardar empresa.", detail: err.message });
  } finally {
    if (conn) conn.release();
  }
});

app.post("/api/companies/:id/managers", async (req, res) => {
  const companyId = str(req.params.id).trim();
  const m = req.body && req.body.manager;
  if (!companyId || !m || !str(m.name).trim()) {
    return res.status(400).json({ message: "ID de empresa y nombre de encargado requeridos." });
  }

  const managerId = str(m.id).trim() || `mgr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const managerName = str(m.name).trim();
  const phone = str(m.phone).trim() || null;
  const email = str(m.email).trim() || null;
  const address = str(m.address).trim() || null;

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const compRows = await conn.query("SELECT id, nombre, encargado_principal FROM empresas WHERE id = ?", [companyId]);
    if (!compRows.length) {
      await conn.rollback();
      return res.status(404).json({ message: "Empresa no encontrada." });
    }

    await conn.query(
      `INSERT INTO encargados_empresa (id, id_empresa, nombre, telefono, correo, direccion)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        nombre = VALUES(nombre),
        telefono = VALUES(telefono),
        correo = VALUES(correo),
        direccion = VALUES(direccion)`,
      [managerId, companyId, managerName, phone, email, address]
    );

    if (!compRows[0].encargado_principal) {
      await conn.query("UPDATE empresas SET encargado_principal = ? WHERE id = ?", [managerName, companyId]);
    }

    await conn.commit();

    const savedManager = { id: managerId, name: managerName, phone: phone || '', email: email || '', address: address || '' };
    if (io) {
      io.emit("state-updated", { timestamp: Date.now(), entity: 'manager', id: managerId, companyId });
    }
    emitServerChange('encargado_empresa', 'create', { id: managerId, companyId, name: managerName });

    console.log(`[${new Date().toLocaleTimeString()}] ✅ Encargado rápido guardado (<1KB): "${managerName}" para empresa ${companyId}`);
    return res.json({ ok: true, manager: savedManager });
  } catch (err) {
    if (conn) {
      try { await conn.rollback(); } catch (_) {}
    }
    console.error(`[${new Date().toLocaleTimeString()}] ❌ Error en POST /api/companies/:id/managers:`, err);
    return res.status(500).json({ message: "Error al guardar encargado.", detail: err.message });
  } finally {
    if (conn) conn.release();
  }
});

app.delete("/api/companies/:id", authenticateJWT, requireRole("admin"), async (req, res) => {
  const companyId = str(req.params.id).trim();
  if (!companyId) return res.status(400).json({ message: "ID de empresa requerido." });

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    await conn.query("DELETE FROM encargados_empresa WHERE id_empresa = ?", [companyId]);
    await conn.query("DELETE FROM empresas WHERE id = ?", [companyId]);

    // Remover de disabledCompanies
    const kvRows = await conn.query("SELECT valor_json FROM app_state_kv WHERE clave = 'disabledCompanies' LIMIT 1");
    let disabled = [];
    try {
      if (kvRows.length > 0 && kvRows[0].valor_json) {
        disabled = JSON.parse(kvRows[0].valor_json);
        if (!Array.isArray(disabled)) disabled = [];
      }
    } catch (_) {}
    const disabledFiltered = disabled.filter(id => String(id) !== companyId);
    await conn.query(
      `INSERT INTO app_state_kv (clave, valor_json) VALUES ('disabledCompanies', ?)
       ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
      [JSON.stringify(disabledFiltered)]
    );

    await conn.commit();

    if (io) {
      io.emit("state-updated", { timestamp: Date.now(), entity: 'company', id: companyId, action: 'deleted' });
    }
    emitServerChange('empresa', 'delete', { id: companyId });

    console.log(`[${new Date().toLocaleTimeString()}] 🗑️ Empresa eliminada: ${companyId}`);
    return res.json({ ok: true, id: companyId });
  } catch (err) {
    if (conn) {
      try { await conn.rollback(); } catch (_) {}
    }
    console.error(`[${new Date().toLocaleTimeString()}] ❌ Error en DELETE /api/companies/:id:`, err);
    return res.status(500).json({ message: "Error al eliminar empresa.", detail: err.message });
  } finally {
    if (conn) conn.release();
  }
});

app.get("/api/state", authenticateJWT, async (req, res) => {
  res.setHeader("Cache-Control", "no-cache, must-revalidate");
  console.log(`[${new Date().toLocaleTimeString()}] 🔍 GET /api/state - Consultando base de datos MariaDB...`);
  try {
    const result = await readStateFromTables();
    if (!result) {
      console.log(`[${new Date().toLocaleTimeString()}] ℹ️ Base de datos vacía, sirviendo estado predeterminado para sincronización.`);
      const defaultState = {
        salones: ["Arenal", "Santa Isabel", "Rancho Grande", "Jardincito", "Casa Flores", "Hotel Principal"],
        users: [
          { id: "usr_carlos", name: "Carlos" },
          { id: "usr_ana", name: "Ana" },
          { id: "usr_recepcion", name: "Recepcion" },
          { id: "usr_ventas", name: "Ventas" }
        ],
        companies: [],
        services: [],
        events: [],
        changeHistory: {},
        reminders: {}
      };
      return res.json(defaultState);
    }
    const stateJson = JSON.stringify(result);
    const etag = crypto.createHash("md5").update(stateJson).digest("hex");
    if (req.headers["if-none-match"] === etag) {
      console.log(`[${new Date().toLocaleTimeString()}] ✅ 304 Not Modified (ETag match).`);
      return res.status(304).end();
    }
    res.setHeader("ETag", etag);
    console.log(`[${new Date().toLocaleTimeString()}] ✅ Consulta exitosa. Retornando ${result?.state?.events?.length || 0} eventos desde MariaDB.`);
    return res.json(result);
  } catch (error) {
    console.error(`[${new Date().toLocaleTimeString()}] ❌ Error en GET /api/state:`, error);
    return res.status(500).json({ message: "No se pudo leer el estado desde tablas.", detail: error.message });
  }
});

app.get("/api/anticipos/:id/evidencia", authenticateJWT, async (req, res) => {
  const id = req.params.id;
  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query("SELECT datos_evidencia, tipo_evidencia, nombre_evidencia FROM anticipos_evento WHERE id = ?", [id]);
    if (!rows.length || !rows[0].datos_evidencia) {
      return res.status(404).send("Evidencia no encontrada.");
    }
    const base64Data = rows[0].datos_evidencia;
    const match = base64Data.match(/^data:([^;]+);base64,(.*)$/);
    if (match) {
      const contentType = match[1];
      const data = Buffer.from(match[2], 'base64');
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `inline; filename="${rows[0].nombre_evidencia || 'evidencia.bin'}"`);
      return res.send(data);
    } else {
      return res.send(base64Data);
    }
  } catch (error) {
    return res.status(500).send("Error al obtener la evidencia: " + error.message);
  } finally {
    if (conn) conn.release();
  }
});

const printCache = new Map();
// Limpieza automática cada 5 minutos
setInterval(() => {
  const now = Date.now();
  for (const [id, item] of printCache.entries()) {
    if (now - item.timestamp > 5 * 60 * 1000) {
      printCache.delete(id);
    }
  }
}, 60 * 1000);

app.post("/api/print/prepare", authenticateJWT, (req, res) => {
  const html = req.body?.html;
  if (!html) {
    return res.status(400).json({ error: "Falta contenido HTML" });
  }
  const id = "print_" + Math.random().toString(36).slice(2, 12);
  printCache.set(id, { html, timestamp: Date.now() });
  return res.json({ id });
});

app.get("/api/print/render/:id", (req, res) => {
  const id = req.params.id;
  const item = printCache.get(id);
  if (!item) {
    return res.status(404).send(`
      <div style="font-family: Arial, sans-serif; text-align: center; padding: 40px; color: #334155; background: #f8fafc; height: 100vh; margin: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;">
        <h2>Enlace de impresión expirado</h2>
        <p>Por favor, genera la cotización nuevamente desde el CRM.</p>
      </div>
    `);
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; script-src 'unsafe-inline' 'self' 'unsafe-eval'; style-src 'unsafe-inline' https: http:; img-src 'self' data: blob: https: http:; font-src 'self' data: https: http:; connect-src 'self' https: http: ws: wss:;"
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  return res.send(item.html);
});

app.get("/api/salones", async (_req, res) => {
  try {
    const salones = await readSalonesFromTables();
    return res.json({ salones });
  } catch (error) {
    return res.status(500).json({ message: "No se pudieron leer los salones.", detail: error.message });
  }
});

app.get("/api/login-users", async (_req, res) => {
  try {
    const users = await readLoginUsers();
    return res.json({ users });
  } catch (error) {
    return res.status(500).json({ message: "No se pudo cargar usuarios para login.", detail: error.message });
  }
});

app.get("/api/usuarios/:id/media", async (req, res) => {
  try {
    const id = req.params.id;
    let conn;
    try {
      conn = await pool.getConnection();
      const rows = await conn.query("SELECT firma_data_url, avatar_data_url FROM usuarios WHERE id = ?", [id]);
      if (!rows.length) return res.status(404).json({ message: "Usuario no encontrado." });
      return res.json({
        firma_data_url: rows[0].firma_data_url || null,
        avatar_data_url: rows[0].avatar_data_url || null
      });
    } finally {
      if (conn) conn.release();
    }
  } catch (error) {
    return res.status(500).json({ message: "Error al obtener media del usuario.", detail: error.message });
  }
});

app.put("/api/users/:id/equipo", authenticateJWT, requireRole("admin"), async (req, res) => {
  let conn;
  try {
    const { id } = req.params;
    const { equipo_id } = req.body;
    conn = await pool.getConnection();
    await conn.query("UPDATE usuarios SET equipo_id = ? WHERE id = ?", [
      equipo_id ? Number(equipo_id) : null,
      id
    ]);
    res.json({ ok: true });
  } catch (err) {
    console.error("Error updating equipo_id:", err);
    res.status(500).json({ message: "Error al actualizar equipo" });
  } finally {
    if (conn) conn.release();
  }
});

// ── Rutas puntuales para gestión rápida de usuarios (5-15ms sin reescribir todo el CRM) ──
app.put("/api/users/:id", authenticateJWT, async (req, res) => {
  let conn;
  try {
    const { id } = req.params;
    const u = req.body;
    if (!id || !u) return res.status(400).json({ ok: false, message: "Datos incompletos." });

    const currentUser = req.user;
    const isAdmin = String(currentUser?.rol || currentUser?.role || '').toLowerCase() === 'admin';
    if (!isAdmin && String(currentUser?.id) !== String(id)) {
      return res.status(403).json({ ok: false, message: "Solo los administradores pueden editar a otros usuarios." });
    }

    conn = await pool.getConnection();

    const existingRows = await conn.query("SELECT * FROM usuarios WHERE id = ? LIMIT 1", [id]);
    if (!existingRows.length) {
      return res.status(404).json({ ok: false, message: "Usuario no encontrado." });
    }
    const currentDbUser = existingRows[0];

    const nombre = str(u.fullName || u.name || currentDbUser.nombre || '').trim();
    const fullName = str(u.fullName || u.name || currentDbUser.nombre_completo || '').trim();
    const username = str(u.username || currentDbUser.nombre_usuario || '').trim();
    const email = str(u.email || currentDbUser.correo || '').trim().toLowerCase();
    const phone = str(u.phone || currentDbUser.telefono || '').trim();

    // Privilegios de roles restringidos a Admin
    const rol = isAdmin ? str(u.role || u.rol || currentDbUser.rol || 'vendedor').trim() : currentDbUser.rol;
    const activo = isAdmin ? (u.active === false ? 0 : 1) : currentDbUser.activo;
    const equipoId = isAdmin ? (u.teamId !== undefined ? (u.teamId ? Number(u.teamId) : null) : currentDbUser.equipo_id) : currentDbUser.equipo_id;
    const puedeAutorizar = isAdmin ? (u.canAuthorizeDiscount === true ? 1 : 0) : currentDbUser.puede_autorizar_descuento;
    const puedeUsarChecklist = isAdmin ? (u.canUseChecklist === true ? 1 : 0) : currentDbUser.puede_usar_checklist;
    const salesTargetEnabled = isAdmin ? (u.salesTargetEnabled === true ? 1 : 0) : currentDbUser.influye_meta_ventas;
    const goalTiersJson = isAdmin ? (Array.isArray(u.goalTiers) ? JSON.stringify(u.goalTiers) : (u.goalTiers ? JSON.stringify(u.goalTiers) : currentDbUser.tiers_comision_json)) : currentDbUser.tiers_comision_json;

    let extraSet = "";
    const params = [
      nombre,
      fullName,
      username,
      email,
      phone,
      rol,
      activo,
      equipoId,
      puedeAutorizar,
      puedeUsarChecklist,
      salesTargetEnabled,
      goalTiersJson,
    ];

    if (u.password && typeof u.password === 'string' && u.password.trim().length > 0) {
      const hashed = await ensurePasswordHash(u.password.trim());
      extraSet += ", contrasena = ?";
      params.push(hashed);
    }
    if (u.avatarDataUrl !== undefined) {
      extraSet += ", avatar_data_url = ?";
      params.push(u.avatarDataUrl || null);
    }
    if (u.signatureDataUrl !== undefined) {
      extraSet += ", firma_data_url = ?";
      params.push(u.signatureDataUrl || null);
    }

    params.push(id);

    await conn.query(
      `UPDATE usuarios SET
        nombre = ?,
        nombre_completo = ?,
        nombre_usuario = ?,
        correo = ?,
        telefono = ?,
        rol = ?,
        activo = ?,
        equipo_id = ?,
        puede_autorizar_descuento = ?,
        puede_usar_checklist = ?,
        influye_meta_ventas = ?,
        tiers_comision_json = ?
        ${extraSet}
      WHERE id = ?`,
      params
    );

    emitServerChange('usuario', 'updated', { id });
    if (io) {
      io.emit("users-updated", { userId: id, timestamp: Date.now() });
    }

    return res.json({ ok: true, message: "Usuario actualizado exitosamente." });
  } catch (err) {
    console.error("Error updating user:", err);
    return res.status(500).json({ ok: false, message: "Error al actualizar usuario.", detail: err.message });
  } finally {
    if (conn) conn.release();
  }
});

app.post("/api/users", authenticateJWT, requireRole("admin"), async (req, res) => {
  let conn;
  try {
    const u = req.body;
    if (!u) return res.status(400).json({ ok: false, message: "Datos incompletos." });

    const id = str(u.id || `user_${Date.now()}`).trim();
    const nombre = str(u.fullName || u.name || '').trim();
    const fullName = str(u.fullName || u.name || '').trim();
    const username = str(u.username || (u.email ? u.email.split('@')[0] : '')).trim();
    const email = str(u.email || '').trim().toLowerCase();
    const phone = str(u.phone || '').trim();
    const rol = str(u.role || u.rol || 'vendedor').trim();
    const activo = u.active === false ? 0 : 1;
    const equipoId = u.teamId ? Number(u.teamId) : null;
    const puedeAutorizar = u.canAuthorizeDiscount === true ? 1 : 0;
    const puedeUsarChecklist = u.canUseChecklist === true ? 1 : 0;
    const salesTargetEnabled = u.salesTargetEnabled === true ? 1 : 0;
    const goalTiersJson = Array.isArray(u.goalTiers) ? JSON.stringify(u.goalTiers) : null;
    const avatarDataUrl = u.avatarDataUrl || null;
    const signatureDataUrl = u.signatureDataUrl || null;

    let passwordHash = "";
    if (u.password && typeof u.password === 'string' && u.password.trim().length > 0) {
      passwordHash = await ensurePasswordHash(u.password.trim());
    }

    conn = await pool.getConnection();

    if (email) {
      const existing = await conn.query("SELECT id FROM usuarios WHERE correo = ? LIMIT 1", [email]);
      if (existing.length > 0) {
        return res.status(400).json({ ok: false, message: "El correo electrónico ya se encuentra registrado." });
      }
    }

    await conn.query(
      `INSERT INTO usuarios
        (id, nombre, nombre_completo, nombre_usuario, correo, telefono, contrasena, rol, activo, equipo_id, puede_autorizar_descuento, puede_usar_checklist, influye_meta_ventas, tiers_comision_json, avatar_data_url, firma_data_url)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        nombre,
        fullName,
        username,
        email,
        phone,
        passwordHash,
        rol,
        activo,
        equipoId,
        puedeAutorizar,
        puedeUsarChecklist,
        salesTargetEnabled,
        goalTiersJson,
        avatarDataUrl,
        signatureDataUrl
      ]
    );

    emitServerChange('usuario', 'created', { id });
    if (io) {
      io.emit("users-updated", { userId: id, timestamp: Date.now() });
    }

    return res.json({ ok: true, user: { ...u, id }, message: "Usuario creado exitosamente." });
  } catch (err) {
    console.error("Error creating user:", err);
    return res.status(500).json({ ok: false, message: "Error al crear usuario.", detail: err.message });
  } finally {
    if (conn) conn.release();
  }
});

app.put("/api/users/:id/toggle-active", authenticateJWT, requireRole("admin"), async (req, res) => {
  let conn;
  try {
    const { id } = req.params;
    conn = await pool.getConnection();
    await conn.query("UPDATE usuarios SET activo = 1 - activo WHERE id = ?", [id]);
    const updated = await conn.query("SELECT activo FROM usuarios WHERE id = ? LIMIT 1", [id]);
    const newActive = updated[0]?.activo === 1;

    emitServerChange('usuario', 'updated', { id });
    if (io) {
      io.emit("users-updated", { userId: id, action: "toggle-active", active: newActive, timestamp: Date.now() });
    }

    return res.json({ ok: true, active: newActive });
  } catch (err) {
    console.error("Error toggling user active:", err);
    return res.status(500).json({ ok: false, message: "Error al cambiar estado.", detail: err.message });
  } finally {
    if (conn) conn.release();
  }
});

app.delete("/api/users/:id", authenticateJWT, requireRole("admin"), async (req, res) => {
  let conn;
  try {
    const { id } = req.params;
    conn = await pool.getConnection();
    await conn.query("DELETE FROM usuarios WHERE id = ?", [id]);

    emitServerChange('usuario', 'deleted', { id });
    if (io) {
      io.emit("users-updated", { userId: id, action: "deleted", timestamp: Date.now() });
    }

    return res.json({ ok: true, message: "Usuario eliminado exitosamente." });
  } catch (err) {
    console.error("Error deleting user:", err);
    return res.status(500).json({ ok: false, message: "Error al eliminar usuario.", detail: err.message });
  } finally {
    if (conn) conn.release();
  }
});

app.post("/api/login", async (req, res) => {
  const clientIp = req.ip || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown';
  if (!checkLoginRateLimit(clientIp)) {
    return res.status(429).json({ ok: false, message: "Demasiados intentos fallidos. Intenta nuevamente en unos minutos." });
  }

  const userId = str(req.body?.userId).trim();
  const password = str(req.body?.password);
  if (!userId || !password) {
    return res.status(400).json({ ok: false, message: "Credenciales incompletas." });
  }
  try {
    const user = await authenticateUser(userId, password);
    if (!user) {
      return res.status(401).json({ ok: false, message: "Usuario o contrasena incorrecta." });
    }
    resetLoginRateLimit(clientIp);
    const token = jwt.sign(
      {
        id: user.id,
        nombre: user.name,
        email: user.email || `${user.id}@dominio.com`,
        rol: normalizeRoleForJWT(user.role),
        appVersion: readAppVersion().version
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );
    return res.json({ ok: true, user, token });
  } catch (error) {
    return res.status(500).json({ ok: false, message: "Error validando credenciales.", detail: error.message });
  }
});

app.post("/api/auth/firebase", async (req, res) => {
  const authHeader = req.headers.authorization;
  const bearerToken = (authHeader && authHeader.startsWith('Bearer ')) ? authHeader.split(' ')[1] : null;
  const candidateToken = bearerToken || req.body?.idToken;

  let verifiedUid = null;
  let verifiedEmail = null;

  if (candidateToken) {
    try {
      const decodedFirebase = await verifyFirebaseIdToken(candidateToken);
      verifiedUid = decodedFirebase.sub;
      verifiedEmail = (decodedFirebase.email || '').toLowerCase().trim();
    } catch (tokenErr) {
      console.warn(`[SEGURIDAD] Token Firebase rechazado:`, tokenErr.message);
      return res.status(401).json({ ok: false, message: "Token de Firebase inválido o expirado." });
    }
  } else {
    return res.status(401).json({ ok: false, message: "Se requiere idToken de Firebase para autenticar." });
  }

  const uid = verifiedUid;
  const email = verifiedEmail;
  const displayName = str(req.body?.displayName || email.split("@")[0]).trim();
  const photoURL = str(req.body?.photoURL).trim() || null;

  if (!uid || !email) {
    return res.status(400).json({ ok: false, message: "Datos de autenticación Firebase incompletos en el token verificado." });
  }

  const lowerEmail = email.toLowerCase();
  const isAdminEmail = lowerEmail === "sistemashotel@jardinesdellago.com";

  let conn;
  try {
    conn = await pool.getConnection();
    
    // 1. Buscar si el ID de Firebase ya existe
    const existingById = await conn.query(
      "SELECT id, nombre, nombre_usuario, nombre_completo, correo, telefono, avatar_data_url, firma_data_url, activo, rol, equipo_id, puede_autorizar_descuento, puede_usar_checklist FROM usuarios WHERE id = ? LIMIT 1",
      [uid]
    );

    if (existingById.length > 0) {
      const u = existingById[0];
      if (Number(u.activo) === 0) {
        return res.status(403).json({ ok: false, message: "El usuario está inactivo. Contacta al administrador." });
      }

      // Si es el correo del admin, asegurar de que siempre tenga el rol 'admin'
      if (isAdminEmail && u.rol !== "admin") {
        await conn.query("UPDATE usuarios SET rol = 'admin' WHERE id = ?", [uid]);
        u.rol = "admin";
      }

      const token = jwt.sign(
        {
          id: str(u.id),
          nombre: str(u.nombre),
          email: str(u.correo || email),
          rol: normalizeRoleForJWT(u.rol),
          appVersion: readAppVersion().version
        },
        JWT_SECRET,
        { expiresIn: '7d' }
      );

      return res.json({
        ok: true,
        user: {
          id: str(u.id),
          name: str(u.nombre),
          fullName: str(u.nombre_completo) || str(u.nombre),
          username: str(u.nombre_usuario),
          avatarDataUrl: str(u.avatar_data_url),
          signatureDataUrl: str(u.firma_data_url),
          role: str(u.rol || 'vendedor'),
          equipo_id: u.equipo_id ? Number(u.equipo_id) : null,
          canAuthorizeDiscount: Number(u.puede_autorizar_descuento) !== 0,
          canUseChecklist: Number(u.puede_usar_checklist) !== 0,
        },
        token
      });
    }

    // 2. Buscar si ya existe un usuario local con el mismo correo para vincularlo
    const existingByEmail = await conn.query(
      "SELECT id, nombre, nombre_usuario, nombre_completo, avatar_data_url, firma_data_url, activo, rol, equipo_id, puede_autorizar_descuento, puede_usar_checklist FROM usuarios WHERE correo = ? LIMIT 1",
      [email]
    );

    if (existingByEmail.length > 0) {
      const u = existingByEmail[0];
      if (Number(u.activo) === 0) {
        return res.status(403).json({ ok: false, message: "El usuario está inactivo. Contacta al administrador." });
      }
      
      const oldId = u.id;
      let targetRole = u.rol || 'vendedor';
      if (isAdminEmail) {
        targetRole = 'admin';
      }

      await conn.beginTransaction();
      await conn.query("SET FOREIGN_KEY_CHECKS = 0");
      
      // Actualizar la tabla usuarios
      await conn.query(
        "UPDATE usuarios SET id = ?, avatar_data_url = COALESCE(avatar_data_url, ?), rol = ? WHERE id = ?",
        [uid, photoURL, targetRole, oldId]
      );
      
      // Actualizar referencias en eventos
      await conn.query(
        "UPDATE eventos SET id_usuario = ? WHERE id_usuario = ?",
        [uid, oldId]
      );

      // Actualizar referencias en historial
      await conn.query(
        "UPDATE historial_evento SET id_usuario_actor = ? WHERE id_usuario_actor = ?",
        [uid, oldId]
      );

      // Actualizar referencias en recordatorios
      await conn.query(
        "UPDATE recordatorios_evento SET id_usuario_creador = ? WHERE id_usuario_creador = ?",
        [uid, oldId]
      );

      await conn.query("SET FOREIGN_KEY_CHECKS = 1");
      await conn.commit();

      const token = jwt.sign(
        {
          id: uid,
          nombre: str(u.nombre),
          email: email,
          rol: normalizeRoleForJWT(targetRole),
          appVersion: readAppVersion().version
        },
        JWT_SECRET,
        { expiresIn: '7d' }
      );

      emitServerChange('usuario', 'updated', { id: uid });
      return res.json({
        ok: true,
        user: {
          id: uid,
          name: str(u.nombre),
          fullName: str(u.nombre_completo) || str(u.nombre),
          username: str(u.nombre_usuario),
          avatarDataUrl: str(u.avatar_data_url) || photoURL,
          signatureDataUrl: str(u.firma_data_url),
          role: targetRole,
          equipo_id: u.equipo_id ? Number(u.equipo_id) : null,
          canAuthorizeDiscount: Number(u.puede_autorizar_descuento) !== 0,
          canUseChecklist: Number(u.puede_usar_checklist) !== 0,
        },
        token
      });
    }

    // 3. Si no existe en la BD:
    // Si es el Admin principal (sistemashotel@jardinesdellago.com), lo creamos AUTOMÁTICAMENTE como admin.
    if (isAdminEmail) {
      const username = "admin_jdl";
      await conn.query(
        `
          INSERT INTO usuarios
            (id, nombre, nombre_usuario, nombre_completo, correo, contrasena, avatar_data_url, activo, rol)
          VALUES (?, ?, ?, ?, ?, NULL, ?, 1, 'admin')
        `,
        [uid, displayName, username, displayName, email, photoURL]
      );
      emitServerChange('usuario', 'created', { id: uid });

      const token = jwt.sign(
        {
          id: uid,
          nombre: displayName,
          email: email,
          rol: 'Admin',
          appVersion: readAppVersion().version
        },
        JWT_SECRET,
        { expiresIn: '7d' }
      );

      return res.json({
        ok: true,
        user: {
          id: uid,
          name: displayName,
          fullName: displayName,
          username: username,
          avatarDataUrl: photoURL,
          signatureDataUrl: null,
          role: 'admin',
          equipo_id: null,
          canAuthorizeDiscount: true,
          canUseChecklist: true,
        },
        token
      });
    }

    // Para cualquier otro correo que NO existe pre-registrado, BLOQUEAMOS el acceso
    return res.status(403).json({
      ok: false,
      message: "Acceso no autorizado. Tu correo no está pre-registrado en el sistema. Solicita acceso al administrador."
    });

  } catch (error) {
    if (conn) {
      try {
        await conn.query("SET FOREIGN_KEY_CHECKS = 1");
        await conn.rollback();
      } catch (_) {}
    }
    console.error("Error syncing Firebase user with MariaDB:", error);
    return res.status(500).json({ ok: false, message: "Error al sincronizar autenticación con base de datos.", detail: error.message });
  } finally {
    if (conn) conn.release();
  }
});


app.post("/api/doc-code-next", async (_req, res) => {
  try {
    const code = await reserveNextDocCode("COT");
    return res.json({ ok: true, code });
  } catch (error) {
    return res.status(500).json({ ok: false, message: "No se pudo generar codigo de documento.", detail: error.message });
  }
});

app.get("/api/categorias-servicio", async (_req, res) => {
  try {
    const categorias = await readCategoriasServicioFromTables();
    return res.json({ categorias });
  } catch (error) {
    return res.status(500).json({ message: "No se pudieron leer las categorias.", detail: error.message });
  }
});

app.post("/api/categorias-servicio", async (req, res) => {
  try {
    const categoria = await createCategoriaServicioInTable(req.body?.nombre);
    return res.json({ ok: true, categoria });
  } catch (error) {
    return res.status(400).json({ message: "No se pudo crear la categoria.", detail: error.message });
  }
});

app.put("/api/categorias-servicio/:id", async (req, res) => {
  try {
    const categoria = await updateCategoriaServicioInTable(req.params?.id, req.body?.nombre);
    return res.json({ ok: true, categoria });
  } catch (error) {
    return res.status(400).json({ message: "No se pudo actualizar la categoria.", detail: error.message });
  }
});

app.patch("/api/categorias-servicio/:id/activo", async (req, res) => {
  try {
    const categoria = await setCategoriaServicioActivoInTable(req.params?.id, req.body?.activo);
    return res.json({ ok: true, categoria });
  } catch (error) {
    return res.status(400).json({ message: "No se pudo actualizar el estado de la categoria.", detail: error.message });
  }
});

app.get("/api/subcategorias-servicio", async (req, res) => {
  try {
    const categoriaIdRaw = req.query?.categoria_id;
    const categoriaId = categoriaIdRaw === undefined ? null : Number(categoriaIdRaw);
    const subcategorias = await readSubcategoriasServicioFromTables(
      Number.isFinite(categoriaId) ? categoriaId : null
    );
    return res.json({ subcategorias });
  } catch (error) {
    return res.status(500).json({ message: "No se pudieron leer las subcategorias.", detail: error.message });
  }
});

app.post("/api/subcategorias-servicio", async (req, res) => {
  try {
    const subcategoria = await createSubcategoriaServicioInTable(req.body?.id_categoria, req.body?.nombre);
    return res.json({ ok: true, subcategoria });
  } catch (error) {
    return res.status(400).json({ message: "No se pudo crear la subcategoria.", detail: error.message });
  }
});

app.put("/api/subcategorias-servicio/:id", async (req, res) => {
  try {
    const subcategoria = await updateSubcategoriaServicioInTable(
      req.params?.id,
      req.body?.id_categoria,
      req.body?.nombre
    );
    return res.json({ ok: true, subcategoria });
  } catch (error) {
    return res.status(400).json({ message: "No se pudo actualizar la subcategoria.", detail: error.message });
  }
});

app.patch("/api/subcategorias-servicio/:id/activo", async (req, res) => {
  try {
    const subcategoria = await setSubcategoriaServicioActivoInTable(req.params?.id, req.body?.activo);
    return res.json({ ok: true, subcategoria });
  } catch (error) {
    return res.status(400).json({ message: "No se pudo actualizar el estado de la subcategoria.", detail: error.message });
  }
});

// ==================== ELIMINAR SUBCATEGORIA DIRECTAMENTE EN app_state_kv Y TABLA ====================

app.delete("/api/categorias-servicio/:catId/subcategorias/:subId", async (req, res) => {
  let conn;
  try {
    const subId = String(req.params.subId || '');
    if (subId) {
      await deleteSubcategoriaServicioFromTable(subId).catch(() => null);
    }
    conn = await pool.getConnection();
    const rows = await conn.query(
      "SELECT valor_json FROM app_state_kv WHERE clave = 'serviceCategories' LIMIT 1"
    );
    let categories = [];
    if (rows.length > 0 && rows[0].valor_json) {
      try {
        categories = JSON.parse(rows[0].valor_json);
        if (!Array.isArray(categories)) categories = [];
      } catch (_) {
        categories = [];
      }
    }
    const catId = String(req.params.catId || '');
    let found = false;
    const updated = categories.map(c => {
      if (String(c.id) !== catId) return c;
      const subs = Array.isArray(c.subcategories) ? c.subcategories : [];
      const filtered = subs.filter(s => String(s.id) !== subId);
      if (filtered.length !== subs.length) found = true;
      return { ...c, subcategories: filtered };
    });
    if (found) {
      await conn.query(
        `INSERT INTO app_state_kv (clave, valor_json) VALUES ('serviceCategories', ?)
         ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
        [JSON.stringify(updated)]
      );
    }
    emitServerChange('subcategoria_servicio', 'deleted', { id: Number(subId) });
    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ message: "Error al eliminar subcategoria.", detail: error.message });
  } finally {
    if (conn) conn.release();
  }
});

app.delete("/api/subcategorias-servicio/:id", async (req, res) => {
  try {
    const subId = req.params.id;
    await deleteSubcategoriaServicioFromTable(subId);
    return res.json({ ok: true, message: "Subcategoria eliminada correctamente." });
  } catch (error) {
    return res.status(500).json({ message: "Error al eliminar subcategoria.", detail: error.message });
  }
});

// ==================== SERVICE CRUD ENDPOINTS ====================

app.get("/api/servicios", async (_req, res) => {
  try {
    const servicios = await readServiciosFromTables();
    return res.json({ servicios });
  } catch (error) {
    return res.status(500).json({ message: "No se pudieron leer los servicios.", detail: error.message });
  }
});

app.post("/api/servicios", async (req, res) => {
  try {
    const payload = req.body?.servicio || req.body?.service || req.body;
    const svc = await createServicioInTable(payload);
    return res.json({ ok: true, servicio: svc });
  } catch (error) {
    return res.status(400).json({ message: "No se pudo crear el servicio.", detail: error.message });
  }
});

app.put("/api/servicios/:id", async (req, res) => {
  try {
    const payload = req.body?.servicio || req.body?.service || req.body;
    const svc = await updateServicioInTable({ ...payload, id: req.params.id });
    return res.json({ ok: true, servicio: svc });
  } catch (error) {
    return res.status(400).json({ message: "No se pudo actualizar el servicio.", detail: error.message });
  }
});

app.delete("/api/servicios/:id", async (req, res) => {
  try {
    await deleteServicioFromTable(req.params.id);
    return res.json({ ok: true, message: "Servicio eliminado correctamente." });
  } catch (error) {
    return res.status(500).json({ message: "Error al eliminar servicio.", detail: error.message });
  }
});

app.post("/api/servicios/batch", async (req, res) => {
  let conn;
  try {
    const rawList = req.body?.servicios || req.body?.services || (Array.isArray(req.body) ? req.body : []);
    if (!Array.isArray(rawList) || rawList.length === 0) {
      return res.status(400).json({ message: "Lista de servicios vacía o inválida." });
    }
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const savedList = [];
    for (const item of rawList) {
      const svcId = str(item.id).trim() || ("svc_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7));
      const { catId, subId } = await resolveCategoryAndSubcategoryIds(
        conn,
        item.category,
        item.subcategory,
        item.id_categoria,
        item.id_subcategoria
      );
      await conn.query(
        `INSERT INTO servicios (id, nombre, precio, descripcion, id_categoria, id_subcategoria, modo_cantidad, activo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           nombre = VALUES(nombre),
           precio = VALUES(precio),
           descripcion = VALUES(descripcion),
           id_categoria = VALUES(id_categoria),
           id_subcategoria = VALUES(id_subcategoria),
           modo_cantidad = VALUES(modo_cantidad),
           activo = VALUES(activo)`,
        [
          svcId,
          str(item.name || "Sin nombre").trim(),
          Number(item.price || 0),
          str(item.description || "").trim() || null,
          catId,
          subId,
          String(item.quantityMode || "MANUAL").trim(),
          item.active !== false ? 1 : 0
        ]
      );
      savedList.push({
        id: svcId,
        name: str(item.name || "Sin nombre").trim(),
        price: Number(item.price || 0),
        category: str(item.category || "General").trim(),
        subcategory: str(item.subcategory || "").trim(),
        description: str(item.description || "").trim(),
        quantityMode: String(item.quantityMode || "MANUAL").trim(),
        id_categoria: catId,
        id_subcategoria: subId,
        active: item.active !== false
      });
    }
    await conn.commit();
    emitServerChange('servicio', 'batch', { count: savedList.length });
    return res.json({ ok: true, count: savedList.length, servicios: savedList });
  } catch (error) {
    if (conn) await conn.rollback();
    return res.status(500).json({ message: "Error al importar servicios en lote.", detail: error.message });
  } finally {
    if (conn) conn.release();
  }
});

// ==================== PLANTILLAS CRUD ATÓMICOS ====================

app.get("/api/plantillas", async (_req, res) => {
  let conn;
  try {
    conn = await pool.getConnection();
    const plantillas = await readPlantillasFromTables(conn);
    return res.json({ ok: true, plantillas });
  } catch (error) {
    return res.status(500).json({ message: "Error al obtener plantillas.", detail: error.message });
  } finally {
    if (conn) conn.release();
  }
});

app.post("/api/plantillas", async (req, res) => {
  try {
    const payload = req.body?.plantilla || req.body?.template || req.body;
    if (!payload || !payload.name) {
      return res.status(400).json({ message: "Nombre de plantilla requerido." });
    }
    const saved = await createOrUpdatePlantillaInTable(payload);
    return res.json({ ok: true, plantilla: saved });
  } catch (error) {
    return res.status(500).json({ message: "Error al guardar plantilla.", detail: error.message });
  }
});

app.delete("/api/plantillas/:id", async (req, res) => {
  try {
    const result = await deletePlantillaFromTable(req.params.id);
    return res.json(result);
  } catch (error) {
    return res.status(500).json({ message: "Error al eliminar plantilla.", detail: error.message });
  }
});

// ==================== CATEGORY DELETE ENDPOINT ====================

app.delete("/api/categorias-servicio/:id", async (req, res) => {
  try {
    await deleteCategoriaServicioFromTable(req.params.id);
    return res.json({ ok: true, message: "Categoria eliminada correctamente." });
  } catch (error) {
    return res.status(500).json({ message: "Error al eliminar categoria.", detail: error.message });
  }
});

// ==================== CATEGORY WITH SUBCATEGORIES (GET with subs nested) ====================

app.get("/api/categorias-servicio/full", async (_req, res) => {
  try {
    const cats = await readCategoriasServicioFromTables();
    const subs = await readSubcategoriasServicioFromTables();
    const subMap = {};
    for (const sub of subs) {
      const catId = String(sub.id_categoria);
      if (!subMap[catId]) subMap[catId] = [];
      subMap[catId].push({ id: String(sub.id), name: sub.nombre });
    }
    const full = cats.map((c) => ({ id: String(c.id), name: c.nombre, subcategories: subMap[String(c.id)] || [] }));
    return res.json({ categorias: full });
  } catch (error) {
    return res.status(500).json({ message: "Error al leer categorias.", detail: error.message });
  }
});

app.post("/api/service-catalog/recover", async (req, res) => {
  try {
    const forceRelink = req.body?.forceRelink === true;
    const result = await recoverServiceCatalogFromServices({ forceRelink });
    return res.json({ ok: true, ...result });
  } catch (error) {
    return res.status(400).json({ message: "No se pudo recuperar el catalogo de servicios.", detail: error.message });
  }
});

// ==================== TIPO DE CAMBIO HISTÓRICO DEDICADO (USD -> GTQ) ====================

app.get("/api/exchange-rate", async (_req, res) => {
  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query(
      "SELECT id, fecha_vigencia, tasa, notas, creado_en FROM tipo_cambio_historial ORDER BY fecha_vigencia DESC, creado_en DESC"
    );
    const history = rows.map((r) => ({
      id: str(r.id),
      fechaVigencia: toIsoDate(r.fecha_vigencia) || str(r.fecha_vigencia).slice(0, 10),
      tasa: Number(r.tasa),
      notas: str(r.notas || ""),
      creadoEn: str(r.creado_en || ""),
    }));

    const todayStr = new Date().toISOString().slice(0, 10);
    const sortedAsc = [...history].sort((a, b) => a.fechaVigencia.localeCompare(b.fechaVigencia));
    let currentRate = 7.75;
    let effectiveDate = null;
    if (sortedAsc.length > 0) {
      let matched = sortedAsc[0];
      for (const item of sortedAsc) {
        if (item.fechaVigencia <= todayStr) {
          matched = item;
        } else {
          break;
        }
      }
      currentRate = matched.tasa;
      effectiveDate = matched.fechaVigencia;
    }

    return res.json({ ok: true, currentRate, exchangeRate: currentRate, effectiveDate, history });
  } catch (error) {
    console.error("Error al obtener tipo de cambio:", error);
    return res.status(500).json({ ok: false, message: "Error al obtener tipo de cambio", currentRate: 7.75, exchangeRate: 7.75, history: [] });
  } finally {
    if (conn) conn.release();
  }
});

app.get("/api/exchange-rate/resolve", async (req, res) => {
  let conn;
  try {
    const targetDate = String(req.query.date || "").trim().slice(0, 10);
    conn = await pool.getConnection();
    const rows = await conn.query(
      "SELECT id, fecha_vigencia, tasa, notas FROM tipo_cambio_historial ORDER BY fecha_vigencia ASC, creado_en ASC"
    );
    if (!rows.length) {
      return res.json({ ok: true, rate: 7.75, effectiveDate: null, notas: "Tasa por defecto" });
    }
    const history = rows.map((r) => ({
      id: str(r.id),
      fechaVigencia: toIsoDate(r.fecha_vigencia) || str(r.fecha_vigencia).slice(0, 10),
      tasa: Number(r.tasa),
      notas: str(r.notas || ""),
    }));

    let match = history[0];
    if (targetDate) {
      for (const item of history) {
        if (item.fechaVigencia <= targetDate) {
          match = item;
        } else {
          break;
        }
      }
    }
    return res.json({ ok: true, date: targetDate, rate: match.tasa, effectiveDate: match.fechaVigencia, notas: match.notas });
  } catch (error) {
    console.error("Error al resolver tipo de cambio por fecha:", error);
    return res.status(500).json({ ok: false, rate: 7.75, message: "Error al resolver tipo de cambio" });
  } finally {
    if (conn) conn.release();
  }
});

app.post("/api/exchange-rate/history", async (req, res) => {
  let conn;
  try {
    const { fechaVigencia, tasa, notas } = req.body || {};
    const rate = Number(tasa);
    const dateStr = String(fechaVigencia || "").trim().slice(0, 10);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return res.status(400).json({ ok: false, message: "Fecha de vigencia inválida. Formato requerido: AAAA-MM-DD." });
    }
    if (!Number.isFinite(rate) || rate <= 0) {
      return res.status(400).json({ ok: false, message: "Tipo de cambio inválido. Debe ser un número mayor a 0." });
    }

    const id = 'tch_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
    conn = await pool.getConnection();
    await conn.query(
      `INSERT INTO tipo_cambio_historial (id, fecha_vigencia, tasa, notas) VALUES (?, ?, ?, ?)`,
      [id, dateStr, rate, str(notas || "")]
    );

    // Actualizar también en app_state_kv para retrocompatibilidad
    await conn.query(
      `INSERT INTO app_state_kv (clave, valor_json) VALUES ('exchangeRate', ?) ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
      [JSON.stringify(rate)]
    );

    if (io) {
      io.emit("state-updated", { timestamp: Date.now(), entity: "exchange_rate" });
    }

    return res.json({
      ok: true,
      message: "Registro histórico guardado correctamente.",
      entry: { id, fechaVigencia: dateStr, tasa: rate, notas: str(notas || "") },
    });
  } catch (error) {
    console.error("Error al agregar registro de tipo de cambio:", error);
    return res.status(500).json({ ok: false, message: "Error al registrar tipo de cambio.", detail: error.message });
  } finally {
    if (conn) conn.release();
  }
});

app.put("/api/exchange-rate/history/:id", async (req, res) => {
  let conn;
  try {
    const id = str(req.params.id);
    const { fechaVigencia, tasa, notas } = req.body || {};
    const rate = Number(tasa);
    const dateStr = String(fechaVigencia || "").trim().slice(0, 10);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return res.status(400).json({ ok: false, message: "Fecha de vigencia inválida. Formato requerido: AAAA-MM-DD." });
    }
    if (!Number.isFinite(rate) || rate <= 0) {
      return res.status(400).json({ ok: false, message: "Tipo de cambio inválido. Debe ser un número mayor a 0." });
    }

    conn = await pool.getConnection();
    const result = await conn.query(
      `UPDATE tipo_cambio_historial SET fecha_vigencia = ?, tasa = ?, notas = ? WHERE id = ?`,
      [dateStr, rate, str(notas || ""), id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ ok: false, message: "Registro histórico no encontrado." });
    }

    if (io) {
      io.emit("state-updated", { timestamp: Date.now(), entity: "exchange_rate" });
    }

    return res.json({ ok: true, message: "Registro histórico actualizado correctamente." });
  } catch (error) {
    console.error("Error al actualizar registro de tipo de cambio:", error);
    return res.status(500).json({ ok: false, message: "Error al actualizar tipo de cambio.", detail: error.message });
  } finally {
    if (conn) conn.release();
  }
});

app.delete("/api/exchange-rate/history/:id", async (req, res) => {
  let conn;
  try {
    const id = str(req.params.id);
    conn = await pool.getConnection();

    const countRows = await conn.query("SELECT COUNT(*) as total FROM tipo_cambio_historial");
    if (Number(countRows[0]?.total || 0) <= 1) {
      return res.status(400).json({ ok: false, message: "No se puede eliminar el único registro histórico del sistema." });
    }

    const result = await conn.query("DELETE FROM tipo_cambio_historial WHERE id = ?", [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ ok: false, message: "Registro histórico no encontrado." });
    }

    if (io) {
      io.emit("state-updated", { timestamp: Date.now(), entity: "exchange_rate" });
    }

    return res.json({ ok: true, message: "Registro histórico eliminado correctamente." });
  } catch (error) {
    console.error("Error al eliminar registro de tipo de cambio:", error);
    return res.status(500).json({ ok: false, message: "Error al eliminar tipo de cambio.", detail: error.message });
  } finally {
    if (conn) conn.release();
  }
});

// Endpoint legado para compatibilidad con llamadas existentes (PUT /api/exchange-rate y POST /api/exchange-rate)
const handleLegacySaveExchangeRate = async (req, res) => {
  let conn;
  try {
    const rawVal = req.body?.exchangeRate ?? req.body?.rate ?? req.body?.value ?? req.body?.tasa;
    const rate = Number(rawVal);
    if (!Number.isFinite(rate) || rate <= 0) {
      return res.status(400).json({ ok: false, message: "Tipo de cambio inválido. Debe ser un número mayor a 0." });
    }
    const todayStr = new Date().toISOString().slice(0, 10);
    const id = 'tch_' + Date.now();

    conn = await pool.getConnection();
    await conn.query(
      `INSERT INTO tipo_cambio_historial (id, fecha_vigencia, tasa, notas) VALUES (?, ?, ?, 'Actualización rápida desde configuración')`,
      [id, todayStr, rate]
    );
    await conn.query(
      `INSERT INTO app_state_kv (clave, valor_json) VALUES ('exchangeRate', ?) ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
      [JSON.stringify(rate)]
    );

    if (io) {
      io.emit("state-updated", { timestamp: Date.now(), entity: "exchange_rate" });
    }

    return res.json({ ok: true, exchangeRate: rate, message: "Tipo de cambio guardado correctamente." });
  } catch (error) {
    console.error("Error al guardar tipo de cambio legado:", error);
    return res.status(500).json({ ok: false, message: "Error al guardar tipo de cambio.", detail: error.message });
  } finally {
    if (conn) conn.release();
  }
};

app.put("/api/exchange-rate", handleLegacySaveExchangeRate);
app.post("/api/exchange-rate", handleLegacySaveExchangeRate);

// ==================== CONFIGURACIONES ATÓMICAS (app_state_kv) ====================

const ALLOWED_SETTINGS_KEYS = new Set([
  'exchangeRate',
  'appointmentReminderOffset',
  'pastEventEditGraceDays',
  'maintenanceMode',
  'globalMonthlyGoals',
  'disabledSalones',
  'salonCapacities',
  'salonOccupancyEnabled',
  'salonConflictDisabled',
  'contractTemplates',
  'informe_tiempos_orden',
  'informe_tipos_montaje',
  'tipConfig'
]);

app.get("/api/settings/propina", async (req, res) => {
  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query(
      "SELECT valor_json FROM app_state_kv WHERE clave = 'tipConfig' LIMIT 1"
    );
    let config = { defaultPercent: 10, enabled: true, note: "Propina sugerida para el personal de servicio" };
    if (rows.length > 0 && rows[0].valor_json) {
      try {
        const parsed = JSON.parse(rows[0].valor_json);
        config = { ...config, ...parsed };
      } catch (_) {}
    }
    return res.json({ ok: true, config });
  } catch (error) {
    console.error("Error al obtener configuración de propinas:", error);
    return res.status(500).json({ ok: false, message: "Error al obtener configuración de propinas.", detail: error.message });
  } finally {
    if (conn) conn.release();
  }
});

app.put("/api/settings/propina", async (req, res) => {
  let conn;
  try {
    const raw = req.body || {};
    const percent = Math.max(0, Math.min(100, Number(raw.defaultPercent ?? raw.percent ?? 10)));
    const enabled = raw.enabled !== false;
    const note = String(raw.note || "").trim();
    const config = { defaultPercent: Number.isFinite(percent) ? percent : 10, enabled, note };

    conn = await pool.getConnection();
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES ('tipConfig', ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [JSON.stringify(config)]
    );

    if (io) {
      io.emit("state-updated", { timestamp: Date.now(), key: "tipConfig" });
    }

    return res.json({ ok: true, config, message: "Configuración de propinas guardada correctamente." });
  } catch (error) {
    console.error("Error al guardar configuración de propinas:", error);
    return res.status(500).json({ ok: false, message: "Error al guardar configuración de propinas.", detail: error.message });
  } finally {
    if (conn) conn.release();
  }
});

app.get("/api/settings/:key", async (req, res) => {
  const key = str(req.params.key).trim();
  if (!ALLOWED_SETTINGS_KEYS.has(key)) {
    return res.status(400).json({ ok: false, message: `Clave de configuración '${key}' no permitida.` });
  }
  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query(
      "SELECT valor_json FROM app_state_kv WHERE clave = ? LIMIT 1",
      [key]
    );
    let value = null;
    if (rows.length > 0 && rows[0].valor_json) {
      try {
        value = JSON.parse(rows[0].valor_json);
      } catch (_) {
        value = rows[0].valor_json;
      }
    }
    return res.json({ ok: true, key, value });
  } catch (error) {
    console.error(`Error al obtener configuración '${key}':`, error);
    return res.status(500).json({ ok: false, message: `Error al obtener configuración '${key}'.`, detail: error.message });
  } finally {
    if (conn) conn.release();
  }
});

const handleSaveSetting = async (req, res) => {
  const key = str(req.params.key).trim();
  if (!ALLOWED_SETTINGS_KEYS.has(key)) {
    return res.status(400).json({ ok: false, message: `Clave de configuración '${key}' no permitida.` });
  }
  let conn;
  try {
    const rawVal = req.body?.value !== undefined ? req.body.value : req.body;
    let serialized;
    if (key === 'exchangeRate') {
      const num = Number(rawVal);
      if (!Number.isFinite(num) || num <= 0) {
        return res.status(400).json({ ok: false, message: "Tipo de cambio inválido. Debe ser un número mayor a 0." });
      }
      serialized = JSON.stringify(num);
    } else if (key === 'appointmentReminderOffset' || key === 'pastEventEditGraceDays') {
      const num = Number(rawVal);
      serialized = JSON.stringify(Number.isFinite(num) ? num : 0);
    } else if (key === 'maintenanceMode') {
      let isEnabled = false;
      let startsAt = null;
      if (typeof rawVal === 'object' && rawVal !== null) {
        isEnabled = rawVal.enabled === true || rawVal.active === true || rawVal.value === true;
        const immediate = rawVal.immediate === true;
        const durationSec = Math.max(0, Number(rawVal.duration || 30));
        if (isEnabled) {
          startsAt = immediate ? Date.now() : Date.now() + (durationSec * 1000);
        }
      } else {
        isEnabled = rawVal === true || rawVal === 'true';
        if (isEnabled) {
          const immediate = req.body?.immediate === true || req.query?.immediate === 'true';
          startsAt = immediate ? Date.now() : Date.now() + 30000;
        }
      }
      serialized = JSON.stringify(isEnabled);

      conn = await pool.getConnection();
      await conn.query(
        `
          INSERT INTO app_state_kv (clave, valor_json)
          VALUES (?, ?)
          ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
        `,
        [key, serialized]
      );
      await conn.query(
        `
          INSERT INTO app_state_kv (clave, valor_json)
          VALUES ('maintenanceStartsAt', ?)
          ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
        `,
        [JSON.stringify(startsAt)]
      );

      if (io) {
        io.emit("state-updated", { timestamp: Date.now(), key, value: isEnabled, startsAt });
        io.emit("maintenance-status-changed", { maintenanceMode: isEnabled, startsAt, duration: 30 });
      }

      return res.json({ ok: true, key, value: isEnabled, startsAt, message: "Configuración guardada correctamente." });
    } else {
      serialized = JSON.stringify(rawVal);
    }

    conn = await pool.getConnection();
    await conn.query(
      `
        INSERT INTO app_state_kv (clave, valor_json)
        VALUES (?, ?)
        ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)
      `,
      [key, serialized]
    );

    if (io) {
      io.emit("state-updated", { timestamp: Date.now(), key });
    }

    return res.json({ ok: true, key, value: JSON.parse(serialized), message: "Configuración guardada correctamente." });
  } catch (error) {
    console.error(`Error al guardar configuración '${key}':`, error);
    return res.status(500).json({ ok: false, message: `Error al guardar configuración '${key}'.`, detail: error.message });
  } finally {
    if (conn) conn.release();
  }
};

app.put("/api/settings/:key", handleSaveSetting);
app.post("/api/settings/:key", handleSaveSetting);

app.get("/api/menu-catalog/:kind", async (req, res) => {
  try {
    const kind = str(req.params?.kind).trim();
    if (kind === "preparacion") {
      const platoId = Number(req.query?.plato_id);
      const rows = await readPreparacionesByPlato(platoId);
      return res.json({ items: rows });
    }
    const rows = await readSimpleMenuCatalog(kind);
    return res.json({ items: rows });
  } catch (error) {
    return res.status(500).json({ message: "No se pudo leer el catalogo de Menu & Montaje.", detail: error.message });
  }
});

app.post("/api/menu-catalog/:kind", async (req, res) => {
  try {
    const kind = str(req.params?.kind).trim();
    const nombre = str(req.body?.nombre).trim();
    if (kind === "preparacion") {
      const idPlatoFuerte = Number(req.body?.id_plato_fuerte);
      await createPreparacionForPlato(idPlatoFuerte, nombre);
      emitServerChange('menu_catalog', 'created', { kind });
      return res.json({ ok: true });
    }
    await createSimpleMenuCatalog(kind, nombre, {
      tipo: req.body?.tipo,
      tipo_plato: req.body?.tipo_plato,
      es_sin_proteina: req.body?.es_sin_proteina,
    });
    emitServerChange('menu_catalog', 'created', { kind });
    return res.json({ ok: true });
  } catch (error) {
    return res.status(400).json({ message: "No se pudo guardar el catalogo de Menu & Montaje.", detail: error.message });
  }
});

app.put("/api/menu-catalog/:kind/:id", async (req, res) => {
  try {
    const kind = str(req.params?.kind).trim();
    const id = Number(req.params?.id);
    if (kind === "preparacion") {
      await updatePreparacionById(id, {
        nombre: req.body?.nombre,
        activo: req.body?.activo,
        id_plato_fuerte: req.body?.id_plato_fuerte,
      });
      emitServerChange('menu_catalog', 'updated', { id, kind });
      return res.json({ ok: true });
    }
    await updateSimpleMenuCatalog(kind, id, {
      nombre: req.body?.nombre,
      activo: req.body?.activo,
      tipo: req.body?.tipo,
      tipo_plato: req.body?.tipo_plato,
      es_sin_proteina: req.body?.es_sin_proteina,
    });
    emitServerChange('menu_catalog', 'updated', { id, kind });
    return res.json({ ok: true });
  } catch (error) {
    return res.status(400).json({ message: "No se pudo actualizar el catalogo de Menu & Montaje.", detail: error.message });
  }
});

app.get("/api/menu-suggestions", async (req, res) => {
  try {
    const idPlatoFuerte = Number(req.query?.plato_id);
    const idPreparacion = Number(req.query?.preparacion_id);
    const payload = await readMenuSuggestionLinks({ idPlatoFuerte, idPreparacion });
    return res.json(payload);
  } catch (error) {
    return res.status(400).json({ message: "No se pudieron leer las sugerencias de Menu.", detail: error.message });
  }
});

app.put("/api/menu-suggestions", async (req, res) => {
  try {
    await saveMenuSuggestionLinks({
      idPlatoFuerte: req.body?.id_plato_fuerte,
      idPreparacion: req.body?.id_preparacion,
      salsaIds: req.body?.salsaIds,
      postreIds: req.body?.postreIds,
      guarnicionIds: req.body?.guarnicionIds,
      bebidaIds: req.body?.bebidaIds,
      montajeTipoIds: req.body?.montajeTipoIds,
      montajeAdicionalIds: req.body?.montajeAdicionalIds,
    });
    emitServerChange('menu_suggestions', 'updated', {});
    return res.json({ ok: true });
  } catch (error) {
    return res.status(400).json({ message: "No se pudieron guardar las sugerencias de Menu.", detail: error.message });
  }
});

app.get("/api/anticipos/historial/:eventId", async (req, res) => {
  const eventId = str(req.params.eventId || "").trim();
  if (!eventId) return res.status(400).json({ message: "eventId requerido." });
  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query(
      "SELECT id, id_anticipo, id_evento, accion, id_usuario_actor, nombre_usuario_actor, detalle, creado_en_iso FROM historial_anticipos WHERE id_evento = ? ORDER BY creado_en_iso DESC, creado_en DESC",
      [eventId]
    );
    const result = rows.map(r => ({
      id: str(r.id),
      advanceId: str(r.id_anticipo),
      action: str(r.accion),
      actorId: str(r.id_usuario_actor || ""),
      actorName: str(r.nombre_usuario_actor || ""),
      detail: str(r.detalle || ""),
      createdAt: str(r.creado_en_iso || ""),
    }));
    return res.json(result);
  } catch (error) {
    console.error("Error al obtener historial_anticipos:", error.message);
    return res.status(500).json({ message: error.message });
  } finally {
    if (conn) conn.release();
  }
});

// === ENDPOINTS ATÓMICOS DE ANTICIPOS / ABONOS ===
app.get("/api/events/:eventId/anticipos", async (req, res) => {
  const eventId = str(req.params.eventId || "").trim();
  if (!eventId) return res.status(400).json({ message: "eventId requerido." });
  const baseId = eventId.replace(/_(s|slot)\d+_\d{6,}$/, "");
  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query(
      `SELECT id, id_evento, fecha_anticipo, monto, tipo_pago, descripcion, numero_boleta,
              id_usuario_creador, nombre_usuario_creador, nombre_evidencia, tipo_evidencia,
              (datos_evidencia IS NOT NULL AND datos_evidencia != '') AS has_evidencia,
              creado_en_iso, editado_por_id, editado_por_nombre, editado_en_iso
       FROM anticipos_evento
       WHERE id_evento = ? OR id_evento = ?
       ORDER BY fecha_anticipo DESC, creado_en_iso DESC, id DESC`,
      [eventId, baseId]
    );

    const advances = rows.map((r) => {
      let dStr = "";
      if (r.fecha_anticipo) {
        if (typeof r.fecha_anticipo === "string") {
          dStr = r.fecha_anticipo.slice(0, 10);
        } else if (r.fecha_anticipo instanceof Date) {
          dStr = r.fecha_anticipo.toISOString().slice(0, 10);
        } else {
          dStr = String(r.fecha_anticipo).slice(0, 10);
        }
      }
      return {
        id: str(r.id),
        date: dStr,
        amount: Number(r.monto || 0),
        paymentType: str(r.tipo_pago || "Efectivo"),
        voucherNumber: str(r.numero_boleta || ""),
        description: str(r.descripcion || ""),
        createdByUserId: str(r.id_usuario_creador || ""),
        createdByName: str(r.nombre_usuario_creador || ""),
        createdAt: str(r.creado_en_iso || ""),
        editedByUserId: str(r.editado_por_id || ""),
        editedByName: str(r.editado_por_nombre || ""),
        editedAt: str(r.editado_en_iso || ""),
        evidenceDataUrl: r.has_evidencia ? `/api/anticipos/${r.id}/evidencia` : "",
        evidenceName: str(r.nombre_evidencia || ""),
        evidenceType: str(r.tipo_evidencia || ""),
      };
    });

    const historyRows = await conn.query(
      `SELECT id, id_anticipo, id_evento, accion, id_usuario_actor, nombre_usuario_actor, detalle, creado_en_iso
       FROM historial_anticipos
       WHERE id_evento = ? OR id_evento = ?
       ORDER BY creado_en_iso DESC, id DESC`,
      [eventId, baseId]
    );
    const advanceLogs = historyRows.map((h) => ({
      id: str(h.id),
      advanceId: str(h.id_anticipo),
      tone: str(h.accion),
      actorId: str(h.id_usuario_actor || ""),
      actorName: str(h.nombre_usuario_actor || "Sistema"),
      change: str(h.detalle || ""),
      at: str(h.creado_en_iso || ""),
    }));

    const evRows = await conn.query(
      `SELECT cotizacion_json FROM eventos WHERE id = ? OR id = ? LIMIT 1`,
      [baseId, eventId]
    );
    let totalContratado = 0;
    if (evRows.length && evRows[0].cotizacion_json) {
      try {
        const q = typeof evRows[0].cotizacion_json === "string" ? JSON.parse(evRows[0].cotizacion_json) : evRows[0].cotizacion_json;
        normalizeQuoteFinancials(q);
        totalContratado = Number(q.totalGtq || q.total || 0);
      } catch (_) {}
    }
    const totalAbonado = advances.reduce((sum, a) => sum + (Number(a.amount) || 0), 0);
    const saldoPendiente = Math.max(0, totalContratado - totalAbonado);
    const saldoAFavor = Math.max(0, totalAbonado - totalContratado);

    return res.json({
      advances,
      advanceLogs,
      summary: {
        totalContratado,
        totalAbonado,
        saldoPendiente,
        saldoAFavor,
      },
    });
  } catch (error) {
    console.error("Error en GET /api/events/:eventId/anticipos:", error);
    return res.status(500).json({ message: "Error al consultar anticipos.", detail: error.message });
  } finally {
    if (conn) conn.release();
  }
});

app.post("/api/events/:eventId/anticipos", async (req, res) => {
  const eventId = str(req.params.eventId || "").trim();
  if (!eventId) return res.status(400).json({ message: "eventId requerido." });
  const baseId = eventId.replace(/_(s|slot)\d+_\d{6,}$/, "");
  const body = req.body || {};
  const amount = Math.max(0, Number(body.amount || 0));
  if (amount <= 0) {
    return res.status(400).json({ message: "El monto del anticipo debe ser mayor a 0." });
  }

  const advId = str(body.id || "").trim() || `adv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const dateVal = asDate(body.date || new Date().toISOString().slice(0, 10));
  const paymentType = str(body.paymentType || "Efectivo").trim();
  const voucherNumber = str(body.voucherNumber || "").trim();
  const description = str(body.description || "").trim();
  const createdByUserId = str(body.createdByUserId || "").trim() || null;
  const createdByName = str(body.createdByName || "").trim() || "Sistema";
  const nowIso = str(body.createdAt || new Date().toISOString()).trim();

  let datosEvidencia = null;
  const incomingEvidence = str(body.evidenceDataUrl || "").trim();
  if (incomingEvidence.startsWith("data:")) {
    datosEvidencia = incomingEvidence;
  }
  const evidenceName = str(body.evidenceName || "").trim() || null;
  const evidenceType = str(body.evidenceType || "").trim() || null;

  let conn;
  try {
    conn = await pool.getConnection();

    await conn.query(
      `INSERT INTO anticipos_evento
        (id, id_evento, fecha_anticipo, monto, tipo_pago, descripcion, numero_boleta, id_usuario_creador, nombre_usuario_creador, nombre_evidencia, tipo_evidencia, datos_evidencia, creado_en_iso)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        fecha_anticipo = VALUES(fecha_anticipo),
        monto = VALUES(monto),
        tipo_pago = VALUES(tipo_pago),
        descripcion = VALUES(descripcion),
        numero_boleta = VALUES(numero_boleta),
        nombre_evidencia = VALUES(nombre_evidencia),
        tipo_evidencia = VALUES(tipo_evidencia),
        datos_evidencia = COALESCE(VALUES(datos_evidencia), anticipos_evento.datos_evidencia)`,
      [advId, baseId, dateVal, amount, paymentType, description || null, voucherNumber || null, createdByUserId, createdByName, evidenceName, evidenceType, datosEvidencia, nowIso]
    );

    const logId = `ha_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const logDetail = `Registrado abono de Q ${amount.toFixed(2)} (${paymentType}${voucherNumber ? ` #${voucherNumber}` : ""}) - Aplicado por: ${createdByName}${description ? ` - ${description}` : ""}`;
    await conn.query(
      `INSERT INTO historial_anticipos
        (id, id_anticipo, id_evento, accion, id_usuario_actor, nombre_usuario_actor, detalle, creado_en_iso)
       VALUES (?, ?, ?, 'added', ?, ?, ?, ?)`,
      [logId, advId, baseId, createdByUserId, createdByName, logDetail, nowIso]
    );

    const evRows = await conn.query(`SELECT id, cotizacion_json FROM eventos WHERE id = ? OR id = ?`, [baseId, eventId]);
    for (const evRow of evRows) {
      if (evRow.cotizacion_json) {
        try {
          const q = typeof evRow.cotizacion_json === "string" ? JSON.parse(evRow.cotizacion_json) : evRow.cotizacion_json;
          normalizeQuoteFinancials(q);
          if (!Array.isArray(q.advances)) q.advances = [];
          const existingIdx = q.advances.findIndex(a => str(a.id) === advId);
          const advanceObj = {
            id: advId,
            date: dateVal,
            amount,
            paymentType,
            voucherNumber,
            description,
            createdByUserId,
            createdByName,
            createdAt: nowIso,
            evidenceDataUrl: datosEvidencia ? `/api/anticipos/${advId}/evidencia` : (body.evidenceDataUrl || ""),
            evidenceName,
            evidenceType
          };
          if (existingIdx >= 0) {
            q.advances[existingIdx] = advanceObj;
          } else {
            q.advances.unshift(advanceObj);
          }
          if (!Array.isArray(q.advanceLogs)) q.advanceLogs = [];
          q.advanceLogs.unshift({
            at: nowIso,
            tone: "added",
            actorId: createdByUserId,
            actorName: createdByName,
            change: logDetail
          });
          await conn.query(`UPDATE eventos SET cotizacion_json = ? WHERE id = ?`, [JSON.stringify(q), evRow.id]);
        } catch (_) {}
      }
    }

    await conn.query(
      `UPDATE posibles_ventas
          SET primer_seguimiento_en = COALESCE(primer_seguimiento_en, CURRENT_TIMESTAMP),
              ultimo_seguimiento_en = CURRENT_TIMESTAMP
        WHERE evento_id IS NOT NULL
          AND (
            evento_id = ?
            OR evento_id = ?
            OR evento_id = SUBSTRING_INDEX(?, '_s', 1)
            OR SUBSTRING_INDEX(evento_id, '_s', 1) = ?
          )`,
      [eventId, baseId, eventId, baseId]
    ).catch(() => {});

    if (io) {
      io.emit("state-updated", { timestamp: Date.now(), entity: "advances", eventId });
      io.emit("event-advances-updated", { eventId, baseId, advanceId: advId, action: "added" });
    }

    return res.json({
      success: true,
      advance: {
        id: advId,
        date: dateVal,
        amount,
        paymentType,
        voucherNumber,
        description,
        createdByUserId,
        createdByName,
        createdAt: nowIso,
        evidenceDataUrl: datosEvidencia ? `/api/anticipos/${advId}/evidencia` : (body.evidenceDataUrl || ""),
        evidenceName,
        evidenceType
      }
    });
  } catch (error) {
    console.error("Error en POST /api/events/:eventId/anticipos:", error);
    return res.status(500).json({ message: "Error al guardar anticipo.", detail: error.message });
  } finally {
    if (conn) conn.release();
  }
});

app.put("/api/events/:eventId/anticipos/:advanceId", async (req, res) => {
  const eventId = str(req.params.eventId || "").trim();
  const advanceId = str(req.params.advanceId || "").trim();
  if (!eventId || !advanceId) return res.status(400).json({ message: "eventId y advanceId requeridos." });
  const baseId = eventId.replace(/_(s|slot)\d+_\d{6,}$/, "");
  const body = req.body || {};
  const amount = Math.max(0, Number(body.amount || 0));
  if (amount <= 0) {
    return res.status(400).json({ message: "El monto del anticipo debe ser mayor a 0." });
  }

  const dateVal = asDate(body.date || new Date().toISOString().slice(0, 10));
  const paymentType = str(body.paymentType || "Efectivo").trim();
  const voucherNumber = str(body.voucherNumber || "").trim();
  const description = str(body.description || "").trim();
  const actorId = str(body.actorId || body.editedByUserId || "").trim() || null;
  const actorName = str(body.actorName || body.editedByName || "").trim() || "Sistema";
  const nowIso = new Date().toISOString();

  let conn;
  try {
    conn = await pool.getConnection();

    const incomingEvidence = str(body.evidenceDataUrl || "").trim();
    let evidenceUpdateSql = "";
    const params = [dateVal, amount, paymentType, description || null, voucherNumber || null, actorId, actorName, nowIso];

    if (incomingEvidence.startsWith("data:")) {
      evidenceUpdateSql = ", datos_evidencia = ?, nombre_evidencia = ?, tipo_evidencia = ?";
      params.push(incomingEvidence, str(body.evidenceName || "").trim() || null, str(body.evidenceType || "").trim() || null);
    } else if (body.removeEvidence === true) {
      evidenceUpdateSql = ", datos_evidencia = NULL, nombre_evidencia = NULL, tipo_evidencia = NULL";
    }

    params.push(advanceId, baseId, eventId);

    await conn.query(
      `UPDATE anticipos_evento
       SET fecha_anticipo = ?,
           monto = ?,
           tipo_pago = ?,
           descripcion = ?,
           numero_boleta = ?,
           editado_por_id = ?,
           editado_por_nombre = ?,
           editado_en_iso = ?
           ${evidenceUpdateSql}
       WHERE id = ? AND (id_evento = ? OR id_evento = ?)`,
      params
    );

    const logId = `ha_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const logDetail = `Actualizado abono: Q ${amount.toFixed(2)} (${paymentType}${voucherNumber ? ` #${voucherNumber}` : ""}) - Modificado por: ${actorName}${description ? ` - ${description}` : ""}`;
    await conn.query(
      `INSERT INTO historial_anticipos
        (id, id_anticipo, id_evento, accion, id_usuario_actor, nombre_usuario_actor, detalle, creado_en_iso)
       VALUES (?, ?, ?, 'edited', ?, ?, ?, ?)`,
      [logId, advanceId, baseId, actorId, actorName, logDetail, nowIso]
    );

    const evRows = await conn.query(`SELECT id, cotizacion_json FROM eventos WHERE id = ? OR id = ?`, [baseId, eventId]);
    for (const evRow of evRows) {
      if (evRow.cotizacion_json) {
        try {
          const q = typeof evRow.cotizacion_json === "string" ? JSON.parse(evRow.cotizacion_json) : evRow.cotizacion_json;
          normalizeQuoteFinancials(q);
          if (Array.isArray(q.advances)) {
            const idx = q.advances.findIndex(a => str(a.id) === advanceId);
            if (idx >= 0) {
              q.advances[idx] = {
                ...q.advances[idx],
                date: dateVal,
                amount,
                paymentType,
                voucherNumber,
                description,
                editedByUserId: actorId,
                editedByName: actorName,
                editedAt: nowIso,
              };
              if (incomingEvidence.startsWith("data:")) {
                q.advances[idx].evidenceDataUrl = `/api/anticipos/${advanceId}/evidencia`;
                q.advances[idx].evidenceName = str(body.evidenceName || "").trim();
                q.advances[idx].evidenceType = str(body.evidenceType || "").trim();
              } else if (body.removeEvidence === true) {
                q.advances[idx].evidenceDataUrl = "";
                q.advances[idx].evidenceName = "";
                q.advances[idx].evidenceType = "";
              }
            }
          }
          if (!Array.isArray(q.advanceLogs)) q.advanceLogs = [];
          q.advanceLogs.unshift({
            at: nowIso,
            tone: "edited",
            actorId,
            actorName,
            change: logDetail
          });
          await conn.query(`UPDATE eventos SET cotizacion_json = ? WHERE id = ?`, [JSON.stringify(q), evRow.id]);
        } catch (_) {}
      }
    }

    await conn.query(
      `UPDATE posibles_ventas
          SET primer_seguimiento_en = COALESCE(primer_seguimiento_en, CURRENT_TIMESTAMP),
              ultimo_seguimiento_en = CURRENT_TIMESTAMP
        WHERE evento_id IS NOT NULL
          AND (
            evento_id = ?
            OR evento_id = ?
            OR evento_id = SUBSTRING_INDEX(?, '_s', 1)
            OR SUBSTRING_INDEX(evento_id, '_s', 1) = ?
          )`,
      [eventId, baseId, eventId, baseId]
    ).catch(() => {});

    if (io) {
      io.emit("state-updated", { timestamp: Date.now(), entity: "advances", eventId });
      io.emit("event-advances-updated", { eventId, baseId, advanceId, action: "edited" });
    }

    return res.json({ success: true, advanceId });
  } catch (error) {
    console.error("Error en PUT /api/events/:eventId/anticipos/:advanceId:", error);
    return res.status(500).json({ message: "Error al actualizar anticipo.", detail: error.message });
  } finally {
    if (conn) conn.release();
  }
});

app.delete("/api/events/:eventId/anticipos/:advanceId", async (req, res) => {
  const eventId = str(req.params.eventId || "").trim();
  const advanceId = str(req.params.advanceId || "").trim();
  if (!eventId || !advanceId) return res.status(400).json({ message: "eventId y advanceId requeridos." });
  const baseId = eventId.replace(/_(s|slot)\d+_\d{6,}$/, "");
  const body = req.body || {};
  const actorId = str(body.actorId || req.query.actorId || "").trim() || null;
  const actorName = str(body.actorName || req.query.actorName || "Sistema").trim();
  const reason = str(body.reason || req.query.reason || "Eliminado por usuario").trim();
  const nowIso = new Date().toISOString();

  let conn;
  try {
    conn = await pool.getConnection();

    const prevRows = await conn.query(
      `SELECT id, monto, tipo_pago, numero_boleta FROM anticipos_evento WHERE id = ? AND (id_evento = ? OR id_evento = ?)`,
      [advanceId, baseId, eventId]
    );
    const prevAmount = prevRows.length ? Number(prevRows[0].monto || 0) : 0;
    const prevType = prevRows.length ? str(prevRows[0].tipo_pago || "") : "";

    await conn.query(
      `DELETE FROM anticipos_evento WHERE id = ? AND (id_evento = ? OR id_evento = ?)`,
      [advanceId, baseId, eventId]
    );

    const logId = `ha_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const logDetail = `Eliminado abono de Q ${prevAmount.toFixed(2)}${prevType ? ` (${prevType})` : ""}: ${reason} - Por: ${actorName}`;
    await conn.query(
      `INSERT INTO historial_anticipos
        (id, id_anticipo, id_evento, accion, id_usuario_actor, nombre_usuario_actor, detalle, creado_en_iso)
       VALUES (?, ?, ?, 'deleted', ?, ?, ?, ?)`,
      [logId, advanceId, baseId, actorId, actorName, logDetail, nowIso]
    );

    const evRows = await conn.query(`SELECT id, cotizacion_json FROM eventos WHERE id = ? OR id = ?`, [baseId, eventId]);
    for (const evRow of evRows) {
      if (evRow.cotizacion_json) {
        try {
          const q = typeof evRow.cotizacion_json === "string" ? JSON.parse(evRow.cotizacion_json) : evRow.cotizacion_json;
          normalizeQuoteFinancials(q);
          if (Array.isArray(q.advances)) {
            q.advances = q.advances.filter(a => str(a.id) !== advanceId);
          }
          if (!Array.isArray(q.advanceLogs)) q.advanceLogs = [];
          q.advanceLogs.unshift({
            at: nowIso,
            tone: "deleted",
            actorId,
            actorName,
            change: logDetail
          });
          await conn.query(`UPDATE eventos SET cotizacion_json = ? WHERE id = ?`, [JSON.stringify(q), evRow.id]);
        } catch (_) {}
      }
    }

    await conn.query(
      `UPDATE posibles_ventas
          SET primer_seguimiento_en = COALESCE(primer_seguimiento_en, CURRENT_TIMESTAMP),
              ultimo_seguimiento_en = CURRENT_TIMESTAMP
        WHERE evento_id IS NOT NULL
          AND (
            evento_id = ?
            OR evento_id = ?
            OR evento_id = SUBSTRING_INDEX(?, '_s', 1)
            OR SUBSTRING_INDEX(evento_id, '_s', 1) = ?
          )`,
      [eventId, baseId, eventId, baseId]
    ).catch(() => {});

    if (io) {
      io.emit("state-updated", { timestamp: Date.now(), entity: "advances", eventId });
      io.emit("event-advances-updated", { eventId, baseId, advanceId, action: "deleted" });
    }

    return res.json({ success: true, deletedId: advanceId });
  } catch (error) {
    console.error("Error en DELETE /api/events/:eventId/anticipos/:advanceId:", error);
    return res.status(500).json({ message: "Error al eliminar anticipo.", detail: error.message });
  } finally {
    if (conn) conn.release();
  }
});

app.get("/api/reportes/menu-items", async (req, res) => {
  const idsParam = str(req.query.ids || "").trim();
  if (!idsParam) return res.json({});
  const eventIds = idsParam.split(",").map((s) => str(s).trim()).filter(Boolean);
  if (!eventIds.length) return res.json({});
  let conn;
  try {
    conn = await pool.getConnection();
    const placeholders = eventIds.map(() => "?").join(",");
    const [rows] = await conn.query(
      `SELECT i.tipo, i.nombre, SUM(COALESCE(d.cantidad_total,1)) as total
       FROM informes_eventos ie
       JOIN informe_dias_detalle dd ON ie.id = dd.informe_id
       JOIN informe_dia_menu_detalle d ON dd.id = d.dia_id
       JOIN cat_ingredientes i ON d.ingrediente_id = i.id
       WHERE ie.id_ocupacion IN (${placeholders})
       GROUP BY i.tipo, i.nombre
       ORDER BY i.tipo, total DESC`,
      eventIds
    );
    if (!Array.isArray(rows)) return res.json({});
    const result = {};
    for (const r of rows) {
      const tipo = str(r.tipo || "otro").trim();
      if (!result[tipo]) result[tipo] = [];
      result[tipo].push({ nombre: str(r.nombre), total: Number(r.total || 0) });
    }
    return res.json(result);
  } catch (error) {
    console.error("Error en menu-items:", error.message);
    return res.status(500).json({ message: error.message });
  } finally {
    if (conn) conn.release();
  }
});

// Endpoint ligero dedicado para Índice de Satisfacción (evita descargar todo /api/state ~17MB)
app.get("/api/reportes/satisfaccion-data", authenticateJWT, async (req, res) => {
  res.setHeader("Cache-Control", "no-cache");
  let conn;
  try {
    conn = await pool.getConnection();
    const [chRows, kvRows] = await Promise.all([
      conn.query("SELECT id_evento, checklist_json FROM checklists_evento"),
      conn.query("SELECT clave, valor_json FROM app_state_kv WHERE clave IN ('checklistTemplates', 'eventChecklists')"),
    ]);

    let checklistTemplates = [];
    const tplRow = kvRows.find((r) => str(r.clave) === "checklistTemplates");
    if (tplRow?.valor_json) {
      try {
        const parsed = JSON.parse(str(tplRow.valor_json));
        checklistTemplates = Array.isArray(parsed) ? parsed : [];
      } catch (_) {}
    }

    const compactTab = (tabObj) => {
      if (!tabObj || typeof tabObj !== "object") return undefined;
      return {
        templateId: tabObj.templateId,
        templateIds: Array.isArray(tabObj.templateIds) ? tabObj.templateIds : undefined,
        items: Array.isArray(tabObj.items) ? tabObj.items : [],
      };
    };

    const eventChecklists = {};
    if (Array.isArray(chRows) && chRows.length > 0) {
      for (const r of chRows) {
        try {
          const raw = typeof r.checklist_json === "string" ? JSON.parse(r.checklist_json) : r.checklist_json;
          if (!raw || typeof raw !== "object") continue;
          const compact = {};
          if (raw.evaluacion) compact.evaluacion = compactTab(raw.evaluacion);
          if (raw.operativa) compact.operativa = compactTab(raw.operativa);
          if (Array.isArray(raw.items)) compact.items = raw.items;
          eventChecklists[r.id_evento] = compact;
        } catch (_) {}
      }
    } else {
      const ecRow = kvRows.find((r) => str(r.clave) === "eventChecklists");
      if (ecRow?.valor_json) {
        try {
          const parsed = JSON.parse(str(ecRow.valor_json));
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            for (const [evtId, raw] of Object.entries(parsed)) {
              if (!raw || typeof raw !== "object") continue;
              const compact = {};
              if (raw.evaluacion) compact.evaluacion = compactTab(raw.evaluacion);
              if (raw.operativa) compact.operativa = compactTab(raw.operativa);
              if (Array.isArray(raw.items)) compact.items = raw.items;
              eventChecklists[evtId] = compact;
            }
          }
        } catch (_) {}
      }
    }

    return res.json({ eventChecklists, checklistTemplates });
  } catch (error) {
    console.error("Error en /api/reportes/satisfaccion-data:", error.message);
    return res.status(500).json({ message: error.message });
  } finally {
    if (conn) conn.release();
  }
});

app.put("/api/state", authenticateJWT, async (req, res) => {
  console.log(`[${new Date().toLocaleTimeString()}] 💾 PUT /api/state - Solicitud de guardado recibida. Sincronizando con MariaDB...`);
  const nextState = req.body && req.body.state;
  if (!nextState || typeof nextState !== "object" || Array.isArray(nextState)) {
    console.error(`[${new Date().toLocaleTimeString()}] ❌ Body inválido recibido en PUT /api/state.`);
    return res.status(400).json({ message: "Body invalido. Use { state: {...} }." });
  }

  try {
    // 🛡️ SEGURIDAD: Una sola lectura del estado actual para merge + writeStateToTables
    let mergedState = { ...nextState };
    let currentResult = null;
    try {
      currentResult = await readStateFromTables();
      if (currentResult && currentResult.state) {
        const current = currentResult.state;
        for (const [key, value] of Object.entries(current)) {
          if (!(key in nextState)) {
            mergedState[key] = value;
          }
        }
        console.log(`[${new Date().toLocaleTimeString()}] 🛡️ Merge: ${Object.keys(nextState).length} claves request + preservadas ${Object.keys(current).length - Object.keys(nextState).length} de BD.`);
      }
    } catch (err) {
      console.warn("⚠️ No se pudo leer estado actual para merge, usando solo request:", err.message);
    }

    // Pasar currentResult directamente a writeStateToTables para evitar doble consulta a la BD
    await writeStateToTables(mergedState, currentResult);
    console.log(`[${new Date().toLocaleTimeString()}] ✅ ¡Éxito! BD actualizada (${(mergedState.events?.length || nextState.events?.length || 0)} eventos).`);

    // Limpieza de notificaciones de "posible_venta" ligadas a reservas que
    // pasaron a Seguimiento (persistencia hasta Seguimiento, ver plan).
    // Best-effort: si falla, el filtro del GET las oculta igual.
    const prevState = currentResult && currentResult.state ? currentResult.state : null;
    if (prevState) {
      try {
        await cleanupNotificacionesPorSeguimiento(prevState, mergedState);
      } catch (err) {
        console.warn('⚠️ cleanupNotificacionesPorSeguimiento falló:', err.message || err);
      }
    }

    // Emitir actualización vía Socket.io en tiempo real a todos los clientes
    if (io) {
      io.emit("state-updated", { timestamp: Date.now() });
      console.log(`[${new Date().toLocaleTimeString()}] 📡 Evento 'state-updated' emitido vía Socket.io a los clientes.`);
    }

    return res.json({ ok: true });
  } catch (error) {
    console.error(`[${new Date().toLocaleTimeString()}] ❌ Error crítico al escribir en MariaDB:`, sanitizeForLog(error));
    return res.status(500).json({ message: "No se pudo guardar en tablas reales.", detail: error.message });
  }
});

// ==========================================
// DISCOUNT AUTHORIZATION ROUTES
// ==========================================

// Solicitar o actualizar autorización de descuento
app.post("/api/discount-auth/solicitar", async (req, res) => {
  const { eventoId, cotizacionId, tipoDescuento, valorDescuento, montoDescuento, solicitanteId, eventoNombre, eventoCliente, eventoFecha, eventoSalon, eventoTotal } = req.body;
  if (!eventoId || !solicitanteId) return res.status(400).json({ message: "Faltan datos requeridos (eventoId y solicitanteId)" });

  const cleanNum = (val) => {
    const n = Number(val);
    return Number.isFinite(n) ? n : 0;
  };

  let conn;
  try {
    conn = await pool.getConnection();

    // Verificar si ya existe una solicitud PENDIENTE para este evento
    const existingRows = await conn.query(
      "SELECT id, monto_descuento, valor_descuento, tipo_descuento FROM solicitudes_autorizacion WHERE evento_id = ? AND estado = 'pendiente' ORDER BY fecha_solicitud DESC LIMIT 1",
      [str(eventoId).slice(0, 120)]
    );

    let solicitudId;
    let isUpdated = false;
    let prevMonto = null;

    if (existingRows && existingRows.length > 0) {
      // Reemplazo/actualización atómica de la solicitud pendiente existente
      solicitudId = Number(existingRows[0].id);
      prevMonto = Number(existingRows[0].monto_descuento || 0);
      isUpdated = true;

      await conn.query(
        `UPDATE solicitudes_autorizacion SET
          cotizacion_id = ?,
          solicitante_id = ?,
          tipo_descuento = ?,
          valor_descuento = ?,
          monto_descuento = ?,
          monto_anterior = ?,
          editado = 1,
          evento_nombre = ?,
          evento_cliente = ?,
          evento_fecha = ?,
          evento_salon = ?,
          evento_total = ?,
          fecha_solicitud = NOW()
         WHERE id = ?`,
        [
          str(cotizacionId).slice(0, 120) || null,
          str(solicitanteId).slice(0, 120),
          str(tipoDescuento || 'AMOUNT').toUpperCase() === 'PERCENT' ? 'PERCENT' : 'AMOUNT',
          cleanNum(valorDescuento),
          cleanNum(montoDescuento),
          prevMonto,
          str(eventoNombre).slice(0, 200) || '',
          str(eventoCliente).slice(0, 200) || '',
          str(eventoFecha).slice(0, 20) || '',
          str(eventoSalon).slice(0, 100) || '',
          cleanNum(eventoTotal),
          solicitudId
        ]
      );
    } else {
      // Nueva solicitud
      const result = await conn.query(
        `INSERT INTO solicitudes_autorizacion
          (evento_id, cotizacion_id, solicitante_id, tipo_descuento, valor_descuento, monto_descuento, estado, editado, evento_nombre, evento_cliente, evento_fecha, evento_salon, evento_total)
         VALUES (?, ?, ?, ?, ?, ?, 'pendiente', 0, ?, ?, ?, ?, ?)`,
        [
          str(eventoId).slice(0, 120),
          str(cotizacionId).slice(0, 120) || null,
          str(solicitanteId).slice(0, 120),
          str(tipoDescuento || 'AMOUNT').toUpperCase() === 'PERCENT' ? 'PERCENT' : 'AMOUNT',
          cleanNum(valorDescuento),
          cleanNum(montoDescuento),
          str(eventoNombre).slice(0, 200) || '',
          str(eventoCliente).slice(0, 200) || '',
          str(eventoFecha).slice(0, 20) || '',
          str(eventoSalon).slice(0, 100) || '',
          cleanNum(eventoTotal)
        ]
      );
      solicitudId = Number(result.insertId);
    }

    // Notificar a todos los usuarios autorizadores vía socket
    if (io) {
      try {
        const autorizadores = await conn.query(
          "SELECT id, nombre_completo FROM usuarios WHERE puede_autorizar_descuento = 1 AND activo = 1 AND id != ?",
          [str(solicitanteId)]
        );
        for (const auth of autorizadores) {
          io.emit('discount-auth-request', {
            solicitudId,
            eventoId: str(eventoId),
            solicitanteId: str(solicitanteId),
            tipoDescuento: str(tipoDescuento || 'AMOUNT'),
            valorDescuento: cleanNum(valorDescuento),
            montoDescuento: cleanNum(montoDescuento),
            montoAnterior: prevMonto,
            editado: isUpdated,
            eventoNombre: str(eventoNombre || ''),
            eventoCliente: str(eventoCliente || ''),
            eventoFecha: str(eventoFecha || ''),
            eventoSalon: str(eventoSalon || ''),
            eventoTotal: cleanNum(eventoTotal),
            autorizadorId: str(auth.id),
          });
        }
        io.emit('discount-auth:count-updated');
      } catch (socketErr) {
        console.warn('[DISCOUNT-AUTH] Advertencia emitiendo socket discount-auth-request:', socketErr.message);
      }
    }

    return res.json({ ok: true, solicitudId, isUpdated, prevMonto });
  } catch (error) {
    console.error('[DISCOUNT-AUTH] Error al solicitar:', error.message);
    return res.status(500).json({ message: error.message });
  } finally {
    if (conn) conn.release();
  }
});

// Cancelar una solicitud pendiente (retractación por parte del vendedor)
app.post("/api/discount-auth/cancelar", async (req, res) => {
  const { eventoId, solicitanteId } = req.body;
  if (!eventoId) return res.status(400).json({ message: "eventoId requerido" });

  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query(
      "SELECT id, evento_nombre, monto_descuento FROM solicitudes_autorizacion WHERE evento_id = ? AND estado = 'pendiente'",
      [str(eventoId)]
    );

    if (!rows || rows.length === 0) {
      return res.json({ ok: true, message: "No había solicitudes pendientes" });
    }

    const solicitudId = Number(rows[0].id);
    await conn.query(
      "UPDATE solicitudes_autorizacion SET estado = 'cancelado', respuesta_motivo = 'Cancelado por el vendedor', fecha_respuesta = NOW() WHERE id = ?",
      [solicitudId]
    );

    if (io) {
      io.emit('discount-auth-canceled', {
        solicitudId,
        eventoId: str(eventoId),
        solicitanteId: str(solicitanteId || ''),
        eventoNombre: str(rows[0].evento_nombre || ''),
      });
      io.emit('discount-auth:count-updated');
    }

    return res.json({ ok: true, solicitudId });
  } catch (err) {
    console.error('[DISCOUNT-AUTH] Error al cancelar:', err.message);
    return res.status(500).json({ message: err.message });
  } finally {
    if (conn) conn.release();
  }
});

// Responder a una solicitud (aprobar/rechazar)
app.post("/api/discount-auth/responder", async (req, res) => {
  const { solicitudId, autorizadorId, estado, motivo } = req.body;
  if (!solicitudId || !autorizadorId || !estado) return res.status(400).json({ message: "Faltan datos" });
  if (!['aprobado', 'rechazado'].includes(estado)) return res.status(400).json({ message: "Estado inválido" });
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.query(
      `UPDATE solicitudes_autorizacion SET estado = ?, autorizador_id = ?, respuesta_motivo = ?, fecha_respuesta = NOW() WHERE id = ? AND estado = 'pendiente'`,
      [estado, autorizadorId, motivo || null, solicitudId]
    );
    // Obtener la solicitud actualizada para notificar al solicitante
    const rows = await conn.query("SELECT * FROM solicitudes_autorizacion WHERE id = ?", [solicitudId]);
    const solicitud = rows && rows[0];
    if (solicitud) {
      // Buscar información del solicitante y autorizador
      const solicitanteRows = await conn.query("SELECT id, correo, nombre_completo FROM usuarios WHERE id = ?", [solicitud.solicitante_id]);
      const solicitanteUser = solicitanteRows?.[0];
      const autorizadorRows = await conn.query("SELECT id, correo, nombre_completo FROM usuarios WHERE id = ?", [autorizadorId]);
      const autorizadorUser = autorizadorRows?.[0];

      if (io) {
        io.emit('discount-auth-response', {
          solicitudId: Number(solicitud.id),
          eventoId: str(solicitud.evento_id),
          solicitanteId: str(solicitud.solicitante_id),
          solicitanteCorreo: str(solicitanteUser?.correo || ''),
          solicitanteNombre: str(solicitanteUser?.nombre_completo || 'Vendedor'),
          autorizadorId: str(autorizadorId),
          autorizadorNombre: str(autorizadorUser?.nombre_completo || 'Administración'),
          estado: str(solicitud.estado),
          motivo: solicitud.respuesta_motivo || null,
          tipoDescuento: str(solicitud.tipo_descuento),
          valorDescuento: Number(solicitud.valor_descuento),
          montoDescuento: Number(solicitud.monto_descuento),
          eventoNombre: str(solicitud.evento_nombre || ''),
          eventoCliente: str(solicitud.evento_cliente || ''),
        });
        // Notificar cambio de conteo para actualizar el badge de autorizaciones
        io.emit('discount-auth:count-updated');
      }

      // Enviar Web Push al vendedor solicitante si tiene suscripción push activa
      if (webpush && solicitanteUser) {
        try {
          const pushSubs = await conn.query(
            "SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE usuario_id = ?",
            [str(solicitud.solicitante_id)]
          );
          if (pushSubs && pushSubs.length) {
            const pushTitle = estado === 'aprobado' ? 'Descuento Autorizado' : 'Descuento No Autorizado';
            const pushBody = estado === 'aprobado'
              ? `El descuento para "${solicitud.evento_nombre || 'Evento'}" ha sido autorizado.`
              : `El descuento para "${solicitud.evento_nombre || 'Evento'}" fue rechazado${solicitud.respuesta_motivo ? `: ${solicitud.respuesta_motivo}` : ''}.`;
            const pushPayload = JSON.stringify({
              title: pushTitle,
              body: pushBody,
              icon: '/icons/icon-192.png',
              badge: '/icons/icon-72.png',
              url: `/calendar?search=${encodeURIComponent(solicitud.evento_nombre || '')}`,
              tag: `discount_auth_${solicitud.id}`,
              requireInteraction: true
            });
            for (const subRow of pushSubs) {
              try {
                await webpush.sendNotification({
                  endpoint: subRow.endpoint,
                  keys: { p256dh: subRow.p256dh, auth: subRow.auth }
                }, pushPayload);
              } catch (pushErr) {
                if (pushErr.statusCode === 410) {
                  await conn.query("DELETE FROM push_subscriptions WHERE endpoint = ?", [subRow.endpoint]);
                }
              }
            }
          }
        } catch (pushErr) {
          console.warn('[DISCOUNT-AUTH] Advertencia enviando web push:', pushErr.message);
        }
      }
    }
    return res.json({ ok: true });
  } catch (error) {
    console.error('[DISCOUNT-AUTH] Error al responder:', error.message);
    return res.status(500).json({ message: error.message });
  } finally {
    if (conn) conn.release();
  }
});

// Obtener conteo de solicitudes pendientes para autorizador
app.get("/api/discount-auth/conteo-pendientes", async (req, res) => {
  const userId = req.query.userId;
  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query(
      `SELECT COUNT(*) AS total FROM solicitudes_autorizacion WHERE estado = 'pendiente' ${userId ? 'AND solicitante_id != ?' : ''}`,
      userId ? [userId] : []
    );
    const count = Number(rows[0]?.total || 0);
    return res.json({ count });
  } catch (error) {
    console.error('[DISCOUNT-AUTH] Error al obtener conteo:', error.message);
    return res.status(500).json({ message: error.message });
  } finally {
    if (conn) conn.release();
  }
});

// Obtener solicitudes pendientes para un usuario autorizador
app.get("/api/discount-auth/pendientes", async (req, res) => {
  const userId = req.query.userId;
  let conn;
  try {
    conn = await pool.getConnection();
    const query = `
      SELECT sa.*, 
             COALESCE(u.nombre_completo, sa.solicitante_id) AS solicitante_nombre
        FROM solicitudes_autorizacion sa
        LEFT JOIN usuarios u ON u.id = sa.solicitante_id
       WHERE sa.estado = 'pendiente'
         ${userId ? 'AND sa.solicitante_id != ?' : ''}
       ORDER BY sa.fecha_solicitud DESC
    `;
    const rows = await conn.query(query, userId ? [userId] : []);
    return res.json(rows.map(r => ({
      id: Number(r.id),
      eventoId: str(r.evento_id),
      cotizacionId: str(r.cotizacion_id),
      solicitanteId: str(r.solicitante_id),
      solicitanteNombre: str(r.solicitante_nombre),
      tipoDescuento: str(r.tipo_descuento),
      valorDescuento: Number(r.valor_descuento),
      montoDescuento: Number(r.monto_descuento),
      montoAnterior: Number(r.monto_anterior || 0),
      editado: Boolean(r.editado),
      estado: str(r.estado),
      eventoNombre: str(r.evento_nombre),
      eventoCliente: str(r.evento_cliente),
      eventoFecha: str(r.evento_fecha),
      eventoSalon: str(r.evento_salon),
      eventoTotal: Number(r.evento_total),
      fechaSolicitud: r.fecha_solicitud,
    })));
  } catch (error) {
    console.error('[DISCOUNT-AUTH] Error al obtener pendientes:', error.message);
    return res.status(500).json({ message: error.message });
  } finally {
    if (conn) conn.release();
  }
});

// Obtener historial de solicitudes resueltas (aprobadas y rechazadas)
app.get("/api/discount-auth/historial", async (req, res) => {
  let conn;
  try {
    conn = await pool.getConnection();
    const query = `
      SELECT sa.*, 
             COALESCE(u_sol.nombre_completo, sa.solicitante_id) AS solicitante_nombre,
             COALESCE(u_aut.nombre_completo, sa.autorizador_id) AS autorizador_nombre
        FROM solicitudes_autorizacion sa
        LEFT JOIN usuarios u_sol ON u_sol.id = sa.solicitante_id
        LEFT JOIN usuarios u_aut ON u_aut.id = sa.autorizador_id
       WHERE sa.estado IN ('aprobado', 'rechazado')
       ORDER BY sa.fecha_respuesta DESC, sa.fecha_solicitud DESC
       LIMIT 100
    `;
    const rows = await conn.query(query);
    return res.json(rows.map(r => ({
      id: Number(r.id),
      eventoId: str(r.evento_id),
      cotizacionId: str(r.cotizacion_id),
      solicitanteId: str(r.solicitante_id),
      solicitanteNombre: str(r.solicitante_nombre),
      autorizadorId: str(r.autorizador_id),
      autorizadorNombre: str(r.autorizador_nombre),
      tipoDescuento: str(r.tipo_descuento),
      valorDescuento: Number(r.valor_descuento),
      montoDescuento: Number(r.monto_descuento),
      estado: str(r.estado),
      eventoNombre: str(r.evento_nombre),
      eventoCliente: str(r.evento_cliente),
      eventoFecha: str(r.evento_fecha),
      eventoSalon: str(r.evento_salon),
      eventoTotal: Number(r.evento_total),
      respuestaMotivo: r.respuesta_motivo || null,
      fechaSolicitud: r.fecha_solicitud,
      fechaRespuesta: r.fecha_respuesta,
    })));
  } catch (error) {
    console.error('[DISCOUNT-AUTH] Error al obtener historial:', error.message);
    return res.status(500).json({ message: error.message });
  } finally {
    if (conn) conn.release();
  }
});

// Obtener estado de autorización para un evento
app.get("/api/discount-auth/estado/:eventoId", async (req, res) => {
  const { eventoId } = req.params;
  if (!eventoId) return res.status(400).json({ message: "eventoId requerido" });
  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query(
      `SELECT * FROM solicitudes_autorizacion WHERE evento_id = ? ORDER BY fecha_solicitud DESC LIMIT 1`,
      [eventoId]
    );
    if (!rows.length) return res.json(null);
    const r = rows[0];
    return res.json({
      id: Number(r.id),
      estado: str(r.estado),
      tipoDescuento: str(r.tipo_descuento),
      valorDescuento: Number(r.valor_descuento),
      montoDescuento: Number(r.monto_descuento),
      montoAnterior: Number(r.monto_anterior || 0),
      editado: Boolean(r.editado),
      solicitanteId: str(r.solicitante_id),
      autorizadorId: str(r.autorizador_id),
      respuestaMotivo: r.respuesta_motivo || null,
      fechaSolicitud: r.fecha_solicitud,
      fechaRespuesta: r.fecha_respuesta,
    });
  } catch (error) {
    console.error('[DISCOUNT-AUTH] Error al obtener estado:', error.message);
    return res.status(500).json({ message: error.message });
  } finally {
    if (conn) conn.release();
  }
});

// ==========================================
// GOOGLE CALENDAR OAUTH2 AUTHENTICATION ROUTES
// ==========================================

function updateEnvFile(key, value) {
  const envPath = path.join(__dirname, ".env");
  let content = "";
  if (fs.existsSync(envPath)) {
    content = fs.readFileSync(envPath, "utf8");
  }

  const regex = new RegExp(`^${key}=.*$`, "m");
  if (regex.test(content)) {
    content = content.replace(regex, `${key}=${value}`);
  } else {
    if (content.endsWith("\n") || content.length === 0) {
      content += `${key}=${value}\n`;
    } else {
      content += `\n${key}=${value}\n`;
    }
  }
  fs.writeFileSync(envPath, content, "utf8");
}

app.get("/auth/google", (req, res) => {
  try {
    const authUrl = getAuthUrl();
    console.log(`[${new Date().toLocaleTimeString()}] 🔗 Redirigiendo al usuario a la pantalla de consentimiento de Google...`);
    return res.redirect(authUrl);
  } catch (error) {
    console.error("❌ Error al generar URL de autenticación de Google:", error.message);
    return res.status(500).send(`
      <div style="font-family: sans-serif; padding: 40px; text-align: center;">
        <h2 style="color: #dc2626;">Error al iniciar la autenticación</h2>
        <p>${error.message}</p>
        <p>Asegúrate de tener configuradas las variables <b>GOOGLE_CLIENT_ID</b> y <b>GOOGLE_CLIENT_SECRET</b> en tu archivo .env.</p>
      </div>
    `);
  }
});

app.get("/auth/google/callback", async (req, res) => {
  const { code } = req.query;
  if (!code) {
    return res.status(400).send("Falta el código de autorización.");
  }

  try {
    const tokens = await handleAuthCallback(code);
    console.log("🔑 Google OAuth Tokens recibidos:", JSON.stringify(tokens, null, 2));
    
    if (tokens.refresh_token) {
      // Guardar automáticamente el refresh_token en el archivo .env
      updateEnvFile("GOOGLE_REFRESH_TOKEN", tokens.refresh_token);
      console.log(`[${new Date().toLocaleTimeString()}] 💾 ¡GOOGLE_REFRESH_TOKEN guardado en .env de forma automática!`);

      return res.send(`
        <!DOCTYPE html>
        <html lang="es">
        <head>
          <meta charset="UTF-8">
          <title>Google Calendar OAuth</title>
          <style>
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              background: linear-gradient(135deg, #0b1c30 0%, #060b13 100%);
              color: #e2e8f0;
              height: 100vh;
              margin: 0;
              display: flex;
              align-items: center;
              justify-content: center;
            }
            .card {
              background: rgba(255, 255, 255, 0.05);
              backdrop-filter: blur(16px);
              border: 1px solid rgba(255, 255, 255, 0.1);
              border-radius: 24px;
              padding: 48px;
              max-width: 500px;
              width: 100%;
              text-align: center;
              box-shadow: 0 20px 50px rgba(0, 0, 0, 0.3);
            }
            h1 {
              font-size: 28px;
              margin-bottom: 16px;
              background: linear-gradient(90deg, #18c5bc 0%, #2563eb 100%);
              -webkit-background-clip: text;
              -webkit-text-fill-color: transparent;
            }
            p {
              line-height: 1.6;
              color: #94a3b8;
            }
            .token-box {
              background: rgba(0, 0, 0, 0.3);
              border: 1px solid rgba(255, 255, 255, 0.05);
              padding: 12px;
              border-radius: 12px;
              font-family: monospace;
              font-size: 13px;
              word-break: break-all;
              margin: 20px 0;
              text-align: left;
              user-select: all;
            }
            .badge {
              display: inline-block;
              padding: 6px 12px;
              border-radius: 20px;
              font-size: 12px;
              font-weight: 800;
              text-transform: uppercase;
              margin-bottom: 20px;
            }
            .badge.success {
              background: rgba(16, 185, 129, 0.15);
              color: #10b981;
              border: 1px solid rgba(16, 185, 129, 0.3);
            }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="badge success">Éxito</div>
            <h1>¡Autenticación Exitosa!</h1>
            <p>Hemos obtenido el <b>refresh_token</b> de Google y lo hemos guardado automáticamente en tu archivo <b>.env</b>.</p>
            <div class="token-box">${tokens.refresh_token}</div>
            <p>Por favor, <b>reinicia tu servidor de Node</b> para cargar las nuevas variables de entorno y activar la sincronización en tiempo real.</p>
          </div>
        </body>
        </html>
      `);
    } else {
      console.warn("⚠️ Google no retornó un refresh_token nuevo (la app ya estaba vinculada anteriormente).");
      return res.send(`
        <!DOCTYPE html>
        <html lang="es">
        <head>
          <meta charset="UTF-8">
          <title>Google Calendar OAuth</title>
          <style>
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              background: linear-gradient(135deg, #0b1c30 0%, #060b13 100%);
              color: #e2e8f0;
              height: 100vh;
              margin: 0;
              display: flex;
              align-items: center;
              justify-content: center;
            }
            .card {
              background: rgba(255, 255, 255, 0.05);
              backdrop-filter: blur(16px);
              border: 1px solid rgba(255, 255, 255, 0.1);
              border-radius: 24px;
              padding: 48px;
              max-width: 500px;
              width: 100%;
              text-align: center;
              box-shadow: 0 20px 50px rgba(0, 0, 0, 0.3);
            }
            h1 {
              font-size: 26px;
              margin-bottom: 16px;
              background: linear-gradient(90deg, #f59e0b 0%, #dc2626 100%);
              -webkit-background-clip: text;
              -webkit-text-fill-color: transparent;
            }
            p {
              line-height: 1.6;
              color: #94a3b8;
            }
            .badge {
              display: inline-block;
              padding: 6px 12px;
              border-radius: 20px;
              font-size: 12px;
              font-weight: 800;
              text-transform: uppercase;
              margin-bottom: 20px;
            }
            .badge.warning {
              background: rgba(245, 158, 11, 0.15);
              color: #f59e0b;
              border: 1px solid rgba(245, 158, 11, 0.3);
            }
            ol {
              text-align: left;
              color: #cbd5e1;
              padding-left: 20px;
              line-height: 1.8;
              font-size: 14px;
            }
            .btn {
              display: inline-block;
              margin-top: 20px;
              padding: 12px 28px;
              background: #f59e0b;
              color: #0b1c30;
              text-decoration: none;
              font-weight: 800;
              border-radius: 12px;
              box-shadow: 0 4px 15px rgba(245, 158, 11, 0.3);
              transition: all 0.2s ease;
            }
            .btn:hover {
              transform: translateY(-2px);
              box-shadow: 0 6px 20px rgba(245, 158, 11, 0.5);
            }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="badge warning">Atención</div>
            <h1>Conexión Parcial</h1>
            <p>Google no ha devuelto un <b>refresh_token</b> nuevo porque tu cuenta ya estaba vinculada anteriormente.</p>
            <p>Para solucionar esto y obtener el token de conexión persistente:</p>
            <ol>
              <li>Ve a <a href="https://myaccount.google.com/connections" target="_blank" style="color: #18c5bc; font-weight: 700;">Conexiones de tu cuenta de Google</a>.</li>
              <li>Busca la aplicación de EMS y haz clic en <b>"Eliminar todo el acceso"</b>.</li>
              <li>Regresa aquí y haz clic en el siguiente botón para volver a autorizar de forma limpia.</li>
            </ol>
            <a href="/auth/google" class="btn">Volver a Intentar</a>
          </div>
        </body>
        </html>
      `);
    }
  } catch (error) {
    console.error("❌ Error en el callback de autenticación de Google:", error.message);
    return res.status(500).send(`Error en el callback de autenticación: ${error.message}`);
  }
});

app.get("/auth/google/sync", async (req, res) => {
  console.log(`[${new Date().toLocaleTimeString()}] 🔄 Iniciando sincronización forzada de todos los eventos desde MariaDB a Google Calendar...`);
  let conn;
  try {
    conn = await pool.getConnection();
    const dbEvents = await conn.query("SELECT id, nombre, fecha_evento FROM eventos");
    console.log(`[DEBUG SYNC] Direct query returned ${dbEvents?.length || 0} rows from 'eventos' table.`);
    if (dbEvents && dbEvents.length > 0) {
      console.log("[DEBUG SYNC] Sample event row:", JSON.stringify(dbEvents[0]));
    }

    const currentState = await readStateFromTables();
    console.log(`[DEBUG SYNC] readStateFromTables result: ${currentState ? "not null" : "null"}`);
    if (currentState) {
      console.log(`[DEBUG SYNC] currentState.state.events.length: ${currentState.state?.events?.length || 0}`);
      console.log(`[DEBUG SYNC] currentState.state.salones.length: ${currentState.state?.salones?.length || 0}`);
    }

    const events = currentState?.state?.events || [];
    
    if (events.length === 0) {
      return res.send(`
        <div style="font-family: sans-serif; padding: 40px; text-align: center; background: #0b1c30; color: #e2e8f0; height: 100vh; display: flex; align-items: center; justify-content: center;">
          <div style="background: rgba(255,255,255,0.05); padding: 40px; border-radius: 20px; border: 1px solid rgba(255,255,255,0.1);">
            <h2>Sincronización Completa</h2>
            <p style="color: #94a3b8;">No se encontraron eventos en la base de datos MariaDB para sincronizar.</p>
            <a href="http://localhost:5173/calendar" style="display: inline-block; margin-top: 20px; padding: 12px 28px; background: #18c5bc; color: #0b1c30; text-decoration: none; font-weight: 800; border-radius: 12px;">Volver al Calendario</a>
          </div>
        </div>
      `);
    }

      // Google Calendar sync desactivado del calendario general.

    return res.send(`
      <!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8">
        <title>Google Calendar Sync</title>
        <style>
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            background: linear-gradient(135deg, #0b1c30 0%, #060b13 100%);
            color: #e2e8f0;
            height: 100vh;
            margin: 0;
            display: flex;
            align-items: center;
            justify-content: center;
          }
          .card {
            background: rgba(255, 255, 255, 0.05);
            backdrop-filter: blur(16px);
            border: 1px solid rgba(255, 255, 255, 0.1);
            border-radius: 24px;
            padding: 48px;
            max-width: 500px;
            width: 100%;
            text-align: center;
            box-shadow: 0 20px 50px rgba(0, 0, 0, 0.3);
          }
          h1 {
            font-size: 28px;
            margin-bottom: 16px;
            background: linear-gradient(90deg, #18c5bc 0%, #2563eb 100%);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
          }
          p {
            line-height: 1.6;
            color: #94a3b8;
          }
          .badge {
            display: inline-block;
            padding: 6px 12px;
            border-radius: 20px;
            font-size: 12px;
            font-weight: 800;
            text-transform: uppercase;
            margin-bottom: 20px;
            background: rgba(24, 197, 188, 0.15);
            color: #18c5bc;
            border: 1px solid rgba(24, 197, 188, 0.3);
          }
          .btn {
            display: inline-block;
            margin-top: 20px;
            padding: 12px 28px;
            background: #18c5bc;
            color: #0b1c30;
            text-decoration: none;
            font-weight: 800;
            border-radius: 12px;
            box-shadow: 0 4px 15px rgba(24, 197, 188, 0.3);
            transition: all 0.2s ease;
          }
          .btn:hover {
            transform: translateY(-2px);
            box-shadow: 0 6px 20px rgba(24, 197, 188, 0.5);
          }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="badge">Sincronización</div>
          <h1>¡Sincronización Completa!</h1>
          <p>Hemos sincronizado exitosamente tus <b>${events.length} eventos anteriores</b> registrados en MariaDB con tu Google Calendar.</p>
          <a href="http://localhost:5173/calendar" class="btn">Volver al Calendario</a>
        </div>
      </body>
      </html>
    `);

  } catch (error) {
    console.error("❌ Error durante la sincronización forzada:", error);
    return res.status(500).send(`Error de sincronización: ${error.message}`);
  } finally {
    if (conn) conn.release();
  }
});

app.post("/api/calendar/invite", async (req, res) => {
  const { date, time, eventName, email, notes, reminderId } = req.body;
  if (!date || !time || !eventName) {
    return res.status(400).json({ error: "Faltan campos requeridos: date, time, eventName" });
  }
  if (!email) {
    return res.status(400).json({ error: "El email del usuario es requerido para crear la cita en Google Calendar" });
  }

  try {
    const result = await createUserReminder({
      userEmail: email,
      eventName,
      date,
      time,
      notes: notes || '',
      reminderId,
    });

    if (!result.ok) {
      return res.status(500).json({ error: "No se pudo crear la cita en Google Calendar" });
    }

    const modeMsg = result.mode === 'direct'
      ? `Cita creada directamente en el calendario de ${email}`
      : `Invitación enviada a ${email} (acepta el email para ver la cita en tu calendario)`;

    console.log(`[${new Date().toLocaleTimeString()}] 📅 ${modeMsg}`);
    return res.json({ ok: true, message: modeMsg, mode: result.mode });
  } catch (error) {
    console.error("❌ Error creando cita en Google Calendar:", error.message);
    return res.status(500).json({ error: "Error creando evento en Google Calendar", details: error.message });
  }
});

app.post("/api/calendar/delete-reminder", async (req, res) => {
  const { reminderId, email } = req.body;
  if (!reminderId) {
    return res.status(400).json({ error: "reminderId es requerido" });
  }

  try {
    const result = await deleteUserReminder(reminderId, email);
    return res.json({ ok: true });
  } catch (error) {
    console.error("❌ Error eliminando cita de Google Calendar:", error.message);
    return res.status(500).json({ error: "Error eliminando cita de Google Calendar", details: error.message });
  }
});

app.get("/manifest.json", (req, res) => {
  res.type("application/manifest+json");
  const fallbackPath = path.join(__dirname, "dist", "manifest.json");
  return res.sendFile(fallbackPath);
});

app.get("/sw.js", (req, res) => {
  res.setHeader("Cache-Control", "no-cache");
  res.type("application/javascript");
  const fallbackPath = path.join(__dirname, "dist", "sw.js");
  return res.sendFile(fallbackPath);
});

// Frontend desactivado en el puerto 3001 para que actúe 100% como API Backend.
// app.use(express.static(path.join(__dirname, "dist")));



// === REGISTRO CENTRALIZADO DE MIGRACIONES ===
// Agregar nuevas funciones ensure* aquí en el orden de ejecución deseado
const MIGRATIONS = [
  { name: 'MigrationLog', fn: ensureMigrationLogTable },
  { name: 'AppStateExtra', fn: ensureAppStateExtraStructure },
  { name: 'ServiceCatalog', fn: ensureServiceCatalogStructure },
  { name: 'ExchangeRateHistoryStructure', fn: ensureExchangeRateHistoryStructure },
  { name: 'PlantillasStructure', fn: ensurePlantillasStructure },
  { name: 'QuoteVersion', fn: ensureQuoteVersionStructure },
  { name: 'EventDateRange', fn: ensureEventDateRangeStructure },
  { name: 'Advances', fn: ensureAdvancesStructure },
  { name: 'MenuMontajeCatalog', fn: ensureMenuMontajeCatalogStructure },
  { name: 'DocumentSequence', fn: ensureDocumentSequenceStructure },
  { name: 'UsersExtended', fn: ensureUsersExtendedStructure },
  { name: 'EquiposTrabajo', fn: ensureEquiposTrabajoStructure },
  { name: 'QuoteItemPKColSize', fn: ensureQuoteItemPrimaryKeyColumnSize },
  { name: 'QuoteItemNombreColSize', fn: ensureQuoteItemNombreColumnSize },
  { name: 'EncargadosEmpresaColSize', fn: ensureEncargadosEmpresaColumnSize },
  { name: 'EmpresasColSize', fn: ensureEmpresasColumnSize },
  { name: 'CotizacionesEventoColSize', fn: ensureCotizacionesEventoColumnSize },
  { name: 'RequiredTables', fn: ensureRequiredTables },
  { name: 'DefaultUserCarlos', fn: ensureDefaultUserCarlos },
  { name: 'DiscountAuth', fn: ensureDiscountAuthStructure },
  { name: 'NotificacionesIndexes', fn: ensureNotificacionesIndexes },
  { name: 'NotificacionesComentarioId', fn: ensureNotificacionesComentarioId },
  { name: 'WebPushSubscriptionsTable', fn: ensurePushSubscriptionsTable },
  { name: 'PaxCompartido', fn: ensurePaxCompartidoStructure },
  { name: 'SlotPax', fn: ensureSlotPaxStructure },
  { name: 'MainSalon', fn: ensureMainSalonStructure },
  { name: 'ManagersFromOwner', fn: ensureManagersFromOwnerMigration },
  { name: 'PosiblesVentas', fn: ensurePosiblesVentasStructure },
  { name: 'PosiblesVentasSeguimiento', fn: ensurePosiblesVentasSeguimiento },
  { name: 'PosiblesVentasEventoId', fn: ensurePosiblesVentasEventoId },
  { name: 'PosiblesVentasSoftDelete', fn: ensurePosiblesVentasSoftDelete },
  { name: 'PosiblesVentasPrimerSeguimiento', fn: ensurePosiblesVentasPrimerSeguimiento },
  { name: 'PosiblesVentasAsignadoEn', fn: ensurePosiblesVentasAsignadoEn },
  { name: 'PosiblesVentasNotificacionesRenombradas', fn: ensurePosiblesVentasNotificacionesRenombradas },
  { name: 'HistorialPosiblesVentas', fn: ensureHistorialPosiblesVentas },
  { name: 'PerformanceIndexes', fn: ensurePerformanceIndexes },
  { name: 'ChecklistsEventoTableAndMigration', fn: ensureChecklistsEventoTableAndMigration },
  { name: 'OcupacionPerformanceIndexes', fn: ensureOcupacionPerformanceIndexes },
  { name: 'UnifyPushSubscriptions', fn: ensureUnifyPushSubscriptions },
  { name: 'RepairDesyncedInformes', fn: ensureRepairDesyncedInformes },
  { name: 'InformeConflictGuardStructure', fn: ensureInformeConflictGuardStructure },
  { name: 'HabitacionesStructure', fn: ensureHabitacionesStructure },
  { name: 'QuotePropinasStructure', fn: ensureQuotePropinasStructure },
  { name: 'CleanPhantomAndContaminatedQuotes', fn: ensureCleanPhantomAndContaminatedQuotes },
];

const CANONICAL_MIGRATIONS = new Set([
  'ensureMigrationLogTable',
  'ensureAppStateExtraStructure',
  'ensureServiceCatalogStructure',
  'ensureExchangeRateHistoryStructure',
  'ensurePlantillasStructure',
  'ensureQuoteVersionStructure',
  'ensureQuotePropinasStructure',
  'ensureEventDateRangeStructure',
  'ensureAdvancesStructure',
  'ensureMenuMontajeCatalogStructure',
  'ensureHabitacionesStructure',
  'ensureDocumentSequenceStructure',
  'ensureUsersExtendedStructure',
  'ensureEquiposTrabajoStructure',
  'ensureQuoteItemPrimaryKeyColumnSize',
  'ensureQuoteItemNombreColumnSize',
  'ensureEncargadosEmpresaColumnSize',
  'ensureEmpresasColumnSize',
  'ensureCotizacionesEventoColumnSize',
  'ensureRequiredTables',
  'ensureDefaultUserCarlos',
  'ensureDiscountAuthStructure',
  'ensureNotificacionesIndexes',
  'ensureNotificacionesComentarioId',
  'ensurePushSubscriptionsTable',
  'ensurePaxCompartidoStructure',
  'ensureSlotPaxStructure',
  'ensureMainSalonStructure',
  'ensureRepairDesyncedInformes',
  'ensureInformeConflictGuardStructure',
  'ensureManagersFromOwnerMigration',
  'ensurePosiblesVentasStructure',
  'ensurePosiblesVentasSeguimiento',
  'ensurePosiblesVentasEventoId',
  'ensurePosiblesVentasSoftDelete',
  'ensurePosiblesVentasPrimerSeguimiento',
  'ensurePosiblesVentasAsignadoEn',
  'ensurePosiblesVentasNotificacionesRenombradas',
  'ensureHistorialPosiblesVentas',
  'ensurePerformanceIndexes',
  'ensureChecklistsEventoTableAndMigration',
  'ensureOcupacionPerformanceIndexes',
  'ensureUnifyPushSubscriptions',
  'ensureCleanPhantomAndContaminatedQuotes',
]);

/**
 * Ejecuta todas las migraciones registradas en MIGRATIONS en orden.
 * Verifica contra CANONICAL_MIGRATIONS que no falte ninguna.
 */
async function runMigrations() {
  const registered = new Set(MIGRATIONS.map(m => m.fn.name));
  const missing = [...CANONICAL_MIGRATIONS].filter(n => !registered.has(n));
  const extra = [...registered].filter(n => !CANONICAL_MIGRATIONS.has(n));
  if (missing.length) {
    console.warn('[MIGRATIONS] \u26a0\ufe0f Faltan migraciones: ' + missing.join(', '));
  }
  if (extra.length) {
    console.warn('[MIGRATIONS] \u26a0\ufe0f Migraciones extra: ' + extra.join(', '));
  }

  // Leer migraciones ya aplicadas desde la BD
  let applied = new Set();
  try {
    const rows = await pool.query('SELECT name FROM migration_log');
    applied = new Set(rows.map(r => String(r.name || '')));
  } catch { /* migration_log aun no existe (primera ejecucion) */ }

  let appliedCount = 0;
  let skippedCount = 0;
  for (const m of MIGRATIONS) {
    if (applied.has(m.name)) {
      skippedCount++;
      continue;
    }
    try {
      console.log('[MIGRATIONS] \u25b6\ufe0f ' + m.name + '...');
      await m.fn();
      try {
        await pool.query(
          'INSERT IGNORE INTO migration_log (name) VALUES (?)',
          [m.name]
        );
      } catch { /* no critico si falla el log */ }
      appliedCount++;
    } catch (err) {
      console.error('[MIGRATIONS] \u274c ' + m.name + ': ' + (err.message || err));
      throw err;
    }
  }
  if (skippedCount > 0) {
    console.log('[MIGRATIONS] \u23ed\ufe0f ' + skippedCount + ' migraciones ya aplicadas, omitidas');
  }
  if (appliedCount === 0) {
    console.log("[MIGRATIONS] ✅ Todas las " + MIGRATIONS.length + " migraciones ya estaban aplicadas");
  } else {
    console.log("[MIGRATIONS] ✅ " + appliedCount + "/" + MIGRATIONS.length + " migraciones ejecutadas");
  }}


async function start() {
  try {
    await runMigrations();

    // Migración: ampliar columna url de informe_imagenes para soportar Base64
    try {
      const [cols] = await pool.query(
        `SELECT COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'informe_imagenes' AND COLUMN_NAME = 'url'`
      );
      const colType = cols[0]?.COLUMN_TYPE?.toLowerCase() || '';
      if (!colType.includes('text')) {
        await pool.query(`ALTER TABLE informe_imagenes MODIFY COLUMN url MEDIUMTEXT NOT NULL`);
        console.log('[MIGRACIÓN] informe_imagenes.url ampliada a MEDIUMTEXT para soportar Base64.');
      }
    } catch (migErr) {
      console.log('[MIGRACIÓN] No se pudo ampliar columna url:', migErr.message);
    }

    // Migración: agregar columna finalizado a recordatorios_evento
    try {
      const finRows = await pool.query(
        `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recordatorios_evento' AND COLUMN_NAME = 'finalizado'`
      );
      if (!finRows || finRows.length === 0) {
        await pool.query(`ALTER TABLE recordatorios_evento ADD COLUMN finalizado TINYINT(1) DEFAULT 0`);
        console.log('[MIGRACIÓN] Columna finalizado agregada a recordatorios_evento.');
      }
    } catch (migErr) {
      console.log('[MIGRACIÓN] No se pudo agregar columna finalizado:', migErr.message);
    }

    // Migración defensiva: asegurar columnas tipo_plantilla e imagen_url en habitacion_catalogos
    try {
      const result = await pool.query(
        `SELECT COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'habitacion_catalogos'`
      );
      const rows = Array.isArray(result) ? (Array.isArray(result[0]) && typeof result[0][0] === 'object' ? result[0] : result) : [];
      const colMap = new Set(rows.map(c => c.COLUMN_NAME));
      if (!colMap.has('tipo_plantilla')) {
        await pool.query(`ALTER TABLE habitacion_catalogos ADD COLUMN tipo_plantilla VARCHAR(50) NOT NULL DEFAULT 'confirmacion' AFTER descripcion`);
        console.log('[MIGRACIÓN] Columna tipo_plantilla agregada a habitacion_catalogos.');
      }
      if (!colMap.has('imagen_url')) {
        await pool.query(`ALTER TABLE habitacion_catalogos ADD COLUMN imagen_url MEDIUMTEXT NULL AFTER plantilla_correo_cuerpo`);
        console.log('[MIGRACIÓN] Columna imagen_url agregada a habitacion_catalogos.');
      } else {
        // Asegurar MEDIUMTEXT para soportar DataURLs de flyers
        try {
          await pool.query(`ALTER TABLE habitacion_catalogos MODIFY COLUMN imagen_url MEDIUMTEXT NULL`);
        } catch (_) {}
      }
    } catch (migErr) {
      console.log('[MIGRACIÓN] Error asegurando columnas en habitacion_catalogos:', migErr.message);
    }

    // Recrear vista tbl_seguimientocotizaciones para incluir Mantenimiento
    try {
      await pool.query(`
        CREATE OR REPLACE VIEW tbl_seguimientocotizaciones AS
        SELECT
          e.id AS Idocupacion,
          e.nombre AS Institucion,
          e.pax AS Pax,
          e.pax_compartido AS PaxCompartido,
          CASE
            WHEN e.estado = 'Confirmado' THEN 4
            WHEN e.estado = 'Pre reserva' OR e.estado = 'Pre-reserva' THEN 7
            WHEN e.estado = 'Mantenimiento' OR e.estado = 'Mantenimiento Realizado' THEN 8
            ELSE 1
          END AS Estatuscotizacion,
          COALESCE(u.nombre, e.id_usuario) AS Vendedor,
          e.fecha_evento AS FechaEvento,
          e.fecha_fin_reserva AS FechaSalida,
          e.hora_inicio AS HoraI,
          e.hora_fin AS HoraF,
          CASE WHEN c.tipo_evento IN ('Social','Corporativo','Individual') THEN c.tipo_evento ELSE 'Social' END AS TipoEvento,
          c.telefono AS Telefono,
          e.nombre_salon AS Salon,
          e.salon_principal AS SalonPrincipal,
          c.nombre_encargado AS EncargadoEvento,
          c.codigo AS NoDoc
        FROM eventos e
        LEFT JOIN cotizaciones_evento c ON e.id = c.id_evento
        LEFT JOIN usuarios u ON e.id_usuario = u.id
      `);
      console.log('[MIGRACIÓN] Vista tbl_seguimientocotizaciones actualizada (incluye Mantenimiento como 8).');
    } catch (viewErr) {
      console.log('[MIGRACIÓN] No se pudo recrear vista tbl_seguimientocotizaciones:', viewErr.message);
    }

    // Crear directorio de uploads para imágenes de informes si no existe
    const uploadsDir = path.join(__dirname, "uploads");
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
    app.use("/uploads", express.static(uploadsDir));
    // Log de solicitudes de archivos de plantillas (encabezados, etc.)
    app.use("/templates", (req, res, next) => {
      const tmplPath = path.join(__dirname, "public/templates", req.path);
      const tmplExists = fs.existsSync(tmplPath);
      console.log(`[TEMPLATES] ${tmplExists ? '✓' : '✗'} ${req.path}${tmplExists ? '' : ' — ¡NO ENCONTRADO!'}`);
      next();
    });
    app.use("/templates", express.static(path.join(__dirname, "public/templates")));

    const server = http.createServer(app);
    io = new Server(server, {
      cors: {
        origin: (origin, callback) => {
          if (!origin) return callback(null, true);
          if (origin.startsWith('http://localhost') || origin.startsWith('http://127.0.0.1') || origin.includes('jardinesdellago.com')) {
            return callback(null, true);
          }
          return callback(null, false);
        },
        methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
        credentials: true
      }
    });

    app.use((req, res, next) => {
      req.io = io;
      next();
    });

    io.use((socket, next) => {
      try {
        const token = socket.handshake?.auth?.token || socket.handshake?.headers?.authorization?.replace(/^Bearer\s+/i, '');
        if (token) {
          try {
            socket.user = jwt.verify(token, JWT_SECRET);
          } catch (_) {
            socket.user = null;
          }
        }
      } catch (_) {}
      next();
    });

    io.on("connection", (socket) => {
      try {
        if (socket.user?.id) {
          socket.join(`usuario:${socket.user.id}`);
        }
        const verInfo = readAppVersion();
        if (socket.user && verInfo && verInfo.version && verInfo.version !== '0.0.0-dev' && verInfo.forceLogout !== false) {
          if (!socket.user.appVersion || socket.user.appVersion !== verInfo.version) {
            socket.emit("system:force-logout", {
              version: verInfo.version,
              forceLogout: true,
              message: verInfo.message || "Se ha desplegado una nueva versión del sistema.",
            });
          }
        }
      } catch (_) {}
      socket.on("join", (room) => {
        if (typeof room === 'string' && room.trim()) {
          socket.join(room);
        }
      });
      socket.on("leave", (room) => {
        if (typeof room === 'string' && room.trim()) {
          socket.leave(room);
        }
      });
    });

    // Cargar dinámicamente rutas ESM del módulo de informes
    const reportsRouter = await import("./backend/src/app_routes.js");
    app.use("/api", reportsRouter.default);

    // Pre-cargar el controller de posibles ventas (ESM) para el cron de sincronización de estado.
    const posiblesVentasModule = await import("./backend/src/controllers/posiblesVentasController.js");

    // ─── WEB PUSH: Rutas de suscripción ───

    // Middleware inline de autenticación JWT para endpoints push
    function authenticatePushJWT(req, res, next) {
      const header = req.headers.authorization;
      if (!header || !header.startsWith('Bearer ')) {
        return res.status(401).json({ message: 'Token requerido' });
      }
      try {
        const token = header.split(' ')[1];
        const decoded = jwt.verify(token, JWT_SECRET);
    const verInfo = typeof readAppVersion === 'function' ? readAppVersion() : null;
    if (verInfo && verInfo.version && verInfo.version !== '0.0.0-dev' && verInfo.forceLogout !== false) {
      if (!decoded.appVersion || decoded.appVersion !== verInfo.version) {
        return res.status(401).json({
          ok: false,
          code: 'VERSION_MISMATCH',
          version: verInfo.version,
          message: verInfo.message || 'Se ha desplegado una nueva versión del sistema. Inicie sesión nuevamente.'
        });
      }
    }
        req.user = decoded;
        next();
      } catch {
        return res.status(401).json({ message: 'Token inválido o expirado' });
      }
    }

    // Endpoint público: obtener VAPID public key (no requiere auth)
    app.get("/api/push/vapid-public-key", (req, res) => {
      res.json({ publicKey: VAPID_PUBLIC_KEY });
    });

    // Suscribir (protegido) - usa el usuario_id del token JWT
    app.post("/api/push/subscribe", authenticatePushJWT, async (req, res, next) => {
      let conn;
      try {
        const { subscription } = req.body;
        if (!subscription || !subscription.endpoint || !subscription.keys) {
          return res.status(400).json({ message: 'Suscripción inválida' });
        }
        const usuario_id = req.user.id || req.user.sub || '';
        conn = await pool.getConnection();
        // INSERT ... ON DUPLICATE KEY UPDATE: atómico, no race condition.
        // Si dos requests llegan al mismo tiempo, el segundo hace UPDATE en vez de fallar.
        await conn.query(
          `INSERT INTO push_subscriptions (usuario_id, endpoint, p256dh, auth, user_agent)
           VALUES (?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             usuario_id = VALUES(usuario_id),
             p256dh = VALUES(p256dh),
             auth = VALUES(auth),
             user_agent = VALUES(user_agent),
             actualizado_en = CURRENT_TIMESTAMP`,
          [
            str(usuario_id),
            subscription.endpoint,
            subscription.keys.p256dh || '',
            subscription.keys.auth || '',
            req.headers['user-agent'] || null
          ]
        );
        res.json({ message: 'Suscripción guardada' });
      } catch (error) {
        next(error);
      } finally {
        if (conn) conn.release();
      }
    });

    // Desuscribir (protegido)
    app.post("/api/push/unsubscribe", authenticatePushJWT, async (req, res, next) => {
      let conn;
      try {
        const { endpoint } = req.body;
        if (!endpoint) return res.status(400).json({ message: 'Endpoint requerido' });
        conn = await pool.getConnection();
        await conn.query("DELETE FROM push_subscriptions WHERE endpoint = ?", [endpoint]);
        res.json({ message: 'Suscripción eliminada' });
      } catch (error) {
        next(error);
      } finally {
        if (conn) conn.release();
      }
    });

    // Obtener suscripciones del usuario autenticado (protegido)
    app.get("/api/push/subscriptions", authenticatePushJWT, async (req, res, next) => {
      let conn;
      try {
        const usuario_id = req.user.id || req.user.sub || '';
        conn = await pool.getConnection();
        const rows = await conn.query(
          "SELECT id, endpoint, p256dh, auth, user_agent, creado_en FROM push_subscriptions WHERE usuario_id = ? ORDER BY creado_en DESC",
          [usuario_id]
        );
        res.json(rows);
      } catch (error) {
        next(error);
      } finally {
        if (conn) conn.release();
      }
    });

    // Enviar notificación push al usuario autenticado (protegido)
    app.post("/api/push/send", authenticatePushJWT, async (req, res, next) => {
      let conn;
      try {
        const { title, body, url } = req.body;
        const usuario_id = req.user.id || req.user.sub || '';
        if (!VAPID_PUBLIC_KEY) return res.status(500).json({ message: 'VAPID no configurado' });

        conn = await pool.getConnection();
        const rows = await conn.query(
          "SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE usuario_id = ?",
          [usuario_id]
        );

        if (rows.length === 0) {
          return res.status(404).json({ message: 'No hay suscripciones para este usuario' });
        }

        const payload = JSON.stringify({
          title: title || 'Jardines EMS',
          body: body || '',
          icon: '/icons/icon-192.png',
          badge: '/icons/icon-72.png',
          url: url || '/',
          tag: 'notif_' + Date.now(),
          requireInteraction: true
        });

        const results = [];
        for (const row of rows) {
          try {
            const subscription = {
              endpoint: row.endpoint,
              keys: { p256dh: row.p256dh, auth: row.auth }
            };
            await webpush.sendNotification(subscription, payload);
            results.push({ endpoint: row.endpoint.slice(0, 50) + '...', status: 'ok' });
          } catch (err) {
            results.push({ endpoint: row.endpoint.slice(0, 50) + '...', status: 'error', message: err.message });
            if (err.statusCode === 410) {
              await conn.query("DELETE FROM push_subscriptions WHERE endpoint = ?", [row.endpoint]);
            }
          }
        }

        res.json({ sent: results.filter(r => r.status === 'ok').length, failed: results.filter(r => r.status !== 'ok').length, results });
      } catch (error) {
        next(error);
      } finally {
        if (conn) conn.release();
      }
    });
    // ─── FIN WEB PUSH ───

    // ─── CHECKLIST PUBLIC LINKS ────────────────────────────────────────────
    // Permite al staff generar un link público (sin login) para que el cliente
    // llene la pestaña "Evaluación" del checklist desde su celular. Las respuestas
    // se guardan en app_state_kv dentro de `eventChecklists[eventoId][evaluacion]`
    // usando exactamente el mismo shape que produce SettingsChecklist al guardar
    // internamente, así no hay que tocar el resto del flujo.

    // Auth JWT inline para endpoints admin de checklist
    function authenticateChecklistJWT(req, res, next) {
      const header = req.headers.authorization;
      if (!header || !header.startsWith('Bearer ')) {
        return res.status(401).json({ message: 'Token requerido' });
      }
      try {
        const decoded = jwt.verify(header.split(' ')[1], JWT_SECRET);
        const verInfo = typeof readAppVersion === 'function' ? readAppVersion() : null;
        if (verInfo && verInfo.version && verInfo.version !== '0.0.0-dev' && verInfo.forceLogout !== false) {
          if (!decoded.appVersion || decoded.appVersion !== verInfo.version) {
            return res.status(401).json({
              ok: false,
              code: 'VERSION_MISMATCH',
              version: verInfo.version,
              message: verInfo.message || 'Se ha desplegado una nueva versión del sistema. Inicie sesión nuevamente.'
            });
          }
        }
        req.user = decoded;
        next();
      } catch {
        return res.status(401).json({ message: 'Token inválido o expirado' });
      }
    }

    // Helper: leer el JSON de un clave de app_state_kv (devuelve parsed/default)
    async function readKv(clave, fallback) {
      let conn;
      try {
        conn = await pool.getConnection();
        // mariadb devuelve el array de filas directamente en `await query()`,
        // NO un [rows, metadata] como mysql2. Por eso NO desestructuramos.
        const rows = await conn.query(
          'SELECT valor_json FROM app_state_kv WHERE clave = ? LIMIT 1',
          [clave]
        );
        if (!Array.isArray(rows) || !rows.length) return fallback;
        const raw = rows[0].valor_json;
        if (raw == null) return fallback;
        try { return JSON.parse(String(raw)); } catch (_) { return fallback; }
      } finally {
        if (conn) conn.release();
      }
    }

    // Helper: upsert de un clave en app_state_kv
    async function writeKv(clave, value) {
      let conn;
      try {
        conn = await pool.getConnection();
        await conn.query(
          `INSERT INTO app_state_kv (clave, valor_json) VALUES (?, ?)
             ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
          [clave, JSON.stringify(value ?? null)]
        );
      } finally {
        if (conn) conn.release();
      }
    }

    // Helper: leer y mergear eventChecklists leyendo desde checklists_evento
    async function readEventChecklists() {
      let conn;
      try {
        conn = await pool.getConnection();
        const rows = await conn.query("SELECT id_evento, checklist_json FROM checklists_evento");
        if (rows && rows.length > 0) {
          const map = {};
          for (const r of rows) {
            try {
              map[r.id_evento] = typeof r.checklist_json === 'string' ? JSON.parse(r.checklist_json) : r.checklist_json;
            } catch (_) {}
          }
          return map;
        }
      } catch (_) {} finally {
        if (conn) conn.release();
      }
      const cur = await readKv('eventChecklists', {});
      return (cur && typeof cur === 'object' && !Array.isArray(cur)) ? cur : {};
    }
    async function writeEventChecklists(all) {
      await writeKv('eventChecklists', all || {});
      if (all && typeof all === 'object') {
        let conn;
        try {
          conn = await pool.getConnection();
          for (const [evtId, val] of Object.entries(all)) {
            if (!evtId || !val) continue;
            await conn.query(
              `INSERT INTO checklists_evento (id_evento, checklist_json)
               VALUES (?, ?)
               ON DUPLICATE KEY UPDATE checklist_json = VALUES(checklist_json)`,
              [String(evtId).trim(), typeof val === 'object' ? JSON.stringify(val) : String(val)]
            );
          }
        } catch (_) {} finally {
          if (conn) conn.release();
        }
      }
    }

    // Helper: leer y guardar links públicos en tabla dedicada checklist_links_publicos
    async function readPublicLinksMap() {
      let conn;
      try {
        conn = await pool.getConnection();
        const rows = await conn.query("SELECT id, token, id_evento, datos_json FROM checklist_links_publicos");
        if (rows && rows.length > 0) {
          const map = {};
          for (const r of rows) {
            try {
              map[r.id] = typeof r.datos_json === 'string' ? JSON.parse(r.datos_json) : r.datos_json;
            } catch (_) {}
          }
          return map;
        }
      } catch (_) {} finally {
        if (conn) conn.release();
      }
      const all = await readKv('checklistPublicLinks', {});
      return (all && typeof all === 'object' && !Array.isArray(all)) ? all : {};
    }

    async function savePublicLinkRow(link) {
      if (!link || !link.id) return;
      let conn;
      try {
        conn = await pool.getConnection();
        await conn.query(
          `INSERT INTO checklist_links_publicos (id, token, id_evento, datos_json)
           VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE token = VALUES(token), id_evento = VALUES(id_evento), datos_json = VALUES(datos_json)`,
          [link.id, link.token, String(link.eventoId || '').trim(), JSON.stringify(link)]
        );
      } catch (err) {
        console.warn('[PUBLIC-LINK] Error guardando link en DB:', err.message);
      } finally {
        if (conn) conn.release();
      }
    }

    // Helper: leer checklistTemplates
    async function readChecklistTemplates() {
      const tpls = await readKv('checklistTemplates', []);
      return {
        templates: Array.isArray(tpls) ? tpls : [],
        items: [],
        sections: ['General'],
      };
    }

    // Helper: snapshot del template + items resueltos para una lista de plantillaIds.
    // Usa los items anidados en t.sections[].items (mismo shape que usa el frontend),
    // con fallback a la tabla plana checklistTemplateItems por si la sección viene
    // sin items embebidos.
    function buildEvaluationSnapshot(templates, flatItems, plantillaIds) {
      const tpls = templates.filter(t => plantillaIds.includes(Number(t.id)));
      const sections = [];
      const seen = new Set();
      const flat = Array.isArray(flatItems) ? flatItems : [];
      for (const t of tpls) {
        const secArr = Array.isArray(t.sections) ? t.sections : [];
        for (const s of secArr) {
          if (String(s.type || '').toLowerCase() !== 'evaluacion') continue;
          const key = `${t.id}::${s.id || s.name}`;
          if (seen.has(key)) continue;
          seen.add(key);

          // 1) Items embebidos en la sección (shape principal)
          let sectionItems = Array.isArray(s.items) ? s.items : [];

          // 2) Fallback: buscar en la tabla plana por sectionId/plantillaId+sectionName
          if (!sectionItems.length && flat.length) {
            const secId = Number(s.id);
            const secName = String(s.name || '');
            sectionItems = flat.filter(it => {
              const itSecId = Number(it.sectionId ?? it.section_id ?? it.seccionId);
              const itTplId = Number(it.templateId ?? it.plantillaId ?? it.plantilla_id);
              if (secId && itSecId === secId) return true;
              if (itTplId === Number(t.id) && (it.sectionName === secName || it.section === secName)) return true;
              return false;
            });
          }

          sections.push({
            id: Number(s.id) || null,
            name: String(s.name || s.nombre || 'Sección'),
            type: 'evaluacion',
            items: sectionItems
              .slice()
              .sort((a, b) => (Number(a.orden) || 0) - (Number(b.orden) || 0))
              .map(it => ({
                id: Number(it.id),
                text: String(it.text || it.texto || ''),
                type: it.type || it.tipo || undefined,
                orden: Number(it.orden) || 0,
              })),
          });
        }
      }
      return sections;
    }

    // Helper: armar URL pública absoluta
    function publicBaseUrl(req) {
      // 1. Si la petición viene con header Origin o Referer desde el frontend local (ej. Vite en localhost:5173 o 127.0.0.1:5173)
      const originHeader = req.headers.origin || (req.headers.referer ? (() => { try { return new URL(req.headers.referer).origin; } catch (_) { return ''; } })() : '');
      if (originHeader && (originHeader.includes('localhost:') || originHeader.includes('127.0.0.1:'))) {
        return originHeader;
      }

      // 2. Si el host es local (puerto 4000 del backend) en entorno de desarrollo local, apuntar al puerto 5173 de Vite
      const host = req.headers['x-forwarded-host'] || req.headers.host || '';
      if (host.includes('localhost:4000') || host.includes('127.0.0.1:4000') || host === 'localhost' || host === '127.0.0.1') {
        return 'http://localhost:5173';
      }

      // 3. Producción (detrás de proxy reverso o dominio configurado)
      const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'http').toString().split(',')[0];
      return `${proto}://${host}`;
    }


    // ── POST /api/events/:eventoId/checklist-public-links ─ (auth)
    app.post('/api/events/:eventoId/checklist-public-links', authenticateChecklistJWT, async (req, res) => {
      const eventoId = str(req.params.eventoId).trim();
      if (!eventoId) return res.status(400).json({ message: 'eventoId requerido' });

      // Cargar estado para snapshot del evento
      const stateResult = await readStateFromTables().catch(() => null);
      const state = stateResult && stateResult.state ? stateResult.state : {};
      const events = Array.isArray(state.events) ? state.events : [];
      const event = events.find(e => String(e.id) === String(eventoId)) || null;

      // Resolver plantilla(s) de Evaluación a usar. Prioridad:
      //   1) templateIds enviados en el body (selección actual del frontend,
      //      incluso si el usuario todavía no hizo "Guardar Evaluación").
      //   2) eventChecklists[eventoId].evaluacion ya persistido.
      const bodyTplIds = Array.isArray(req.body?.templateIds) ? req.body.templateIds : null;
      const eventChecklists = await readEventChecklists();
      const tabData = (eventChecklists[eventoId] && eventChecklists[eventoId].evaluacion) || null;
      let plantillaIds = [];
      if (bodyTplIds && bodyTplIds.length) {
        plantillaIds = bodyTplIds.map(Number).filter(Number.isFinite);
      } else if (tabData && Array.isArray(tabData.templateIds) && tabData.templateIds.length) {
        plantillaIds = tabData.templateIds.map(Number).filter(Number.isFinite);
      } else if (tabData && tabData.templateId) {
        plantillaIds = [Number(tabData.templateId)].filter(Number.isFinite);
      }

      if (!plantillaIds.length) {
        return res.status(400).json({
          message: 'Este evento aún no tiene una plantilla de Evaluación aplicada. Abre el checklist, selecciona una plantilla en la pestaña Evaluación y guarda antes de generar un link público.',
        });
      }

      // Cargar templates y verificar que todos los ids existan y tengan secciones evaluacion
      const { templates } = await readChecklistTemplates();
      const itemsArr = await readKv('checklistTemplateItems', []);
      const validTpls = templates.filter(t => plantillaIds.includes(Number(t.id)));
      if (!validTpls.length) {
        return res.status(400).json({ message: 'Las plantillas asociadas al evento no existen en el catálogo.' });
      }
      const sections = buildEvaluationSnapshot(templates, itemsArr, plantillaIds);
      if (!sections.length || !sections.some(s => (s.items || []).length)) {
        return res.status(400).json({
          message: 'Las plantillas seleccionadas no tienen secciones de Evaluación con puntos. Edita la plantilla y agrega al menos una sección tipo Evaluación.',
        });
      }

      // Generar token
      const token = crypto.randomBytes(24).toString('hex'); // 48 chars
      const id = `cpl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const nowIso = new Date().toISOString();
      const days = Math.max(1, Math.min(365, Number(req.body?.expiresInDays) || 30));
      const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

      // Cargar links existentes y guardar
      const map = await readPublicLinksMap();
      map[id] = {
        id,
        token,
        eventoId,
        eventoNombre: str(event?.nombre || event?.title || event?.cliente || ''),
        eventoFecha: str(event?.fecha_evento || event?.fecha || ''),
        eventoSalon: str(event?.salon || event?.nombre_salon || ''),
        templateIds: plantillaIds,
        createdAt: nowIso,
        createdByUserId: str(req.user?.id || ''),
        createdByUserNombre: str(req.user?.nombre || req.user?.fullName || ''),
        expiresAt,
        revokedAt: null,
        submittedAt: null,
        submitterNombre: null,
        submitterContacto: null,
        submitterNotas: null,
      };
      await savePublicLinkRow(map[id]);

      const base = publicBaseUrl(req);
      return res.status(201).json({
        id,
        token,
        url: `${base}/checklist-public/${token}`,
        expiresAt,
        createdAt: nowIso,
        eventoNombre: str(event?.nombre || ''),
        eventoFecha: str(event?.fecha_evento || event?.fecha || ''),
      });
    });

    // ── GET /api/events/:eventoId/checklist-public-links ─ (auth)
    app.get('/api/events/:eventoId/checklist-public-links', authenticateChecklistJWT, async (req, res) => {
      const eventoId = str(req.params.eventoId).trim();
      if (!eventoId) return res.status(400).json({ message: 'eventoId requerido' });
      const map = await readPublicLinksMap();
      const list = Object.values(map)
        .filter(l => String(l.eventoId) === String(eventoId))
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
        .map(l => {
          const now = Date.now();
          const expMs = l.expiresAt ? Date.parse(l.expiresAt) : null;
          let status = 'active';
          if (l.revokedAt) status = 'revoked';
          else if (expMs != null && expMs < now) status = 'expired';
          else if (l.submittedAt) status = 'submitted';
          return {
            id: l.id,
            token: l.token,
            url: `${publicBaseUrl(req)}/checklist-public/${l.token}`,
            createdAt: l.createdAt,
            createdByUserNombre: l.createdByUserNombre || '',
            expiresAt: l.expiresAt,
            revokedAt: l.revokedAt,
            submittedAt: l.submittedAt,
            submitterNombre: l.submitterNombre || null,
            submitterContacto: l.submitterContacto || null,
            status,
          };
        });
      return res.json({ links: list });
    });

    // ── DELETE /api/checklist-public-links/:id ─ (auth)
    app.delete('/api/checklist-public-links/:id', authenticateChecklistJWT, async (req, res) => {
      const id = str(req.params.id).trim();
      if (!id) return res.status(400).json({ message: 'id requerido' });
      const map = await readPublicLinksMap();
      const link = map[id];
      if (!link) return res.status(404).json({ message: 'Link no encontrado' });
      if (link.revokedAt) return res.json({ ok: true, id, revokedAt: link.revokedAt });
      link.revokedAt = new Date().toISOString();
      link.revokedByUserId = str(req.user?.id || '');
      link.revokedByUserNombre = str(req.user?.nombre || req.user?.fullName || '');
      await savePublicLinkRow(link);
      return res.json({ ok: true, id, revokedAt: link.revokedAt });
    });

    // Rate limit en memoria para el endpoint público POST (por token)
    const publicSubmitAttempts = new Map(); // token -> [timestamps]
    function rateLimitOk(token, max = 5, windowMs = 60_000) {
      const now = Date.now();
      const arr = (publicSubmitAttempts.get(token) || []).filter(t => now - t < windowMs);
      if (arr.length >= max) return false;
      arr.push(now);
      publicSubmitAttempts.set(token, arr);
      return true;
    }

    // ── GET /api/checklist-public/:token ─ (PÚBLICO, sin auth)
    app.get('/api/checklist-public/:token', async (req, res) => {
      const token = str(req.params.token).trim();
      if (!token || token.length < 16) return res.status(400).json({ message: 'Token inválido' });

      let link = null;
      let conn;
      try {
        conn = await pool.getConnection();
        const rows = await conn.query("SELECT datos_json FROM checklist_links_publicos WHERE token = ? LIMIT 1", [token]);
        if (rows && rows.length > 0 && rows[0].datos_json) {
          link = typeof rows[0].datos_json === 'string' ? JSON.parse(rows[0].datos_json) : rows[0].datos_json;
        }
      } catch (_) {} finally {
        if (conn) conn.release();
      }
      if (!link) {
        const map = await readPublicLinksMap();
        link = Object.values(map).find(l => l.token === token);
      }
      if (!link) return res.status(404).json({ message: 'Link no encontrado o ya no está disponible.' });

      const now = Date.now();
      const expMs = link.expiresAt ? Date.parse(link.expiresAt) : null;
      let status = 'active';
      if (link.revokedAt) status = 'revoked';
      else if (expMs != null && expMs < now) status = 'expired';
      else if (link.submittedAt) status = 'submitted';

      // Cargar templates y armar snapshot solo con secciones evaluación
      const { templates, items: itemsArr } = await readChecklistTemplates();
      const sections = buildEvaluationSnapshot(templates, itemsArr, link.templateIds || []);

      // Si ya fue enviado, devolvemos la submission previa
      let previousSubmission = null;
      if (status === 'submitted') {
        const eventChecklists = await readEventChecklists();
        const ev = (eventChecklists[link.eventoId] && eventChecklists[link.eventoId].evaluacion) || null;
        const itemsArr2 = Array.isArray(ev?.items) ? ev.items : [];
        // Filtrar los items cuya fuente fue este link
        const linkItems = itemsArr2.filter(it => it?.sourceLinkId === link.id);
        previousSubmission = {
          submitterNombre: link.submitterNombre || null,
          submitterContacto: link.submitterContacto || null,
          notas: link.submitterNotas || null,
          submittedAt: link.submittedAt,
          items: linkItems.map(it => ({
            itemId: it.itemId ?? it.id,
            rating: it.rating ?? null,
            comentario: it.comentario ?? it.comment ?? null,
          })),
        };
      }

      return res.json({
        ok: true,
        status,
        event: {
          id: link.eventoId,
          nombre: link.eventoNombre || '',
          fecha: link.eventoFecha || '',
          salon: link.eventoSalon || '',
        },
        template: {
          templateIds: link.templateIds || [],
          sections,
        },
        expiresAt: link.expiresAt,
        submittedAt: link.submittedAt,
        previousSubmission,
      });
    });

    // ── POST /api/checklist-public/:token ─ (PÚBLICO, sin auth)
    app.post('/api/checklist-public/:token', async (req, res) => {
      const token = str(req.params.token).trim();
      if (!token || token.length < 16) return res.status(400).json({ message: 'Token inválido' });
      if (!rateLimitOk(token, 5, 60_000)) {
        return res.status(429).json({ message: 'Demasiados intentos. Espera un momento y vuelve a intentar.' });
      }

      let link = null;
      let conn;
      try {
        conn = await pool.getConnection();
        const rows = await conn.query("SELECT datos_json FROM checklist_links_publicos WHERE token = ? LIMIT 1", [token]);
        if (rows && rows.length > 0 && rows[0].datos_json) {
          link = typeof rows[0].datos_json === 'string' ? JSON.parse(rows[0].datos_json) : rows[0].datos_json;
        }
      } catch (_) {} finally {
        if (conn) conn.release();
      }
      if (!link) {
        const map = await readPublicLinksMap();
        link = Object.values(map).find(l => l.token === token);
      }
      if (!link) return res.status(404).json({ message: 'Link no encontrado o ya no está disponible.' });
      if (link.revokedAt) return res.status(410).json({ message: 'Este link fue revocado y ya no acepta respuestas.' });
      if (link.expiresAt && Date.parse(link.expiresAt) < Date.now()) {
        return res.status(410).json({ message: 'Este link ha expirado.' });
      }
      if (link.submittedAt) {
        return res.status(409).json({ message: 'Este link ya fue respondido.', submittedAt: link.submittedAt });
      }

      const submitterNombre = str(req.body?.submitterNombre).trim();
      const submitterContacto = str(req.body?.submitterContacto).trim();
      const notas = str(req.body?.notas).trim();
      const incoming = Array.isArray(req.body?.items) ? req.body.items : [];
      if (!submitterNombre) {
        return res.status(400).json({ message: 'Indica tu nombre para continuar.' });
      }
      if (!incoming.length) {
        return res.status(400).json({ message: 'No se recibieron respuestas.' });
      }

      // Resolver plantilla para validar itemIds
      const { templates, items: itemsArr } = await readChecklistTemplates();
      const sections = buildEvaluationSnapshot(templates, itemsArr, link.templateIds || []);
      const validItemIds = new Set();
      for (const s of sections) for (const it of (s.items || [])) validItemIds.add(Number(it.id));

      // Construir items finales en el shape que usa SettingsChecklist
      const finalItems = [];
      for (const raw of incoming) {
        const itemId = Number(raw.itemId ?? raw.id);
        if (!validItemIds.has(itemId)) continue;
        const rating = raw.rating ? String(raw.rating) : null;
        const comment = str(raw.comentario ?? raw.comment).trim();
        if (!rating && !comment) continue;
        finalItems.push({
          id: itemId,
          itemId,
          text: '',
          sectionName: '',
          sectionType: 'evaluacion',
          status: null,
          rating: ['muy_malo', 'malo', 'regular', 'bueno', 'excelente'].includes(rating) ? rating : (rating || null),
          comentario: comment || '',
          sourceLinkId: link.id,
        });
      }

      if (!finalItems.length) {
        return res.status(400).json({ message: 'Debes completar al menos una pregunta antes de enviar.' });
      }

      // Merge en eventChecklists preservando operativa y todo lo demás
      const eventChecklists = await readEventChecklists();
      const eventoId = link.eventoId;
      const cur = (eventChecklists[eventoId] && typeof eventChecklists[eventoId] === 'object') ? eventChecklists[eventoId] : {};
      const evTab = (cur.evaluacion && typeof cur.evaluacion === 'object') ? cur.evaluacion : {};
      const templateIds = (Array.isArray(link.templateIds) ? link.templateIds : []).map(Number).filter(Number.isFinite);

      // Historial entry con marca de origen público
      const historyEntry = {
        at: new Date().toISOString(),
        userId: null,
        userName: submitterNombre,
        contact: submitterContacto || null,
        source: 'public_link',
        linkId: link.id,
        token: link.token,
        action: 'respuesta_publica',
        changes: { itemsCount: finalItems.length },
      };

      // Combinar items: si ya existía uno del mismo itemId, preservamos su texto/sección
      // del shape viejo y actualizamos rating/comentario/sourceLinkId.
      const existingItems = Array.isArray(evTab.items) ? evTab.items : [];
      const itemsById = new Map(existingItems.map(it => [Number(it.itemId ?? it.id), it]));
      // Para texto/sección, buscar en el snapshot
      const itemTextMap = new Map();
      const itemSectionMap = new Map();
      for (const s of sections) {
        for (const it of (s.items || [])) {
          itemTextMap.set(Number(it.id), it.text || '');
          itemSectionMap.set(Number(it.id), s.name || '');
        }
      }
      const mergedItems = existingItems.slice();
      for (const newIt of finalItems) {
        const prev = itemsById.get(Number(newIt.itemId));
        const text = prev?.text || itemTextMap.get(Number(newIt.itemId)) || '';
        const sectionName = prev?.sectionName || itemSectionMap.get(Number(newIt.itemId)) || '';
        const idx = mergedItems.findIndex(it => Number(it.itemId ?? it.id) === Number(newIt.itemId));
        const next = {
          id: prev?.id || newIt.itemId,
          itemId: Number(newIt.itemId),
          text,
          sectionName,
          sectionType: 'evaluacion',
          status: null,
          rating: newIt.rating,
          comentario: newIt.comentario,
          comment: newIt.comentario,
          sourceLinkId: link.id,
        };
        if (idx >= 0) mergedItems[idx] = next;
        else mergedItems.push(next);
      }

      const nextEvTab = {
        ...evTab,
        templateIds: templateIds.length ? templateIds : (evTab.templateIds || []),
        templateId: templateIds[0] ?? evTab.templateId ?? null,
        notes: notas || evTab.notes || '',
        items: mergedItems,
        history: [...(Array.isArray(evTab.history) ? evTab.history : []), historyEntry],
      };

      const nextEventChecklists = {
        ...eventChecklists,
        [eventoId]: { ...cur, evaluacion: nextEvTab },
      };

      // Persistir (escrituras separadas para no acoplarse a la escritura global del state)
      await writeEventChecklists(nextEventChecklists);

      // Marcar link como enviado
      link.submittedAt = new Date().toISOString();
      link.submitterNombre = submitterNombre;
      link.submitterContacto = submitterContacto || null;
      link.submitterNotas = notas || null;
      await savePublicLinkRow(link);

      // Notificar vía socket al staff conectado (no rompe nada si no hay io)
      try {
        if (io) {
          io.emit('checklist-public-submitted', {
            eventoId,
            linkId: link.id,
            at: link.submittedAt,
            submitterNombre,
            submitterContacto,
          });
          io.emit('state-updated', { type: 'eventChecklists', eventoId });
        }
      } catch (_) {}

      return res.json({ ok: true, submittedAt: link.submittedAt });
    });
    // ─── FIN CHECKLIST PUBLIC LINKS ────────────────────────────────────────

    // ensureNotificacionesComentarioId ahora en runMigrations()

    // Error middleware global (después de todas las rutas)
    const { notFound, errorHandler } = await import("./backend/src/middlewares/errorHandler.js");
    app.use("/api", notFound);
    app.use("/api", errorHandler);

    // Redirección de respaldo: si alguien abre el link público en el puerto del backend (4000), redirigir al frontend Vite (5173)
    app.get("/checklist-public/:token", (req, res) => {
      const host = req.headers.host || '';
      if (host.includes('4000') || host.includes('localhost') || host.includes('127.0.0.1')) {
        return res.redirect(`http://localhost:5173/checklist-public/${req.params.token}`);
      }
      return res.redirect(`/checklist-public/${req.params.token}`);
    });

    // ─── PROXY FIRST-PARTY PARA FIREBASE AUTH (Evita bloqueo de sessionStorage/ITP en iOS Safari) ───
    const firebaseAuthHost = process.env.VITE_FIREBASE_AUTH_DOMAIN || 'authcrmjdl.firebaseapp.com';
    app.get('/__/firebase/init.json', (req, res) => {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.status(200).json({
        apiKey: process.env.VITE_FIREBASE_API_KEY || '',
        authDomain: req.headers.host || firebaseAuthHost,
        projectId: process.env.VITE_FIREBASE_PROJECT_ID || 'authcrmjdl',
        storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET || 'authcrmjdl.firebasestorage.app',
        messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
        appId: process.env.VITE_FIREBASE_APP_ID || '',
      });
    });

    app.all('/__/auth/*', async (req, res) => {
      try {
        const targetUrl = `https://${firebaseAuthHost}${req.originalUrl}`;
        const forwardHeaders = {
          'User-Agent': req.headers['user-agent'] || 'Mozilla/5.0',
          'Accept': req.headers['accept'] || '*/*',
          'Accept-Language': req.headers['accept-language'] || 'es-ES,es;q=0.9,en;q=0.8',
        };
        if (req.headers['content-type']) {
          forwardHeaders['Content-Type'] = req.headers['content-type'];
        }
        if (req.headers['cookie']) {
          forwardHeaders['Cookie'] = req.headers['cookie'];
        }

        const fetchOptions = {
          method: req.method,
          headers: forwardHeaders,
          redirect: 'manual',
        };

        if (req.method !== 'GET' && req.method !== 'HEAD' && req.body) {
          fetchOptions.body = typeof req.body === 'string'
            ? req.body
            : new URLSearchParams(req.body).toString();
        }

        const upstream = await fetch(targetUrl, fetchOptions);

        const passthroughHeaders = [
          'content-type',
          'cache-control',
          'location',
          'set-cookie',
          'cross-origin-opener-policy',
          'content-security-policy',
        ];
        for (const h of passthroughHeaders) {
          const val = upstream.headers.get(h);
          if (val) res.setHeader(h, val);
        }

        const buf = Buffer.from(await upstream.arrayBuffer());
        return res.status(upstream.status).send(buf);
      } catch (err) {
        console.error('[Firebase Auth Proxy Error]:', err);
        return res.status(502).send('Error conectando con el servicio de autenticación.');
      }
    });

    // Fallback wildcard handler registered AFTER dynamic ESM routes
    app.get("*", (req, res) => {
      if (req.path.startsWith("/api/")) {
        return res.status(404).json({ message: "Ruta API no encontrada." });
      }
      return res.status(200).json({ 
        service: "EMS API Backend (server.cjs)",
        status: "online",
        message: "El servidor Node está funcionando únicamente como API. Para ver la interfaz, entra al puerto 5173 (Vite)."
      });
    });

    server.listen(APP_PORT, () => {
      console.log(`EMS y Socket.io listo en http://localhost:${APP_PORT}`);
      console.log(`MariaDB -> ${DB_USER}@${DB_HOST}:${DB_PORT}/${DB_NAME}`);
      console.log("Persistencia activa en tablas relacionales.");

      // ── Cron: sincronizar estado de "Eventos Asignados" ─────────────────────
      // El estado ahora es derivado del calendario + fecha_evento. Se recalcula:
      //  - En cada GET (on-read, vía setImmediate en el controller).
      //  - Aquí, una vez al día, para cubrir leads sin actividad.
      // La primera corrida se alinea con la medianoche local del servidor.
      const { syncAllEstados } = posiblesVentasModule;

      function msHastaMedianoche() {
        const ahora = new Date();
        const manana = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 1, 0, 5, 0, 0); // 00:05
        return Math.max(60 * 1000, manana.getTime() - ahora.getTime());
      }

      async function correrSyncEstadosDiario() {
        try {
          const r = await syncAllEstados();
          console.log(`[CRON] syncAllEstados: ${r.changed} leads actualizados${r.error ? ` (error: ${r.error})` : ''}`);
        } catch (err) {
          console.error('[CRON] syncAllEstados error:', err.message || err);
        }
      }

      // Pasada inicial: pequeño delay para no competir con el arranque de la BD.
      setTimeout(correrSyncEstadosDiario, 30 * 1000);
      // Programación diaria a las 00:05 local.
      setTimeout(() => {
        correrSyncEstadosDiario();
        setInterval(correrSyncEstadosDiario, 24 * 60 * 60 * 1000);
      }, msHastaMedianoche());
    });
  } catch (error) {
    console.error("Error al iniciar el servidor:", error.message);
    process.exit(1);
  }
}

start();

