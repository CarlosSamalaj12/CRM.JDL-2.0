import pool from '../config/db.js';
import { ensurePasswordHash } from '../helpers/password.js';

function toStr(v) {
  return v == null ? '' : String(v);
}

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function parseOptionalInt(value) {
  if (value === null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function parseGoalTiers(raw) {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function normalizeUserRow(u) {
  const name = toStr(u.nombre || u.nombre_completo).trim();
  const fullName = toStr(u.nombre_completo || u.nombre).trim();
  return {
    id: u.id,
    nombre: name,
    name,
    fullName,
    username: toStr(u.nombre_usuario).trim(),
    email: toStr(u.email || u.correo).trim(),
    phone: toStr(u.telefono).trim(),
    rol: toStr(u.rol || 'vendedor').trim(),
    role: toStr(u.rol || 'vendedor').trim(),
    activo: Number(u.activo) !== 0 ? 1 : 0,
    active: Number(u.activo) !== 0,
    equipo_id: u.equipo_id ? Number(u.equipo_id) : null,
    teamId: u.equipo_id ? Number(u.equipo_id) : null,
    canAuthorizeDiscount: Number(u.puede_autorizar_descuento) === 1,
    canUseChecklist: Number(u.puede_usar_checklist) === 1,
    salesTargetEnabled: Number(u.influye_meta_ventas) === 1,
    goalTiers: parseGoalTiers(u.tiers_comision_json),
    avatar_data_url: u.avatar_data_url || null,
    avatarDataUrl: u.avatar_data_url || '',
    fecha_creacion: u.fecha_creacion || u.creado_en || null,
  };
}

export async function listUsers() {
  const [rows] = await pool.query(
    `SELECT
       id,
       nombre,
       nombre_completo,
       nombre_usuario,
       correo AS email,
       telefono,
       rol,
       activo,
       equipo_id,
       puede_autorizar_descuento,
       puede_usar_checklist,
       influye_meta_ventas,
       tiers_comision_json,
       avatar_data_url,
       creado_en AS fecha_creacion
     FROM usuarios
     ORDER BY COALESCE(NULLIF(nombre_completo, ''), nombre) ASC`
  );
  return rows.map(normalizeUserRow);
}

export async function getUserMedia(id) {
  const [rows] = await pool.query(
    'SELECT firma_data_url, avatar_data_url FROM usuarios WHERE id = ? LIMIT 1',
    [id]
  );
  if (!rows.length) {
    throw createHttpError(404, 'Usuario no encontrado.');
  }
  return {
    firma_data_url: rows[0].firma_data_url || null,
    avatar_data_url: rows[0].avatar_data_url || null,
  };
}

export async function updateUserEquipo(id, equipoId) {
  const normalizedEquipo = parseOptionalInt(equipoId);
  const [result] = await pool.query('UPDATE usuarios SET equipo_id = ? WHERE id = ?', [
    normalizedEquipo,
    id,
  ]);
  if (result.affectedRows === 0) {
    throw createHttpError(404, 'Usuario no encontrado.');
  }
  return { ok: true, id, equipo_id: normalizedEquipo };
}

export async function createUser(u) {
  const id = toStr(u.id || `user_${Date.now()}`).trim();
  const nombre = toStr(u.fullName || u.name || u.nombre).trim();
  const fullName = nombre;
  const email = toStr(u.email).trim().toLowerCase();
  const username = toStr(u.username || (email ? email.split('@')[0] : '')).trim();
  const phone = toStr(u.phone).trim();
  const rol = toStr(u.role || u.rol || 'vendedor').trim();
  const activo = u.active === false || u.activo === false || u.activo === 0 ? 0 : 1;
  const equipoId = parseOptionalInt(u.teamId !== undefined ? u.teamId : u.equipo_id);
  const puedeAutorizar = u.canAuthorizeDiscount === true ? 1 : 0;
  const puedeUsarChecklist = u.canUseChecklist === true ? 1 : 0;
  const salesTargetEnabled = u.salesTargetEnabled === true ? 1 : 0;
  const goalTiersJson = Array.isArray(u.goalTiers) ? JSON.stringify(u.goalTiers) : null;
  const avatarDataUrl = u.avatarDataUrl || null;
  const signatureDataUrl = u.signatureDataUrl || null;

  let passwordHash = '';
  if (u.password && typeof u.password === 'string' && u.password.trim().length > 0) {
    passwordHash = (await ensurePasswordHash(u.password.trim())) || '';
  }

  if (email) {
    const [existing] = await pool.query('SELECT id FROM usuarios WHERE correo = ? LIMIT 1', [
      email,
    ]);
    if (existing.length > 0) {
      throw createHttpError(409, 'El correo electrónico ya se encuentra registrado.');
    }
  }

  await pool.query(
    `INSERT INTO usuarios
      (id, nombre, nombre_completo, nombre_usuario, correo, telefono, contrasena, rol, activo,
       equipo_id, puede_autorizar_descuento, puede_usar_checklist, influye_meta_ventas,
       tiers_comision_json, avatar_data_url, firma_data_url)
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
      signatureDataUrl,
    ]
  );

  const safeUserPayload = { ...(u || {}) };
  delete safeUserPayload.password;
  delete safeUserPayload.contrasena;

  return {
    ok: true,
    id,
    nombre,
    email,
    rol,
    activo,
    user: { ...safeUserPayload, id },
    message: 'Usuario creado exitosamente.',
  };
}

export async function updateUser(id, u, actor) {
  const isAdmin = String(actor?.rol || actor?.role || '').toLowerCase() === 'admin';
  if (!isAdmin && String(actor?.id) !== String(id)) {
    throw createHttpError(403, 'Solo los administradores pueden editar a otros usuarios.');
  }

  const [existingRows] = await pool.query('SELECT * FROM usuarios WHERE id = ? LIMIT 1', [id]);
  if (!existingRows.length) {
    throw createHttpError(404, 'Usuario no encontrado.');
  }
  const currentDbUser = existingRows[0];

  const nombre = toStr(u.fullName || u.name || u.nombre || currentDbUser.nombre).trim();
  const fullName = toStr(
    u.fullName || u.name || u.nombre || currentDbUser.nombre_completo || currentDbUser.nombre
  ).trim();
  const username = toStr(u.username !== undefined ? u.username : currentDbUser.nombre_usuario).trim();
  const email = toStr(u.email !== undefined ? u.email : currentDbUser.correo)
    .trim()
    .toLowerCase();
  const phone = toStr(u.phone !== undefined ? u.phone : currentDbUser.telefono).trim();

  // Campos de privilegios restringidos únicamente a Admin
  const rol = isAdmin
    ? toStr(u.role || u.rol || currentDbUser.rol || 'vendedor').trim()
    : currentDbUser.rol;

  let activo = currentDbUser.activo;
  if (isAdmin) {
    if (u.active !== undefined) activo = u.active === false ? 0 : 1;
    else if (u.activo !== undefined) activo = u.activo === false || Number(u.activo) === 0 ? 0 : 1;
  }

  let equipoId = currentDbUser.equipo_id;
  if (isAdmin) {
    if (u.teamId !== undefined) equipoId = parseOptionalInt(u.teamId);
    else if (u.equipo_id !== undefined) equipoId = parseOptionalInt(u.equipo_id);
  }

  const puedeAutorizar = isAdmin
    ? u.canAuthorizeDiscount !== undefined
      ? u.canAuthorizeDiscount === true
        ? 1
        : 0
      : currentDbUser.puede_autorizar_descuento
    : currentDbUser.puede_autorizar_descuento;

  const puedeUsarChecklist = isAdmin
    ? u.canUseChecklist !== undefined
      ? u.canUseChecklist === true
        ? 1
        : 0
      : currentDbUser.puede_usar_checklist
    : currentDbUser.puede_usar_checklist;

  const salesTargetEnabled = isAdmin
    ? u.salesTargetEnabled !== undefined
      ? u.salesTargetEnabled === true
        ? 1
        : 0
      : currentDbUser.influye_meta_ventas
    : currentDbUser.influye_meta_ventas;

  const goalTiersJson = isAdmin
    ? u.goalTiers !== undefined
      ? JSON.stringify(u.goalTiers)
      : currentDbUser.tiers_comision_json
    : currentDbUser.tiers_comision_json;

  let extraSet = '';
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
    extraSet += ', contrasena = ?';
    params.push(hashed);
  }
  if (u.avatarDataUrl !== undefined) {
    extraSet += ', avatar_data_url = ?';
    params.push(u.avatarDataUrl || null);
  }
  if (u.signatureDataUrl !== undefined) {
    extraSet += ', firma_data_url = ?';
    params.push(u.signatureDataUrl || null);
  }

  params.push(id);

  await pool.query(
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

  return { ok: true, id, message: 'Usuario actualizado exitosamente.' };
}

export async function toggleUserActive(id) {
  const [rows] = await pool.query('SELECT activo FROM usuarios WHERE id = ? LIMIT 1', [id]);
  if (!rows.length) {
    throw createHttpError(404, 'Usuario no encontrado.');
  }
  const nextInt = Number(rows[0].activo) ? 0 : 1;
  await pool.query('UPDATE usuarios SET activo = ? WHERE id = ?', [nextInt, id]);
  return {
    ok: true,
    id,
    active: nextInt === 1,
    activo: nextInt,
  };
}

export async function deleteUser(id) {
  const [result] = await pool.query('DELETE FROM usuarios WHERE id = ?', [id]);
  if (result.affectedRows === 0) {
    throw createHttpError(404, 'Usuario no encontrado.');
  }
  return { ok: true, message: 'Usuario eliminado exitosamente.' };
}
