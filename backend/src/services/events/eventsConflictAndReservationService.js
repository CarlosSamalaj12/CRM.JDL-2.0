import { ALLOWED_CRM_STATUSES, NUMERIC_STATUS_MAP } from '../../validators/eventsValidators.js';
import {
  HARD_BLOCK_STATUSES,
  INTER_EVENT_BUFFER_MINUTES,
  NON_CONFLICTING_DRAFT_STATUSES,
  clockRangesOverlap,
  clockRangesOverlapWithBuffer,
  createHttpError,
  formatDisplayDate,
  isSalonConflictDisabled,
  isoDatesOverlap,
  normalizeSalonName,
  readNoConflictSalons,
  resolveSlotDateRange,
  stripSlotSuffix,
  toHHmmStr,
  toIsoDate,
  toStr,
  touchPosiblesVentasSeguimiento,
} from './eventsHelpers.js';
import pool from '../../config/db.js';

function getUiSlotIndex(slot, fallbackIdx) {
  if (Number.isInteger(slot?.slotIndex) && slot.slotIndex >= 0) {
    return slot.slotIndex;
  }
  const idMatch = String(slot?.id || '').match(/_(?:s|slot)(\d+)_/i);
  if (idMatch) {
    const parsed = Number(idMatch[1]) - 1;
    if (Number.isInteger(parsed) && parsed >= 0) return parsed;
  }
  return fallbackIdx;
}

function formatOverlapDateSpan(aStart, aEnd, bStart, bEnd) {
  const start = aStart > bStart ? aStart : bStart;
  const end = aEnd < bEnd ? aEnd : bEnd;
  if (!start) return '';
  if (!end || start === end) return formatDisplayDate(start);
  return `${formatDisplayDate(start)} al ${formatDisplayDate(end)}`;
}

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

  // 1. Verificar traslapes internos entre slots del mismo evento (sin buffer de 1h; horarios pegados permitidos)
  const results = [];
  const overlapSlotIndexes = new Set();
  const seenInternalKeys = new Set();

  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i];
      const b = slots[j];
      const aStatus = toStr(a.status);
      const bStatus = toStr(b.status);
      if (NON_CONFLICTING_DRAFT_STATUSES.has(aStatus) || NON_CONFLICTING_DRAFT_STATUSES.has(bStatus)) {
        continue;
      }
      const aSalonNorm = normalizeSalonName(a.salon);
      const bSalonNorm = normalizeSalonName(b.salon);
      if (!aSalonNorm || aSalonNorm !== bSalonNorm) {
        continue;
      }
      if (isSalonConflictDisabled(a.salon, noConflictSalons)) continue;

      const aRange = resolveSlotDateRange(a);
      const bRange = resolveSlotDateRange(b);
      if (!aRange.start || !bRange.start) continue;
      if (!isoDatesOverlap(aRange.start, aRange.end, bRange.start, bRange.end)) continue;

      const aStartT = toHHmmStr(a.startTime || a.hora_inicio);
      const aEndT = toHHmmStr(a.endTime || a.hora_fin);
      const bStartT = toHHmmStr(b.startTime || b.hora_inicio);
      const bEndT = toHHmmStr(b.endTime || b.hora_fin);
      if (!clockRangesOverlap(aStartT, aEndT, bStartT, bEndT)) continue;

      const uiIdxA = getUiSlotIndex(a, i);
      const uiIdxB = getUiSlotIndex(b, j);
      const minUi = Math.min(uiIdxA, uiIdxB);
      const maxUi = Math.max(uiIdxA, uiIdxB);
      const overlapDateStr = formatOverlapDateSpan(aRange.start, aRange.end, bRange.start, bRange.end);
      const dedupeKey = `${minUi}|${maxUi}|${aSalonNorm}|${overlapDateStr}|${aStartT}-${aEndT}|${bStartT}-${bEndT}`;

      overlapSlotIndexes.add(i);
      overlapSlotIndexes.add(j);

      if (seenInternalKeys.has(dedupeKey)) continue;
      seenInternalKeys.add(dedupeKey);

      const dateLabel = overlapDateStr ? ` (${overlapDateStr})` : '';
      const rowsLabel = minUi !== maxUi ? ` — Filas ${minUi + 1} y ${maxUi + 1}` : '';
      const msg = `Traslape interno en "${toStr(a.salon)}"${dateLabel}: ${aStartT}-${aEndT} y ${bStartT}-${bEndT}${rowsLabel}.`;
      results.push({
        index: minUi,
        affectedIndexes: minUi !== maxUi ? [minUi, maxUi] : [minUi],
        ok: false,
        message: msg,
        hint: msg,
        type: 'conflict',
        conflictReason: 'internal_overlap',
        conflictDate: aRange.start > bRange.start ? aRange.start : bRange.start,
        slot: a,
      });
    }
  }

  // 2. Consultar en MariaDB únicamente eventos activos en el rango mínimo-máximo de fechas de los slots
  const allDates = [];
  for (const s of slots) {
    const { start, end } = resolveSlotDateRange(s);
    if (start) allDates.push(start);
    if (end) allDates.push(end);
  }
  allDates.sort();
  const minDate = allDates[0] || '';
  const maxDate = allDates[allDates.length - 1] || '';

  let dbEvents = [];
  if (minDate && maxDate) {
    const exId = toStr(excludeEventId);
    const exBase = exId ? stripSlotSuffix(exId) : '';
    const exGroup = toStr(excludeGroupId);
    const exGroupBase = exGroup ? stripSlotSuffix(exGroup) : '';

    const excludedExactSet = new Set([exId, exBase, exGroup, exGroupBase].filter(Boolean));
    const excludedBaseSet = new Set([exBase, exGroupBase].filter(Boolean));

    // Descubrir el id_grupo real en BD del evento editado para evitar auto-choques
    if (exId || exBase || exGroup || exGroupBase) {
      try {
        const [selfRows] = await connOrPool.query(
          `SELECT DISTINCT id_grupo FROM eventos WHERE id = ? OR id = ? OR id_grupo = ? OR id LIKE CONCAT(?, '_%') LIMIT 20`,
          [
            exId || '__none__',
            exBase || '__none__',
            exGroup || exBase || '__none__',
            exBase || exGroupBase || '__none__',
          ]
        );
        for (const sr of selfRows || []) {
          const gid = toStr(sr?.id_grupo);
          if (gid) {
            excludedExactSet.add(gid);
            const gBase = stripSlotSuffix(gid);
            if (gBase) {
              excludedExactSet.add(gBase);
              excludedBaseSet.add(gBase);
            }
          }
        }
      } catch {
        // continuar con exclusiones explícitas
      }
    }

    let sql = `
      SELECT id, id_grupo, nombre, nombre_salon,
             DATE_FORMAT(fecha_evento, '%Y-%m-%d') AS fecha_evento,
             hora_inicio, hora_fin, estado
      FROM eventos
      WHERE fecha_evento BETWEEN ? AND ?
        AND estado IN ('Confirmado', 'Pre reserva', 'Mantenimiento')
    `;
    const params = [minDate, maxDate];

    const excludedExact = Array.from(excludedExactSet);
    const excludedBases = Array.from(excludedBaseSet);
    if (excludedExact.length > 0) {
      const ph = excludedExact.map(() => '?').join(',');
      sql += ` AND id NOT IN (${ph}) AND COALESCE(id_grupo, '') NOT IN (${ph})`;
      params.push(...excludedExact, ...excludedExact);
    }
    for (const basePrefix of excludedBases) {
      sql += " AND id NOT LIKE CONCAT(?, '_%')";
      params.push(basePrefix);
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

  const seenDbResultKeys = new Set();

  for (let i = 0; i < slots.length; i++) {
    if (overlapSlotIndexes.has(i)) continue;
    const slot = slots[i];
    const uiIdx = getUiSlotIndex(slot, i);
    const slotStatus = toStr(slot.status);
    const slotSalon = toStr(slot.salon);
    const slotSalonNorm = normalizeSalonName(slotSalon);
    const { start: slotStartD, end: slotEndD } = resolveSlotDateRange(slot);
    const slotStartT = toHHmmStr(slot.startTime || slot.hora_inicio);
    const slotEndT = toHHmmStr(slot.endTime || slot.hora_fin);

    if (
      !slotSalonNorm ||
      !slotStartD ||
      !slotStartT ||
      !slotEndT ||
      NON_CONFLICTING_DRAFT_STATUSES.has(slotStatus) ||
      isSalonConflictDisabled(slotSalon, noConflictSalons)
    ) {
      results.push({ index: uiIdx, affectedIndexes: [uiIdx], ok: true, message: '', hint: '', slot });
      continue;
    }

    const sameSalonDateDb = dbEvents
      .filter((e) => {
        if (isSalonConflictDisabled(e.salon, noConflictSalons)) return false;
        if (normalizeSalonName(e.salon) !== slotSalonNorm) return false;
        if (!e.date || e.date < slotStartD || e.date > slotEndD) return false;
        return true;
      })
      .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));

    // Mantenimiento: traslape exacto (sin buffer de 1h)
    const maintenanceBlocks = sameSalonDateDb.filter(
      (e) =>
        e.status === 'Mantenimiento' &&
        clockRangesOverlap(e.startTime, e.endTime, slotStartT, slotEndT)
    );

    // Eventos comerciales (Confirmado / Pre reserva): traslape exacto vs margen < 1h
    const commercialSameDay = sameSalonDateDb.filter((e) => HARD_BLOCK_STATUSES.includes(e.status));
    const directHardBlocks = commercialSameDay.filter((e) =>
      clockRangesOverlap(e.startTime, e.endTime, slotStartT, slotEndT)
    );
    const bufferHardBlocks = commercialSameDay.filter(
      (e) =>
        !clockRangesOverlap(e.startTime, e.endTime, slotStartT, slotEndT) &&
        clockRangesOverlapWithBuffer(
          e.startTime,
          e.endTime,
          slotStartT,
          slotEndT,
          INTER_EVENT_BUFFER_MINUTES
        )
    );

    if (maintenanceBlocks.length > 0 && slotStatus !== 'Mantenimiento') {
      for (const m of maintenanceBlocks) {
        const dedupeKey = `${uiIdx}|maintenance|${m.id}|${m.date}`;
        if (seenDbResultKeys.has(dedupeKey)) continue;
        seenDbResultKeys.add(dedupeKey);
        const dateLabel = formatDisplayDate(m.date);
        const timeLabel = m.startTime && m.endTime ? ` (${m.startTime}-${m.endTime})` : '';
        if (HARD_BLOCK_STATUSES.includes(slotStatus)) {
          results.push({
            index: uiIdx,
            affectedIndexes: [uiIdx],
            ok: false,
            message: `Salón "${slotSalon}" en Mantenimiento el ${dateLabel}${timeLabel}. Solo se permite Cotización, Seguimiento o Lista de Espera.`,
            hint: 'Mantenimiento activo: no se permite Confirmado ni Pre reserva.',
            type: 'maintenance',
            conflictReason: 'maintenance',
            conflictDate: m.date,
            conflictingEvents: [m],
            slot,
          });
        } else {
          results.push({
            index: uiIdx,
            affectedIndexes: [uiIdx],
            ok: true,
            message: '',
            hint: `Aviso: "${slotSalon}" tiene Mantenimiento el ${dateLabel}${timeLabel}. Recomendado: Lista de Espera.`,
            type: 'warning',
            conflictReason: 'maintenance',
            conflictDate: m.date,
            conflictingEvents: [m],
            slot,
          });
        }
      }
      continue;
    }

    if (slotStatus === 'Mantenimiento') {
      if (directHardBlocks.length > 0) {
        for (const ev of directHardBlocks) {
          const dedupeKey = `${uiIdx}|maint_vs_event|${ev.id}|${ev.date}`;
          if (seenDbResultKeys.has(dedupeKey)) continue;
          seenDbResultKeys.add(dedupeKey);
          results.push({
            index: uiIdx,
            affectedIndexes: [uiIdx],
            ok: false,
            message: `No puedes poner en Mantenimiento "${slotSalon}" el ${formatDisplayDate(ev.date)}: ya existe "${ev.name || 'Reserva'}" (${ev.status}, ${ev.startTime}-${ev.endTime}).`,
            hint: 'Mantenimiento solo se permite si no hay Confirmado ni Pre reserva cruzados.',
            type: 'conflict',
            conflictReason: 'overlap',
            conflictDate: ev.date,
            conflictingEvents: [ev],
            slot,
          });
        }
      } else {
        results.push({ index: uiIdx, affectedIndexes: [uiIdx], ok: true, message: '', hint: '', slot });
      }
      continue;
    }

    const commercialHits = [
      ...directHardBlocks.map((ev) => ({ ev, isDirect: true })),
      ...bufferHardBlocks.map((ev) => ({ ev, isDirect: false })),
    ];

    if (commercialHits.length > 0) {
      for (const { ev, isDirect } of commercialHits) {
        const reason = isDirect ? 'overlap' : 'buffer';
        const dateLabel = formatDisplayDate(ev.date);
        const evName = ev.name || 'Confirmado/Pre reserva';
        const dedupeKey = `${uiIdx}|${reason}|${ev.id}|${ev.date}`;
        if (seenDbResultKeys.has(dedupeKey)) continue;
        seenDbResultKeys.add(dedupeKey);

        if (HARD_BLOCK_STATUSES.includes(slotStatus)) {
          const message = isDirect
            ? `Conflicto en "${slotSalon}" el ${dateLabel}: ya existe "${evName}" (${ev.status}, ${ev.startTime}-${ev.endTime}).`
            : `Margen insuficiente (mín. 1 h entre eventos) en "${slotSalon}" el ${dateLabel}: "${evName}" (${ev.status}) es de ${ev.startTime} a ${ev.endTime}.`;
          const hint = isDirect
            ? 'Solo puede existir un Confirmado o Pre reserva por horario. Usa Lista de Espera.'
            : 'Debe existir al menos 1 hora de separación entre eventos distintos en el mismo salón.';
          results.push({
            index: uiIdx,
            affectedIndexes: [uiIdx],
            ok: false,
            message,
            hint,
            type: 'conflict',
            conflictReason: reason,
            conflictDate: ev.date,
            conflictingEvents: [ev],
            slot,
          });
        } else {
          const hint = isDirect
            ? `Cruce en "${slotSalon}" el ${dateLabel} con "${evName}" (${ev.status}, ${ev.startTime}-${ev.endTime}). Recomendado: Lista de Espera.`
            : `Aviso de margen (< 1 h) en "${slotSalon}" el ${dateLabel} con "${evName}" (${ev.status}, ${ev.startTime}-${ev.endTime}).`;
          results.push({
            index: uiIdx,
            affectedIndexes: [uiIdx],
            ok: true,
            message: '',
            hint,
            type: 'warning',
            conflictReason: reason,
            conflictDate: ev.date,
            conflictingEvents: [ev],
            slot,
          });
        }
      }
      continue;
    }

    results.push({ index: uiIdx, affectedIndexes: [uiIdx], ok: true, message: '', hint: '', slot });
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
    `SELECT id, id_grupo, nombre, nombre_salon, salon_principal, es_principal,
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
      `SELECT id, id_grupo, nombre, nombre_salon, salon_principal, es_principal,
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

  const principalIdsFromTable = new Set();
  const hasExplicitPrincipalCol = allRows.some((r) => Number(r.es_principal || 0) === 1);
  if (!hasExplicitPrincipalCol) {
    try {
      const [principalRows] = await pool.query(
        `SELECT id FROM reserva_salones_fechas WHERE (reserva_id = ? OR reserva_id = ?) AND is_principal = 1`,
        [baseId, groupIds[0] || baseId]
      );
      for (const pr of principalRows || []) {
        if (pr?.id) principalIdsFromTable.add(toStr(pr.id));
      }
    } catch {
      // table may not exist in older schemas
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
      isPrincipal: Number(e.es_principal || 0) === 1 || principalIdsFromTable.has(toStr(e.id)),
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

export async function validateStatusTransitionConflicts(
  connOrPool,
  rawId,
  baseId,
  mappedStatus,
  { updateAllSlots = true, groupId = null } = {}
) {
  const cleanRawId = toStr(rawId);
  const cleanBaseId = toStr(baseId || stripSlotSuffix(cleanRawId));
  let resolvedGroupId = toStr(groupId) || cleanBaseId;

  try {
    const [gidRows] = await connOrPool.query(
      `SELECT DISTINCT id_grupo FROM eventos WHERE id = ? OR id = ? OR id_grupo = ? LIMIT 5`,
      [cleanRawId || '__none__', cleanBaseId || '__none__', resolvedGroupId || '__none__']
    );
    for (const r of gidRows || []) {
      const gid = toStr(r?.id_grupo);
      if (gid) {
        resolvedGroupId = gid;
        break;
      }
    }
  } catch {
    // usar fallback resolvedGroupId
  }

  const requiresConflictCheck =
    HARD_BLOCK_STATUSES.includes(mappedStatus) || mappedStatus === 'Mantenimiento';
  if (!requiresConflictCheck) {
    return { ok: true, resolvedGroupId, candidateSlots: [] };
  }

  let targetRows = [];
  if (updateAllSlots) {
    const [rows] = await connOrPool.query(
      `SELECT id, id_grupo, nombre, nombre_salon,
              DATE_FORMAT(fecha_evento, '%Y-%m-%d') AS fecha_evento,
              hora_inicio, hora_fin, estado
       FROM eventos
       WHERE id = ? OR id = ? OR id_grupo = ? OR id_grupo = ? OR id LIKE CONCAT(?, '_%')
       ORDER BY fecha_evento ASC, id ASC`,
      [
        cleanRawId || '__none__',
        cleanBaseId || '__none__',
        cleanBaseId || '__none__',
        resolvedGroupId || '__none__',
        cleanBaseId || '__none__',
      ]
    );
    targetRows = Array.isArray(rows) ? rows : [];
  } else {
    const [rows] = await connOrPool.query(
      `SELECT id, id_grupo, nombre, nombre_salon,
              DATE_FORMAT(fecha_evento, '%Y-%m-%d') AS fecha_evento,
              hora_inicio, hora_fin, estado
       FROM eventos
       WHERE id = ?
       LIMIT 1`,
      [cleanRawId]
    );
    targetRows = Array.isArray(rows) ? rows : [];
  }

  const candidateSlots = targetRows.map((r, idx) => ({
    id: toStr(r.id),
    groupId: toStr(r.id_grupo) || resolvedGroupId,
    slotIndex: idx,
    _isExpandedDay: true,
    salon: toStr(r.nombre_salon),
    date: toIsoDate(r.fecha_evento),
    startTime: toHHmmStr(r.hora_inicio),
    endTime: toHHmmStr(r.hora_fin),
    status: mappedStatus,
  }));

  if (candidateSlots.length > 0) {
    const conflictEval = await evaluateSlotsConflictsAgainstDb(connOrPool, candidateSlots, {
      excludeEventId: cleanRawId,
      excludeGroupId: resolvedGroupId || cleanBaseId,
    });
    if (!conflictEval.ok) {
      throw createHttpError(
        409,
        conflictEval.hardConflicts[0]?.message || 'Conflicto de horario en el salón seleccionado.',
        {
          conflict: true,
          code: 'SALON_CONFLICT',
          conflicts: conflictEval.hardConflicts,
        }
      );
    }
  }

  return { ok: true, resolvedGroupId, candidateSlots };
}

export async function updateEventStatus(
  id,
  { estatus, status, applyToGroup } = {},
  connOrPool = pool
) {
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
  const { resolvedGroupId } = await validateStatusTransitionConflicts(
    connOrPool,
    rawId,
    baseId,
    mappedStatus,
    { updateAllSlots }
  );

  if (updateAllSlots) {
    await connOrPool.query(
      `UPDATE eventos SET estado = ? WHERE id = ? OR id = ? OR id_grupo = ? OR id_grupo = ? OR id LIKE CONCAT(?, '_%')`,
      [mappedStatus, rawId, baseId, baseId, resolvedGroupId || baseId, baseId]
    );
  } else {
    await connOrPool.query('UPDATE eventos SET estado = ? WHERE id = ?', [mappedStatus, rawId]);
  }

  if (connOrPool === pool) {
    touchPosiblesVentasSeguimiento(rawId, baseId, { groupId: resolvedGroupId });
  }

  return {
    id: rawId,
    baseId,
    groupId: resolvedGroupId || baseId,
    status: mappedStatus,
    applyToGroup: updateAllSlots,
  };
}
