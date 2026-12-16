import pool from '../config/db.js';
import { parseMenuEventIds } from '../validators/reportsValidators.js';

function compactChecklistTab(tabObj) {
  if (!tabObj || typeof tabObj !== 'object') return undefined;
  return {
    templateId: tabObj.templateId,
    templateIds: Array.isArray(tabObj.templateIds) ? tabObj.templateIds : undefined,
    items: Array.isArray(tabObj.items) ? tabObj.items : [],
  };
}

function compactChecklistEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const compact = {};
  if (raw.evaluacion) compact.evaluacion = compactChecklistTab(raw.evaluacion);
  if (raw.operativa) compact.operativa = compactChecklistTab(raw.operativa);
  if (Array.isArray(raw.items)) compact.items = raw.items;
  return compact;
}

export async function getMenuItemsRanking(idsOrArray) {
  const eventIds = Array.isArray(idsOrArray)
    ? Array.from(new Set(idsOrArray.map((s) => String(s ?? '').trim()).filter(Boolean)))
    : parseMenuEventIds(idsOrArray);

  if (!eventIds.length) return {};

  const placeholders = eventIds.map(() => '?').join(',');
  const [rows] = await pool.query(
    `SELECT i.tipo, i.nombre, SUM(COALESCE(d.cantidad_total, 1)) AS total
     FROM informes_eventos ie
     JOIN informe_dias_detalle dd ON ie.id = dd.informe_id
     JOIN informe_dia_menu_detalle d ON dd.id = d.dia_id
     JOIN cat_ingredientes i ON d.ingrediente_id = i.id
     WHERE ie.id_ocupacion IN (${placeholders})
       AND ie.deleted_at IS NULL
     GROUP BY i.tipo, i.nombre
     ORDER BY i.tipo, total DESC`,
    eventIds
  );

  if (!Array.isArray(rows)) return {};

  const result = {};
  for (const row of rows) {
    const tipo = String(row.tipo || 'otro').trim();
    if (!result[tipo]) result[tipo] = [];
    result[tipo].push({
      nombre: String(row.nombre ?? ''),
      total: Number(row.total || 0),
    });
  }
  return result;
}

export async function getSatisfaccionData() {
  const [[chRows], [kvRows]] = await Promise.all([
    pool.query('SELECT id_evento, checklist_json FROM checklists_evento'),
    pool.query(
      "SELECT clave, valor_json FROM app_state_kv WHERE clave IN ('checklistTemplates', 'eventChecklists')"
    ),
  ]);

  let checklistTemplates = [];
  const tplRow = Array.isArray(kvRows)
    ? kvRows.find((r) => String(r.clave ?? '') === 'checklistTemplates')
    : null;

  if (tplRow?.valor_json) {
    try {
      const parsed = typeof tplRow.valor_json === 'string'
        ? JSON.parse(tplRow.valor_json)
        : tplRow.valor_json;
      checklistTemplates = Array.isArray(parsed) ? parsed : [];
    } catch {
      checklistTemplates = [];
    }
  }

  const eventChecklists = {};
  if (Array.isArray(chRows) && chRows.length > 0) {
    for (const row of chRows) {
      try {
        const raw = typeof row.checklist_json === 'string'
          ? JSON.parse(row.checklist_json)
          : row.checklist_json;
        const compact = compactChecklistEntry(raw);
        if (compact) eventChecklists[row.id_evento] = compact;
      } catch {
        // Ignorar registros con JSON malformado
      }
    }
  } else {
    const ecRow = Array.isArray(kvRows)
      ? kvRows.find((r) => String(r.clave ?? '') === 'eventChecklists')
      : null;

    if (ecRow?.valor_json) {
      try {
        const parsed = typeof ecRow.valor_json === 'string'
          ? JSON.parse(ecRow.valor_json)
          : ecRow.valor_json;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          for (const [evtId, raw] of Object.entries(parsed)) {
            const compact = compactChecklistEntry(raw);
            if (compact) eventChecklists[evtId] = compact;
          }
        }
      } catch {
        // Ignorar respaldo KV malformado
      }
    }
  }

  return { eventChecklists, checklistTemplates };
}

export async function getInformeConfig() {
  const [kvRows] = await pool.query(
    "SELECT clave, valor_json FROM app_state_kv WHERE clave IN ('informe_tiempos_orden', 'informe_tipos_montaje')"
  );

  let informe_tiempos_orden = null;
  let informe_tipos_montaje = null;

  for (const row of (Array.isArray(kvRows) ? kvRows : [])) {
    const key = String(row.clave ?? '');
    if (row.valor_json == null) continue;
    try {
      const parsed = typeof row.valor_json === 'string'
        ? JSON.parse(row.valor_json)
        : row.valor_json;
      if (key === 'informe_tiempos_orden') informe_tiempos_orden = parsed;
      if (key === 'informe_tipos_montaje') informe_tipos_montaje = parsed;
    } catch {
      // Ignorar JSON malformado en app_state_kv
    }
  }

  return { informe_tiempos_orden, informe_tipos_montaje };
}
