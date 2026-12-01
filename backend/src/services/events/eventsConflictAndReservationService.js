import { ALLOWED_CRM_STATUSES, NUMERIC_STATUS_MAP } from '../../validators/eventsValidators.js';
import { HARD_BLOCK_STATUSES, NON_CONFLICTING_DRAFT_STATUSES, clockRangesOverlap, createHttpError, isSalonConflictDisabled, isoDatesOverlap, readNoConflictSalons, stripSlotSuffix, toHHmmStr, toIsoDate, toStr, touchPosiblesVentasSeguimiento } from './eventsHelpers.js';
import pool from '../../config/db.js';

export async function evaluateSlotsConflictsAgainstDb(
  connOrPool,
  rawSlots,
  { excludeEventId = null, excludeGroupId = null } = {}
) {
  const slots = Array.isArray(rawSlots) ? rawSlots.filter((s) => s && typeof s === 'object') : [];
  if (slots.length === 0) {
    return { ok: true, results: [], hardConflicts: [], warnings: [] };
  }

  const noConflictSalons = await readNoConflictSalons(connOrPool);

  // 1. Verificar traslapes internos entre slots del mismo evento
  const results = [];
  const overlapIndexes = new Set();
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i];
      const b = slots[j];
      const aStatus = String(a.status || '').trim();
      const bStatus = String(b.status || '').trim();
      if (NON_CONFLICTING_DRAFT_STATUSES.has(aStatus) || NON_CONFLICTING_DRAFT_STATUSES.has(bStatus)) {
        continue;
      }
      if (String(a.salon || '').trim().toLowerCase() !== String(b.salon || '').trim().toLowerCase()) {
        continue;
      }
      if (isSalonConflictDisabled(a.salon, noConflictSalons)) continue;

      const aStartD = toIsoDate(a.dateStart || a.date || a.eventDateStart);
      const aEndD = toIsoDate(a.dateEnd || a.endDate || a.eventDateEnd || aStartD);
      const bStartD = toIsoDate(b.dateStart || b.date || b.eventDateStart);
      const bEndD = toIsoDate(b.dateEnd || b.endDate || b.eventDateEnd || bStartD);
      if (!isoDatesOverlap(aStartD, aEndD, bStartD, bEndD)) continue;

      const aStartT = toHHmmStr(a.startTime || a.hora_inicio);
      const aEndT = toHHmmStr(a.endTime || a.hora_fin);
      const bStartT = toHHmmStr(b.startTime || b.hora_inicio);
      const bEndT = toHHmmStr(b.endTime || b.hora_fin);
      if (!clockRangesOverlap(aStartT, aEndT, bStartT, bEndT)) continue;

      const msg = `El salón "${a.salon}" tiene horarios traslapados (${aStartT}-${aEndT} y ${bStartT}-${bEndT})`;
      overlapIndexes.add(i);
      overlapIndexes.add(j);
      results.push({ index: i, ok: false, message: msg, hint: msg, type: 'conflict', slot: a });
      results.push({ index: j, ok: false, message: msg, hint: msg, type: 'conflict', slot: b });
    }
  }

  // 2. Consultar en MariaDB únicamente eventos activos en el rango mínimo-máximo de fechas de los slots
  const allDates = [];
  for (const s of slots) {
    const sStart = toIsoDate(s.dateStart || s.date || s.eventDateStart);
    const sEnd = toIsoDate(s.dateEnd || s.endDate || s.eventDateEnd || sStart);
    if (sStart) allDates.push(sStart);
    if (sEnd) allDates.push(sEnd);
  }
  allDates.sort();
  const minDate = allDates[0] || '';
  const maxDate = allDates[allDates.length - 1] || '';

  let dbEvents = [];
  if (minDate && maxDate) {
    const exId = toStr(excludeEventId);
    const exBase = exId ? stripSlotSuffix(exId) : '';
    const exGroup = toStr(excludeGroupId) || exBase;

    let sql = `
      SELECT id, id_grupo, nombre, nombre_salon,
             DATE_FORMAT(fecha_evento, '%Y-%m-%d') AS fecha_evento,
             hora_inicio, hora_fin, estado
      FROM eventos
      WHERE fecha_evento BETWEEN ? AND ?
        AND estado IN ('Confirmado', 'Pre reserva', 'Mantenimiento')
    `;
    const params = [minDate, maxDate];

    if (exId || exGroup) {
      sql += " AND id != ? AND id != ? AND COALESCE(id_grupo, '') != ? AND id NOT LIKE CONCAT(?, '_%')";
      params.push(exId || '__none__', exBase || '__none__', exGroup || '__none__', exBase || '__none__');
    }

    const [rows] = await connOrPool.query(sql, params);
    dbEvents = (rows || []).map((r) => ({
      id: toStr(r.id),
      groupId: toStr(r.id_grupo),
      name: toStr(r.nombre),
      salon: toStr(r.nombre_salon),
      date: toIsoDate(r.fecha_evento),
      startTime: toHHmmStr(r.hora_inicio),
      endTime: toHHmmStr(r.hora_fin),
      status: toStr(r.estado),
    }));
  }

  for (let i = 0; i < slots.length; i++) {
    if (overlapIndexes.has(i)) continue;
    const slot = slots[i];
    const slotStatus = toStr(slot.status);
    const slotSalon = toStr(slot.salon);
    const slotStartD = toIsoDate(slot.dateStart || slot.date || slot.eventDateStart);
    const slotEndD = toIsoDate(slot.dateEnd || slot.endDate || slot.eventDateEnd || slotStartD);
    const slotStartT = toHHmmStr(slot.startTime || slot.hora_inicio);
    const slotEndT = toHHmmStr(slot.endTime || slot.hora_fin);

    if (
      !slotStartD ||
      !slotStartT ||
      !slotEndT ||
      NON_CONFLICTING_DRAFT_STATUSES.has(slotStatus) ||
      isSalonConflictDisabled(slotSalon, noConflictSalons)
    ) {
      results.push({ index: i, ok: true, message: '', hint: '', slot });
      continue;
    }

    const matchingDb = dbEvents.filter((e) => {
      if (isSalonConflictDisabled(e.salon, noConflictSalons)) return false;
      if (e.salon !== slotSalon) return false;
      if (!e.date || e.date < slotStartD || e.date > slotEndD) return false;
      return clockRangesOverlap(e.startTime, e.endTime, slotStartT, slotEndT);
    });

    const maintenanceBlocks = matchingDb.filter((e) => e.status === 'Mantenimiento');
    const hardBlocks = matchingDb.filter((e) => HARD_BLOCK_STATUSES.includes(e.status));

    if (
      maintenanceBlocks.length > 0 &&
      slotStatus !== 'Lista de Espera' &&
      slotStatus !== 'Mantenimiento'
    ) {
      results.push({
        index: i,
        ok: false,
        message: 'Salón en Mantenimiento este día. Solo se permite Lista de Espera.',
        hint: 'Mantenimiento activo: no se permite Confirmado ni Pre reserva.',
        type: 'maintenance',
        slot,
      });
      continue;
    }

    if (hardBlocks.length > 0) {
      if (slotStatus === 'Mantenimiento') {
        results.push({
          index: i,
          ok: false,
          message:
            'No puedes poner en Mantenimiento: ya hay una reserva Confirmada o Pre reserva en ese horario.',
          hint: 'Mantenimiento solo se permite si no hay Confirmado ni Pre reserva cruzados.',
          type: 'conflict',
          slot,
        });
        continue;
      }
      if (slotStatus === 'Confirmado' || slotStatus === 'Pre reserva') {
        results.push({
          index: i,
          ok: false,
          message: `Ya hay un evento ${hardBlocks[0]?.name || 'Confirmado/Pre reserva'} en ese horario en el salón ${slotSalon}.`,
          hint: 'Solo puede existir un Confirmado o Pre reserva por horario. Usa Lista de Espera.',
          type: 'conflict',
          conflictingEvents: hardBlocks,
          slot,
        });
        continue;
      }
      results.push({
        index: i,
        ok: true,
        hint: `Hay cruce con ${hardBlocks.length} evento(s) Confirmado/Pre reserva. Recomendado: Lista de Espera.`,
        type: 'warning',
        conflictingEvents: hardBlocks,
        slot,
      });
      continue;
    }

    results.push({ index: i, ok: true, message: '', hint: '', slot });
  }

  const hardConflicts = results.filter((r) => !r.ok);
  const warnings = results.filter((r) => r.ok && r.type === 'warning');
  return {
    ok: hardConflicts.length === 0,
    results,
    hardConflicts,
    warnings,
  };
}

export async function checkEventConflicts({ slots, excludeEventId, excludeGroupId } = {}) {
  return evaluateSlotsConflictsAgainstDb(pool, slots, {
    excludeEventId,
    excludeGroupId,
  });
}

export async function getEventReservation(id) {
  const rawId = toStr(id);
  if (!rawId) throw createHttpError(400, 'ID de evento requerido');
  const baseId = stripSlotSuffix(rawId);

  const [eventRows] = await pool.query(
    `SELECT id, id_grupo, nombre, nombre_salon, salon_principal,
            DATE_FORMAT(fecha_evento, '%Y-%m-%d') AS fecha_evento,
            DATE_FORMAT(fecha_inicio_reserva, '%Y-%m-%d') AS fecha_inicio_reserva,
            DATE_FORMAT(fecha_fin_reserva, '%Y-%m-%d') AS fecha_fin_reserva,
            hora_inicio, hora_fin, estado, id_usuario,
            pax, pax_compartido, slot_pax, notas, cotizacion_json
     FROM eventos
     WHERE id = ? OR id = ? OR id_grupo = ? OR id LIKE CONCAT(?, '_%')
     ORDER BY (id = ?) DESC, fecha_evento ASC, id ASC`,
    [rawId, baseId, baseId, baseId, baseId]
  );

  if (!eventRows || eventRows.length === 0) {
    throw createHttpError(404, 'Reservación no encontrada', { ok: false });
  }

  const groupIds = Array.from(new Set(eventRows.map((r) => toStr(r.id_grupo)).filter(Boolean)));
  let allRows = eventRows;
  if (groupIds.length > 0 && !groupIds.includes(baseId)) {
    const gid = groupIds[0];
    const [moreRows] = await pool.query(
      `SELECT id, id_grupo, nombre, nombre_salon, salon_principal,
              DATE_FORMAT(fecha_evento, '%Y-%m-%d') AS fecha_evento,
              DATE_FORMAT(fecha_inicio_reserva, '%Y-%m-%d') AS fecha_inicio_reserva,
              DATE_FORMAT(fecha_fin_reserva, '%Y-%m-%d') AS fecha_fin_reserva,
              hora_inicio, hora_fin, estado, id_usuario,
              pax, pax_compartido, slot_pax, notas, cotizacion_json
       FROM eventos
       WHERE id_grupo = ? OR id = ?
       ORDER BY (id = ?) DESC, fecha_evento ASC, id ASC`,
      [gid, gid, gid]
    );
    if (moreRows && moreRows.length > allRows.length) {
      allRows = moreRows;
    }
  }

  const [advanceRows] = await pool.query(
    `SELECT id, id_evento, DATE_FORMAT(fecha_anticipo, '%Y-%m-%d') AS fecha_anticipo,
            monto, tipo_pago, descripcion, numero_boleta,
            id_usuario_creador, nombre_usuario_creador,
            nombre_evidencia, tipo_evidencia, creado_en_iso,
            (datos_evidencia IS NOT NULL AND LENGTH(datos_evidencia) > 0) AS tiene_evidencia
     FROM anticipos_evento
     WHERE id_evento = ? OR id_evento = ? OR id_evento LIKE CONCAT(?, '_%')
     ORDER BY fecha_anticipo ASC, creado_en_iso ASC`,
    [rawId, baseId, baseId]
  );

  const tableAdvances = (advanceRows || []).map((a) => ({
    id: toStr(a.id),
    amount: Number(a.monto || 0),
    paymentType: toStr(a.tipo_pago),
    date: toIsoDate(a.fecha_anticipo),
    voucherNumber: toStr(a.numero_boleta),
    description: toStr(a.descripcion),
    evidenceDataUrl: Number(a.tiene_evidencia) !== 0 ? `/api/anticipos/${a.id}/evidencia` : '',
    evidenceName: toStr(a.nombre_evidencia),
    evidenceType: toStr(a.tipo_evidencia),
    createdAt: toStr(a.creado_en_iso),
    createdByUserId: toStr(a.id_usuario_creador),
    createdByName: toStr(a.nombre_usuario_creador),
  }));

  let inheritedQuote = null;
  for (const ev of allRows) {
    if (ev.cotizacion_json) {
      try {
        const parsed =
          typeof ev.cotizacion_json === 'string'
            ? JSON.parse(ev.cotizacion_json)
            : ev.cotizacion_json;
        if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
          inheritedQuote = parsed;
          break;
        }
        if (!inheritedQuote && parsed && typeof parsed === 'object') {
          inheritedQuote = parsed;
        }
      } catch {
        // ignore invalid json
      }
    }
  }

  const salonesSet = Array.from(new Set(allRows.map((r) => toStr(r.nombre_salon)).filter(Boolean)));
  const normalizedEvents = allRows.map((e) => {
    let quote = null;
    if (e.cotizacion_json) {
      try {
        quote =
          typeof e.cotizacion_json === 'string'
            ? JSON.parse(e.cotizacion_json)
            : e.cotizacion_json;
      } catch {
        quote = null;
      }
    }
    const hasOwnItems = quote && Array.isArray(quote.items) && quote.items.length > 0;
    if (!hasOwnItems && inheritedQuote) {
      quote = JSON.parse(JSON.stringify(inheritedQuote));
    }
    if (!quote || typeof quote !== 'object') quote = {};

    const advMap = new Map();
    if (Array.isArray(quote.advances)) {
      for (const adv of quote.advances) {
        if (adv && adv.id) advMap.set(toStr(adv.id), adv);
      }
    }
    for (const adv of tableAdvances) {
      if (adv && adv.id) advMap.set(toStr(adv.id), adv);
    }
    quote.advances = Array.from(advMap.values());

    return {
      id: toStr(e.id),
      groupId: e.id_grupo ? toStr(e.id_grupo) : null,
      name: toStr(e.nombre),
      salon: toStr(e.nombre_salon),
      mainSalon: toStr(e.salon_principal || e.nombre_salon || ''),
      salones: salonesSet,
      date: toIsoDate(e.fecha_evento),
      eventDateStart: toIsoDate(e.fecha_inicio_reserva) || toIsoDate(e.fecha_evento),
      eventDateEnd:
        toIsoDate(e.fecha_fin_reserva) ||
        toIsoDate(e.fecha_inicio_reserva) ||
        toIsoDate(e.fecha_evento),
      endDate:
        toIsoDate(e.fecha_fin_reserva) ||
        toIsoDate(e.fecha_inicio_reserva) ||
        toIsoDate(e.fecha_evento),
      status: toStr(e.estado),
      startTime: toHHmmStr(e.hora_inicio),
      endTime: toHHmmStr(e.hora_fin),
      userId: toStr(e.id_usuario),
      pax: e.pax === null || e.pax === undefined ? null : Number(e.pax),
      paxCompartido:
        Number(e.pax_compartido) === 2 ? 'principal' : Number(e.pax_compartido) === 1,
      paxTipo:
        Number(e.pax_compartido) === 2
          ? 'principal'
          : Number(e.pax_compartido) === 1
            ? 'compartido'
            : 'no_compartido',
      pax_compartido: Number(e.pax_compartido || 0),
      slotPax: e.slot_pax === null || e.slot_pax === undefined ? null : Number(e.slot_pax),
      notes: toStr(e.notas),
      quote,
    };
  });

  const primary =
    normalizedEvents.find((ev) => ev.id === rawId) ||
    normalizedEvents.find((ev) => ev.id === baseId) ||
    normalizedEvents[0];

  return {
    ok: true,
    id: primary.id,
    baseId,
    groupId: primary.groupId || baseId,
    event: { ...primary, _allExpanded: normalizedEvents },
    expandedEvents: normalizedEvents,
  };
}

export async function updateEventStatus(id, { estatus, status, applyToGroup } = {}) {
  const rawId = toStr(id);
  if (!rawId) {
    throw createHttpError(400, 'ID de evento requerido');
  }
  const baseId = stripSlotSuffix(rawId);

  let mappedStatus;
  if (estatus !== undefined && estatus !== null && estatus !== '') {
    if (![4, 7, 8].includes(Number(estatus))) {
      throw createHttpError(
        400,
        'Estatus inválido. Debe ser 4 (Confirmado), 7 (Pre-reserva) u 8 (Mantenimiento)'
      );
    }
    mappedStatus = NUMERIC_STATUS_MAP[Number(estatus)];
  } else if (status !== undefined && status !== null && String(status).trim()) {
    const cleanStatus = String(status).trim();
    if (!ALLOWED_CRM_STATUSES.has(cleanStatus)) {
      throw createHttpError(400, `Estatus inválido: "${cleanStatus}"`);
    }
    mappedStatus = cleanStatus;
  } else {
    throw createHttpError(400, 'Debe indicar estatus o status.');
  }

  const updateAllSlots = applyToGroup !== false && status !== undefined && estatus === undefined;
  if (updateAllSlots) {
    await pool.query(
      `UPDATE eventos SET estado = ? WHERE id = ? OR id = ? OR id_grupo = ? OR id LIKE CONCAT(?, '_%')`,
      [mappedStatus, rawId, baseId, baseId, baseId]
    );
  } else {
    await pool.query('UPDATE eventos SET estado = ? WHERE id = ?', [mappedStatus, rawId]);
  }

  touchPosiblesVentasSeguimiento(rawId, baseId);

  return { id: rawId, baseId, status: mappedStatus, applyToGroup: updateAllSlots };
}
