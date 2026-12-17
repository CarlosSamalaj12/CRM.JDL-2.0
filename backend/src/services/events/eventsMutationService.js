import { applyInformeResolutionsInternal } from '../informeService.js';
import { asSafeDate, asSafeTime, createHttpError, stripSlotSuffix, toIsoDate, toStr, touchPosiblesVentasSeguimiento } from './eventsHelpers.js';
import {
  evaluateSlotsConflictsAgainstDb,
  validateStatusTransitionConflicts,
} from './eventsConflictAndReservationService.js';
import pool from '../../config/db.js';
import { saveEventQuote } from '../eventsQuoteService.js';

export async function upsertEventSlot(conn, e) {
  const id = toStr(e?.id);
  if (!id) return;

  const groupId = toStr(e?.groupId) || id;
  const baseId = stripSlotSuffix(id);

  let quoteJson = null;
  const hasIncomingItems = e?.quote && Array.isArray(e.quote.items) && e.quote.items.length > 0;
  if (e?.quote && typeof e.quote === 'object') {
    quoteJson = JSON.stringify(Object.assign({}, e.quote, { advances: undefined }));
  } else if (e?.quote) {
    quoteJson = JSON.stringify(e.quote);
  }

  // Herencia automática: si el slot no trae cotización con items, intentar heredar del padre o grupo existente
  if (!hasIncomingItems) {
    try {
      const [parentQuotes] = await conn.query(
        `SELECT cotizacion_json FROM eventos
         WHERE (id = ? OR id = ? OR id_grupo = ?)
           AND cotizacion_json IS NOT NULL
           AND cotizacion_json != ''
           AND JSON_VALID(cotizacion_json)
           AND JSON_LENGTH(JSON_EXTRACT(cotizacion_json, '$.items')) > 0
         ORDER BY (id = ?) DESC LIMIT 1`,
        [baseId, groupId, groupId, baseId]
      );
      if (parentQuotes && parentQuotes.length > 0 && parentQuotes[0].cotizacion_json) {
        quoteJson = parentQuotes[0].cotizacion_json;
      }
    } catch {
      // ignore inheritance fallback errors
    }
  }

  await conn.query(
    `INSERT INTO eventos
      (id, id_grupo, nombre, nombre_salon, salon_principal, es_principal, fecha_evento, fecha_inicio_reserva, fecha_fin_reserva, hora_inicio, hora_fin, estado, id_usuario, pax, pax_compartido, slot_pax, notas, cotizacion_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
      id_grupo = VALUES(id_grupo),
      nombre = VALUES(nombre),
      nombre_salon = VALUES(nombre_salon),
      salon_principal = VALUES(salon_principal),
      es_principal = VALUES(es_principal),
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
      END`,
    [
      id,
      groupId,
      toStr(e?.name) || '(sin nombre)',
      toStr(e?.salon) || '(sin salon)',
      toStr(e?.mainSalon) || toStr(e?.salon) || null,
      e?.isPrincipal === true || Number(e?.es_principal) === 1 ? 1 : 0,
      asSafeDate(e?.date),
      asSafeDate(e?.eventDateStart || e?.date),
      asSafeDate(e?.eventDateEnd || e?.endDate || e?.eventDateStart || e?.date),
      asSafeTime(e?.startTime),
      asSafeTime(e?.endTime),
      toStr(e?.status) || 'Reserva sin Cotizacion',
      toStr(e?.userId) || null,
      e?.pax === null || e?.pax === undefined || e?.pax === ''
        ? null
        : Math.max(0, Number(e.pax)),
      e?.paxCompartido === 'principal' ||
      e?.paxCompartido === 2 ||
      e?.paxTipo === 'principal' ||
      Number(e?.pax_compartido) === 2
        ? 2
        : e?.paxCompartido === true ||
            Number(e?.paxCompartido) === 1 ||
            Number(e?.pax_compartido) === 1
          ? 1
          : 0,
      e?.slotPax === null || e?.slotPax === undefined || e?.slotPax === ''
        ? null
        : Math.max(0, Number(e.slotPax)),
      toStr(e?.notes) || null,
      quoteJson,
    ]
  );
}

export async function createEvent(body = {}) {
  const eventData = body?.event || body;
  const expanded =
    Array.isArray(body?.expandedEvents) && body.expandedEvents.length > 0
      ? body.expandedEvents
      : Array.isArray(eventData?._allExpanded) && eventData._allExpanded.length > 0
        ? eventData._allExpanded
        : [eventData];

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const firstId = toStr(expanded[0]?.id || eventData?.id);
    const firstBaseId = firstId ? stripSlotSuffix(firstId) : '';
    const firstGroupId = toStr(expanded[0]?.groupId || eventData?.groupId || firstBaseId);

    // Validación atómica contra doble-reserva simultánea en MariaDB
    const conflictEval = await evaluateSlotsConflictsAgainstDb(conn, expanded, {
      excludeEventId: firstId,
      excludeGroupId: firstGroupId,
    });
    if (!conflictEval.ok) {
      await conn.rollback();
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

    for (const slot of expanded) {
      await upsertEventSlot(conn, slot);

      const slotId = toStr(slot?.id);
      if (slotId) {
        try {
          await conn.query(
            `
              INSERT INTO reserva_salones_fechas
                (id, reserva_id, salon, fecha_inicio, fecha_fin, hora_inicio, hora_fin, is_principal)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)
              ON DUPLICATE KEY UPDATE
                salon = VALUES(salon),
                fecha_inicio = VALUES(fecha_inicio),
                fecha_fin = VALUES(fecha_fin),
                hora_inicio = VALUES(hora_inicio),
                hora_fin = VALUES(hora_fin),
                is_principal = VALUES(is_principal)
            `,
            [
              slotId,
              firstBaseId || firstGroupId || slotId,
              toStr(slot?.salon) || '(sin salon)',
              asSafeDate(slot?.dateStart || slot?.date),
              asSafeDate(slot?.dateEnd || slot?.dateStart || slot?.date),
              asSafeTime(slot?.startTime),
              asSafeTime(slot?.endTime),
              slot?.isPrincipal ? 1 : 0,
            ]
          );
        } catch {
          // table may not exist in older schemas
        }
      }
    }

    await conn.commit();

    if (firstId || firstBaseId) {
      touchPosiblesVentasSeguimiento(firstId, firstBaseId);
    }

    const savedEvent = expanded[0] || eventData;
    return {
      savedEvent,
      expandedEvents: expanded,
      baseId: firstBaseId,
      groupId: firstGroupId,
    };
  } catch (err) {
    if (conn) {
      try {
        await conn.rollback();
      } catch {
        // ignore rollback error
      }
    }
    throw err;
  } finally {
    if (conn) conn.release();
  }
}

export async function updateEvent(id, body = {}, user = null) {
  const eventData = body?.event || body;
  const rawId = toStr(id);
  const baseId = stripSlotSuffix(rawId);
  const groupId = toStr(eventData?.groupId || baseId);

  const hasExplicitMultiSlots =
    (Array.isArray(body?.expandedEvents) && body.expandedEvents.length > 0) ||
    (Array.isArray(eventData?._allExpanded) && eventData._allExpanded.length > 0) ||
    (Array.isArray(eventData?.slots) && eventData.slots.length > 0);

  const expanded =
    Array.isArray(body?.expandedEvents) && body.expandedEvents.length > 0
      ? body.expandedEvents
      : Array.isArray(eventData?._allExpanded) && eventData._allExpanded.length > 0
        ? eventData._allExpanded
        : [eventData];

  const informeResolutions = Array.isArray(body?.informeResolutions)
    ? body.informeResolutions
    : Array.isArray(eventData?.informeResolutions)
      ? eventData.informeResolutions
      : [];

  const hasScheduleOrSalonFields = expanded.some(
    (s) =>
      s &&
      typeof s === 'object' &&
      (Boolean(toStr(s.salon)) ||
        Boolean(
          toStr(
            s.date || s.dateStart || s.eventDateStart || s.endDate || s.dateEnd || s.eventDateEnd
          )
        ))
  );
  const quotePayload = eventData?.quote || body?.quote;
  if (!hasScheduleOrSalonFields) {
    if (!eventData || Object.keys(eventData).length === 0) {
      throw createHttpError(400, 'Datos de evento requeridos para actualizar.');
    }
    if (quotePayload && typeof quotePayload === 'object') {
      const quoteResult = await saveEventQuote(rawId, {
        quote: quotePayload,
        status: eventData?.status || body?.status || undefined,
      });
      return { delegatedToQuote: true, ...quoteResult };
    }
  }

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    // BLINDAJE ANTIDESFASE DE INFORMES (Validación & Intercepción 409)
    const isQuoteOnly = !!(body?.isQuoteOnly || eventData?.isQuoteOnly || body?.quoteOnly);
    const skipDesyncCheck =
      isQuoteOnly || !hasScheduleOrSalonFields || expanded.every((s) => Boolean(s?.isQuoteOnly));

    if (hasScheduleOrSalonFields && !skipDesyncCheck) {
      const conflictEval = await evaluateSlotsConflictsAgainstDb(conn, expanded, {
        excludeEventId: rawId,
        excludeGroupId: groupId,
      });
      if (!conflictEval.ok) {
        await conn.rollback();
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

    const [informesActivos] = !skipDesyncCheck
      ? await conn.query(
          `
            SELECT i.id, i.id_ocupacion, i.version, i.estado
            FROM informes_eventos i
            WHERE (i.id_ocupacion = ? OR i.id_ocupacion = ? OR i.id_ocupacion LIKE CONCAT(?, '_%'))
              AND (i.estado IS NULL OR i.estado = 'activo')
              AND i.deleted_at IS NULL
              AND i.id = (
                SELECT i2.id FROM informes_eventos i2
                WHERE (i2.id_ocupacion = ? OR i2.id_ocupacion = ? OR i2.id_ocupacion LIKE CONCAT(?, '_%'))
                  AND (i2.estado IS NULL OR i2.estado = 'activo')
                  AND i2.deleted_at IS NULL
                ORDER BY i2.version DESC, i2.id DESC
                LIMIT 1
              )
          `,
          [rawId, baseId, baseId, rawId, baseId, baseId]
        )
      : [[]];

    let dias = [];
    if (!skipDesyncCheck && (!isQuoteOnly && informesActivos.length > 0)) {
      const infIds = informesActivos.map((inf) => inf.id);
      const [diasResult] = await conn.query(
        `
          SELECT idd.id AS dia_id, idd.informe_id,
                 DATE_FORMAT(idd.fecha_evento, '%Y-%m-%d') AS fecha_evento,
                 idd.descripcion_montaje,
                 cm.nombre_menu
          FROM informe_dias_detalle idd
          LEFT JOIN cat_menus cm ON idd.menu_id = cm.id
          WHERE idd.informe_id IN (?)
          ORDER BY idd.fecha_evento ASC, idd.id ASC
        `,
        [infIds]
      );
      dias = Array.isArray(diasResult) ? diasResult : [];

      let slotsForCoverageCheck = expanded;
      if (!hasExplicitMultiSlots) {
        const [existingDbSlots] = await conn.query(
          `SELECT id, nombre_salon AS salon, fecha_inicio_reserva AS dateStart, fecha_fin_reserva AS dateEnd, fecha_evento AS date, hora_inicio AS startTime, hora_fin AS endTime
           FROM eventos
           WHERE (id_grupo = ? OR id = ?)`,
          [groupId, groupId]
        );
        if (existingDbSlots && existingDbSlots.length > 0) {
          slotsForCoverageCheck = existingDbSlots.map((es) => {
            if (String(es.id) === String(eventData.id || rawId)) {
              return {
                ...es,
                ...eventData,
                salon: eventData.salon || es.salon,
                dateStart: eventData.dateStart || eventData.date || es.dateStart,
                dateEnd: eventData.dateEnd || eventData.endDate || es.dateEnd,
              };
            }
            return es;
          });
        }
      }

      const uncoveredConflicts = [];
      const emptyDiasToPrune = [];

      for (const d of dias) {
        let parsed = {};
        try {
          parsed =
            typeof d.descripcion_montaje === 'string'
              ? JSON.parse(d.descripcion_montaje)
              : d.descripcion_montaje || {};
        } catch {
          parsed = {};
        }

        const diaFecha = toIsoDate(d.fecha_evento);
        const diaSalon = (parsed.salon || parsed.montajes?.[0]?.salon || '').trim().toLowerCase();

        const matchingSlot = slotsForCoverageCheck.find((s) => {
          const sStart = toIsoDate(s.dateStart || s.eventDateStart || s.date || '');
          const sEnd = toIsoDate(s.dateEnd || s.eventDateEnd || s.endDate || sStart);
          const sSalon = String(s.salon || '').trim().toLowerCase();
          const coversDate = diaFecha ? diaFecha >= sStart && diaFecha <= sEnd : true;
          const sameSalon = diaSalon ? diaSalon === sSalon : true;
          return coversDate && sameSalon;
        });

        if (!matchingSlot) {
          const hasMenu = !!(d.nombre_menu && String(d.nombre_menu).trim().length > 0);
          const montajes = Array.isArray(parsed?.montajes) ? parsed.montajes : [];
          const hasMontaje = montajes.some(
            (m) =>
              (m.tipo_montaje && String(m.tipo_montaje).trim().length > 0) ||
              (m.observaciones && String(m.observaciones).trim().length > 0) ||
              (m.equipo_necesario && String(m.equipo_necesario).trim().length > 0)
          );
          const tiemposComida = Array.isArray(parsed?.items_tiempo_comida)
            ? parsed.items_tiempo_comida.filter(Boolean)
            : [];
          const hasComida = tiemposComida.length > 0 || !!parsed?.tiempo_comida;
          const isDayEmpty = !hasMenu && !hasMontaje && !hasComida;

          if (isDayEmpty) {
            emptyDiasToPrune.push({ informeId: d.informe_id, diaId: d.dia_id });
            continue;
          }

          const hasRes = informeResolutions.some(
            (r) =>
              Number(r.informeId) === Number(d.informe_id) &&
              (!r.diaId || Number(r.diaId) === Number(d.dia_id))
          );

          if (!hasRes) {
            uncoveredConflicts.push({
              informeId: d.informe_id,
              diaId: d.dia_id,
              fecha: diaFecha,
              salon: parsed.salon || 'No especificado',
              menuNombre: d.nombre_menu || 'Servicio programado',
              horario: parsed.horario || '',
            });
          }
        }
      }

      if (uncoveredConflicts.length > 0) {
        await conn.rollback();
        throw createHttpError(
          409,
          'La modificación desvincula fechas o salones con informes de evento activos.',
          {
            conflict: true,
            code: 'INFORMES_DESYNC_BLOCKED',
            conflicts: uncoveredConflicts,
            availableSlots: slotsForCoverageCheck.map((s) => ({
              id: s.id,
              salon: s.salon,
              dateStart: s.dateStart || s.date,
              dateEnd: s.dateEnd || s.dateStart || s.date,
              startTime: s.startTime,
              endTime: s.endTime,
            })),
          }
        );
      }

      for (const ed of emptyDiasToPrune) {
        const [remaining] = await conn.query(
          'SELECT id FROM informe_dias_detalle WHERE informe_id = ?',
          [ed.informeId]
        );
        if (remaining.length > 1) {
          await conn.query('DELETE FROM informe_dias_detalle WHERE id = ? AND informe_id = ?', [
            ed.diaId,
            ed.informeId,
          ]);
        } else {
          await conn.query(
            'UPDATE informes_eventos SET estado = "archivado", id_ocupacion = NULL WHERE id = ?',
            [ed.informeId]
          );
        }
      }
    }

    // APLICAR RESOLUCIONES DE INFORMES EN LA MISMA TRANSACCIÓN
    if (informeResolutions.length > 0) {
      await applyInformeResolutionsInternal(conn, baseId, informeResolutions, user);
    }

    if (hasExplicitMultiSlots && expanded.length > 0) {
      const incomingIds = expanded.map((s) => toStr(s?.id)).filter(Boolean);
      if (incomingIds.length > 0) {
        const placeholders = incomingIds.map(() => '?').join(',');
        if (baseId) {
          await conn.query(
            `DELETE FROM eventos WHERE (id_grupo = ? OR id = ? OR id = ? OR id LIKE CONCAT(?, '_%')) AND id NOT IN (${placeholders})`,
            [groupId, groupId, baseId, baseId, ...incomingIds]
          );
        } else {
          await conn.query(
            `DELETE FROM eventos WHERE (id_grupo = ? OR id = ?) AND id NOT IN (${placeholders})`,
            [groupId, groupId, ...incomingIds]
          );
        }
        try {
          await conn.query(
            `DELETE FROM reserva_salones_fechas WHERE reserva_id = ? AND id NOT IN (${placeholders})`,
            [baseId || groupId, ...incomingIds]
          );
        } catch {
          // table may not exist in older schemas
        }
      }
    }

    if (!hasScheduleOrSalonFields) {
      const safeStatus = toStr(eventData?.status);
      if (safeStatus) {
        const { resolvedGroupId } = await validateStatusTransitionConflicts(
          conn,
          rawId,
          baseId,
          safeStatus,
          { updateAllSlots: true, groupId }
        );
        await conn.query(
          `UPDATE eventos SET estado = ? WHERE id = ? OR id = ? OR id_grupo = ? OR id_grupo = ? OR id LIKE CONCAT(?, '_%')`,
          [safeStatus, rawId, baseId, groupId, resolvedGroupId || groupId, baseId]
        );
      }
    } else {
      for (const slot of expanded) {
        await upsertEventSlot(conn, slot);

        const slotId = toStr(slot?.id);
        if (slotId) {
          try {
            await conn.query(
              `
                INSERT INTO reserva_salones_fechas
                  (id, reserva_id, salon, fecha_inicio, fecha_fin, hora_inicio, hora_fin, is_principal)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE
                  salon = VALUES(salon),
                  fecha_inicio = VALUES(fecha_inicio),
                  fecha_fin = VALUES(fecha_fin),
                  hora_inicio = VALUES(hora_inicio),
                  hora_fin = VALUES(hora_fin),
                  is_principal = VALUES(is_principal)
              `,
              [
                slotId,
                baseId,
                toStr(slot?.salon) || '(sin salon)',
                asSafeDate(slot?.dateStart || slot?.date),
                asSafeDate(slot?.dateEnd || slot?.dateStart || slot?.date),
                asSafeTime(slot?.startTime),
                asSafeTime(slot?.endTime),
                slot?.isPrincipal ? 1 : 0,
              ]
            );
          } catch {
            // table may not exist in older schemas
          }
        }
      }
    }

    // SINCRONIZAR PAX EN COTIZACIÓN VINCULADA
    const totalPaxToSync =
      eventData?.pax !== null && eventData?.pax !== undefined && eventData?.pax !== ''
        ? Math.max(0, Number(eventData.pax))
        : null;
    if (totalPaxToSync !== null && totalPaxToSync > 0) {
      try {
        await conn.query(
          `UPDATE cotizaciones_evento SET personas = ? WHERE id_evento = ? OR id_evento = ? OR id_evento LIKE CONCAT(?, '_%')`,
          [totalPaxToSync, baseId, groupId, baseId]
        );
      } catch {
        // non-fatal sync
      }
    }

    // SINCRONIZAR NUM_PERSONAS EN MONTAJES DE INFORMES ACTIVOS (SIN TOCAR PLATILLOS)
    if (Array.isArray(dias) && dias.length > 0) {
      for (const d of dias) {
        let parsed = null;
        try {
          parsed =
            typeof d.descripcion_montaje === 'string'
              ? JSON.parse(d.descripcion_montaje)
              : d.descripcion_montaje || null;
        } catch {
          parsed = null;
        }
        if (!parsed || !Array.isArray(parsed.montajes) || parsed.montajes.length === 0) continue;

        const diaFecha = toIsoDate(d.fecha_evento);
        const diaSalon = (parsed.salon || parsed.montajes?.[0]?.salon || '').trim().toLowerCase();

        const slotForDay =
          expanded.find((s) => {
            const sStart = toIsoDate(s.dateStart || s.eventDateStart || s.date || '');
            const sEnd = toIsoDate(s.dateEnd || s.eventDateEnd || s.endDate || sStart);
            const sSalon = String(s.salon || '').trim().toLowerCase();
            const coversDate = diaFecha ? diaFecha >= sStart && diaFecha <= sEnd : true;
            const sameSalon = diaSalon ? diaSalon === sSalon : true;
            return coversDate && sameSalon;
          }) || expanded[0];

        if (slotForDay) {
          const targetPax = Number(slotForDay.pax ?? slotForDay.slotPax ?? totalPaxToSync ?? 0);
          if (targetPax > 0) {
            let changed = false;
            for (const m of parsed.montajes) {
              if (m.num_personas && Number(m.num_personas) !== targetPax) {
                m.num_personas = String(targetPax);
                changed = true;
              }
            }
            if (changed) {
              await conn.query(
                'UPDATE informe_dias_detalle SET descripcion_montaje = ? WHERE id = ?',
                [JSON.stringify(parsed), d.dia_id]
              );
            }
          }
        }
      }
    }

    await conn.commit();

    touchPosiblesVentasSeguimiento(rawId, baseId, { groupId });

    const savedEvent = expanded.find((s) => toStr(s?.id) === rawId) || expanded[0] || eventData;
    return {
      delegatedToQuote: false,
      savedEvent,
      expandedEvents: expanded,
      rawId,
      baseId,
      groupId,
    };
  } catch (err) {
    if (conn) {
      try {
        await conn.rollback();
      } catch {
        // ignore rollback error
      }
    }
    throw err;
  } finally {
    if (conn) conn.release();
  }
}

export async function deleteEvent(id, { deleteGroup: deleteGroupFlag = false } = {}) {
  const rawId = toStr(id);
  const baseId = stripSlotSuffix(rawId);

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const deleteGroup = Boolean(deleteGroupFlag) || rawId === baseId;
    if (deleteGroup) {
      await conn.query(
        `DELETE FROM eventos WHERE id = ? OR id_grupo = ? OR id LIKE CONCAT(?, '_%')`,
        [rawId, baseId, baseId]
      );
      await conn.query('DELETE FROM cotizaciones_evento WHERE id_evento = ?', [baseId]);
      await conn.query('DELETE FROM items_cotizacion_evento WHERE id_evento = ?', [baseId]);
      await conn.query(
        `DELETE FROM historial_evento WHERE clave_evento = ? OR clave_evento LIKE CONCAT(?, '_%')`,
        [baseId, baseId]
      );
      await conn.query(
        `DELETE FROM recordatorios_evento WHERE clave_evento = ? OR clave_evento LIKE CONCAT(?, '_%')`,
        [baseId, baseId]
      );
      await conn.query('DELETE FROM anticipos_evento WHERE id_evento = ?', [baseId]);
    } else {
      await conn.query('DELETE FROM eventos WHERE id = ?', [rawId]);
    }

    await conn.commit();
    return { id: rawId, baseId, deleteGroup };
  } catch (err) {
    if (conn) {
      try {
        await conn.rollback();
      } catch {
        // ignore rollback error
      }
    }
    throw err;
  } finally {
    if (conn) conn.release();
  }
}
