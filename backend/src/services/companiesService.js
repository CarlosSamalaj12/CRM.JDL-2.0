import pool from '../config/db.js';
import { AppError } from '../middlewares/errorHandler.js';

function str(value) {
  if (value === null || value === undefined) return '';
  return String(value);
}

async function readKvArray(conn, key) {
  const [rows] = await conn.query('SELECT valor_json FROM app_state_kv WHERE clave = ? LIMIT 1', [key]);
  if (!rows || rows.length === 0 || !rows[0].valor_json) return [];
  try {
    const parsed = JSON.parse(rows[0].valor_json);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

async function writeKvArray(conn, key, values) {
  await conn.query(
    `INSERT INTO app_state_kv (clave, valor_json) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
    [key, JSON.stringify(values)]
  );
}

export async function listCompanies() {
  const conn = await pool.getConnection();
  try {
    const [[empresasRows], [encargadosRows], disabledCompanies, disabledManagers] = await Promise.all([
      conn.query(
        `SELECT id, nombre, encargado_principal, correo, nit, razon_social, tipo_evento, direccion, telefono, notas
         FROM empresas
         ORDER BY nombre ASC`
      ),
      conn.query(
        `SELECT id, id_empresa, nombre, telefono, correo, direccion
         FROM encargados_empresa
         ORDER BY nombre ASC`
      ),
      readKvArray(conn, 'disabledCompanies'),
      readKvArray(conn, 'disabledManagers'),
    ]);

    const managersByCompany = new Map();
    for (const m of encargadosRows || []) {
      const compId = str(m.id_empresa);
      if (!managersByCompany.has(compId)) managersByCompany.set(compId, []);
      managersByCompany.get(compId).push({
        id: str(m.id),
        name: str(m.nombre).trim(),
        phone: str(m.telefono).trim(),
        email: str(m.correo).trim(),
        address: str(m.direccion).trim(),
      });
    }

    const disabledSet = new Set(disabledCompanies);
    const companies = (empresasRows || []).map((e) => {
      const id = str(e.id);
      const name = str(e.nombre).trim();
      const businessName = str(e.razon_social).trim() || name;
      return {
        id,
        name,
        owner: str(e.encargado_principal).trim(),
        email: str(e.correo).trim(),
        nit: str(e.nit).trim() || 'CF',
        businessName,
        billTo: businessName,
        eventType: str(e.tipo_evento).trim() || 'Social',
        address: str(e.direccion).trim(),
        phone: str(e.telefono).trim(),
        notes: str(e.notas).trim(),
        managers: managersByCompany.get(id) || [],
        active: !disabledSet.has(id),
      };
    });

    return {
      ok: true,
      companies,
      disabledCompanies,
      disabledManagers,
    };
  } finally {
    conn.release();
  }
}

export async function saveCompany(c) {
  const id = str(c.id).trim() || `cmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const name = str(c.name).trim();
  const managers = Array.isArray(c.managers) ? c.managers : [];
  const primaryOwner = str(c.owner).trim() || (managers[0] ? str(managers[0].name).trim() : null);

  const conn = await pool.getConnection();
  try {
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
        str(c.nit).trim() || 'CF',
        str(c.businessName || c.billTo).trim() || name,
        str(c.eventType).trim() || 'Social',
        str(c.address).trim() || null,
        str(c.phone).trim() || null,
        str(c.notes).trim() || null,
      ]
    );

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

    if (c.active !== undefined) {
      const disabled = await readKvArray(conn, 'disabledCompanies');
      const disabledSet = new Set(disabled);
      if (c.active === false) disabledSet.add(String(id));
      else disabledSet.delete(String(id));
      await writeKvArray(conn, 'disabledCompanies', Array.from(disabledSet));
    }

    if (savedManagers.length > 0) {
      try {
        const disabledMgrs = await readKvArray(conn, 'disabledManagers');
        const mgrSet = new Set(disabledMgrs);
        let changed = false;
        for (const m of savedManagers) {
          if (mgrSet.delete(String(m.id))) changed = true;
        }
        if (changed) {
          await writeKvArray(conn, 'disabledManagers', Array.from(mgrSet));
        }
      } catch { /* noop */ }
    }

    await conn.commit();

    const businessName = str(c.businessName || c.billTo).trim() || name;
    const companyResponse = {
      id,
      name,
      owner: primaryOwner || '',
      email: str(c.email).trim() || '',
      nit: str(c.nit).trim() || 'CF',
      businessName,
      billTo: businessName,
      eventType: str(c.eventType).trim() || 'Social',
      address: str(c.address).trim() || '',
      phone: str(c.phone).trim() || '',
      notes: str(c.notes).trim() || '',
      managers: savedManagers,
      active: c.active !== false,
    };

    return { ok: true, company: companyResponse };
  } catch (err) {
    try { await conn.rollback(); } catch { /* noop */ }
    throw err;
  } finally {
    conn.release();
  }
}

export async function saveQuickManager(companyId, m) {
  const cleanCompanyId = str(companyId).trim();
  const managerId = str(m.id).trim() || `mgr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const managerName = str(m.name).trim();
  const phone = str(m.phone).trim() || null;
  const email = str(m.email).trim() || null;
  const address = str(m.address).trim() || null;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [compRows] = await conn.query('SELECT id, nombre, encargado_principal FROM empresas WHERE id = ?', [cleanCompanyId]);
    if (!compRows || compRows.length === 0) {
      await conn.rollback();
      throw new AppError('Empresa no encontrada.', 404, 'COMPANY_NOT_FOUND');
    }

    await conn.query(
      `INSERT INTO encargados_empresa (id, id_empresa, nombre, telefono, correo, direccion)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        nombre = VALUES(nombre),
        telefono = VALUES(telefono),
        correo = VALUES(correo),
        direccion = VALUES(direccion)`,
      [managerId, cleanCompanyId, managerName, phone, email, address]
    );

    if (!compRows[0].encargado_principal) {
      await conn.query('UPDATE empresas SET encargado_principal = ? WHERE id = ?', [managerName, cleanCompanyId]);
    }

    await conn.commit();

    return {
      ok: true,
      manager: { id: managerId, name: managerName, phone: phone || '', email: email || '', address: address || '' },
    };
  } catch (err) {
    try { await conn.rollback(); } catch { /* noop */ }
    throw err;
  } finally {
    conn.release();
  }
}

export async function toggleCompanyStatus(companyId, active) {
  const cleanId = str(companyId).trim();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await conn.query('SELECT id FROM empresas WHERE id = ? LIMIT 1', [cleanId]);
    if (!rows || rows.length === 0) {
      await conn.rollback();
      throw new AppError('Empresa no encontrada.', 404, 'COMPANY_NOT_FOUND');
    }

    const disabled = await readKvArray(conn, 'disabledCompanies');
    const disabledSet = new Set(disabled);
    if (active) disabledSet.delete(cleanId);
    else disabledSet.add(cleanId);
    const nextDisabled = Array.from(disabledSet);
    await writeKvArray(conn, 'disabledCompanies', nextDisabled);

    await conn.commit();
    return { ok: true, id: cleanId, active: Boolean(active), disabledCompanies: nextDisabled };
  } catch (err) {
    try { await conn.rollback(); } catch { /* noop */ }
    throw err;
  } finally {
    conn.release();
  }
}

export async function deleteCompany(companyId) {
  const cleanId = str(companyId).trim();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Integridad referencial: impedir borrado físico si la empresa tiene cotizaciones o reservas de habitación
    let usageCount = 0;
    const [quoteUsage] = await conn.query(
      'SELECT COUNT(*) AS cnt FROM cotizaciones_evento WHERE id_empresa = ?',
      [cleanId]
    );
    usageCount += Number(quoteUsage?.[0]?.cnt || 0);

    try {
      const [habUsage] = await conn.query(
        'SELECT COUNT(*) AS cnt FROM habitacion_reservas WHERE id_empresa = ?',
        [cleanId]
      );
      usageCount += Number(habUsage?.[0]?.cnt || 0);
    } catch { /* tabla habitacion_reservas puede no existir en entornos mínimos */ }

    if (usageCount > 0) {
      await conn.rollback();
      const err = new AppError(
        `No se puede eliminar la empresa porque tiene ${usageCount} registro(s) vinculados en cotizaciones o reservas. Usa "Inhabilitar" para conservar el historial.`,
        409,
        'COMPANY_IN_USE',
        { inUse: true, usageCount }
      );
      err.inUse = true;
      err.usageCount = usageCount;
      throw err;
    }

    await conn.query('DELETE FROM encargados_empresa WHERE id_empresa = ?', [cleanId]);
    await conn.query('DELETE FROM empresas WHERE id = ?', [cleanId]);

    const disabled = await readKvArray(conn, 'disabledCompanies');
    const disabledFiltered = disabled.filter((id) => String(id) !== cleanId);
    await writeKvArray(conn, 'disabledCompanies', disabledFiltered);

    await conn.commit();
    return { ok: true, id: cleanId };
  } catch (err) {
    try { await conn.rollback(); } catch { /* noop */ }
    throw err;
  } finally {
    conn.release();
  }
}

export async function bulkImportCompanies(companies) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const BATCH = 1000;
    for (let i = 0; i < companies.length; i += BATCH) {
      const batch = companies.slice(i, i + BATCH);
      const placeholders = batch.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
      const values = [];
      for (const c of batch) {
        values.push(
          str(c?.id),
          str(c?.name).trim() || 'Empresa',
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
        `INSERT INTO empresas (id, nombre, encargado_principal, correo, nit, razon_social, tipo_evento, direccion, telefono, notas)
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
           notas = VALUES(notas)`,
        values
      );
    }
    await conn.commit();
    return { ok: true, count: companies.length };
  } catch (err) {
    try { await conn.rollback(); } catch { /* noop */ }
    throw err;
  } finally {
    conn.release();
  }
}

export async function bulkImportManagers(managers) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const BATCH = 1000;
    for (let i = 0; i < managers.length; i += BATCH) {
      const batch = managers.slice(i, i + BATCH);
      const placeholders = batch.map(() => '(?, ?, ?, ?, ?, ?)').join(', ');
      const values = [];
      for (const m of batch) {
        values.push(
          str(m?.id),
          str(m?.companyId),
          str(m?.name).trim() || 'Encargado',
          str(m?.phone).trim() || null,
          str(m?.email).trim() || null,
          str(m?.address).trim() || null
        );
      }
      await conn.query(
        `INSERT INTO encargados_empresa (id, id_empresa, nombre, telefono, correo, direccion)
         VALUES ${placeholders}
         ON DUPLICATE KEY UPDATE
           nombre = VALUES(nombre),
           telefono = VALUES(telefono),
           correo = VALUES(correo),
           direccion = VALUES(direccion)`,
        values
      );
    }
    await conn.commit();
    return { ok: true, count: managers.length };
  } catch (err) {
    try { await conn.rollback(); } catch { /* noop */ }
    throw err;
  } finally {
    conn.release();
  }
}
