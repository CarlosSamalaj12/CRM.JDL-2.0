import pool from '../../config/db.js';

export async function cleanupNotificacionesPorSeguimiento(oldState, newState, io = null) {
  if (!oldState || !newState) return;
  const oldEvents = Array.isArray(oldState.events) ? oldState.events : [];
  const newEvents = Array.isArray(newState.events) ? newState.events : [];

  const oldById = new Map();
  for (const e of oldEvents) {
    if (e && e.id != null) oldById.set(String(e.id), e);
  }

  const baseIdsToSeg = new Set();
  const sampleSlotIdByBaseId = new Map();
  for (const e of newEvents) {
    if (!e || e.id == null) continue;
    if (String(e.status || '').trim() !== 'Seguimiento') continue;
    const oldE = oldById.get(String(e.id));
    if (oldE && String(oldE.status || '').trim() === 'Seguimiento') continue;
    const rawId = String(e.id);
    const baseId = rawId.replace(/_(s|slot)\d+_\d{6,}$/, '') || rawId;
    baseIdsToSeg.add(baseId);
    if (!sampleSlotIdByBaseId.has(baseId)) sampleSlotIdByBaseId.set(baseId, rawId);
  }

  if (baseIdsToSeg.size === 0) return;

  const conn = await pool.getConnection();
  try {
    let totalDeleted = 0;
    for (const baseId of baseIdsToSeg) {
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

      await conn
        .query(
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
        )
        .catch(() => {});

      if (result.affectedRows > 0) {
        totalDeleted += result.affectedRows;
        if (io) {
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
      console.log(
        `[${new Date().toLocaleTimeString()}] [LegacyState] ${totalDeleted} notificación(es) de posible_venta limpiadas por paso a Seguimiento.`
      );
    }
  } catch (err) {
    console.warn(
      '[LegacyState] No se pudo limpiar notificaciones de posible_venta:',
      err.message || err
    );
  } finally {
    conn.release();
  }
}
