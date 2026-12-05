import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import pool from '../backend/src/config/db.js';

after(async () => {
  await pool.end().catch(() => {});
});

import {
  evaluateSlotsConflictsAgainstDb,
  updateEventStatus,
} from '../backend/src/services/events/eventsConflictAndReservationService.js';
import {
  clockRangesOverlap,
  clockRangesOverlapWithBuffer,
  resolveSlotDateRange,
} from '../backend/src/services/events/eventsHelpers.js';
import conflictService, {
  checkSameSalonOverlap,
  timesOverlap,
  timesOverlapWithBuffer,
} from '../src/services/conflictService.js';
import {
  slotsFromEventSeries,
} from '../src/utils/eventSeriesInPast.js';
import {
  syncSlotsWithGlobalDateChange,
  syncGlobalDatesFromSlots,
} from '../src/utils/reservationDateSync.js';
import {
  computeSalonAvailabilityTimeline,
  isTimelineVisibleEvent,
  pickPrimaryBlockEvent,
} from '../src/utils/timelineAvailability.js';

function createMockConn({ dbEvents = [], noConflictSalons = [], selfGroupIds = [] } = {}) {
  const updates = [];
  return {
    updates,
    async query(sql, params = []) {
      const normalized = String(sql).replace(/\s+/g, ' ').trim();
      if (normalized.includes("clave = 'salonConflictDisabled'")) {
        return [[{ valor_json: JSON.stringify(noConflictSalons) }]];
      }
      if (normalized.startsWith('SELECT DISTINCT id_grupo FROM eventos')) {
        if (selfGroupIds.length > 0) {
          return [selfGroupIds.map((gid) => ({ id_grupo: gid }))];
        }
        const [p0, p1, p2] = params.map(String);
        const matched = dbEvents
          .filter((e) => e.id === p0 || e.id === p1 || e.id_grupo === p2)
          .map((e) => ({ id_grupo: e.id_grupo }))
          .filter((r) => Boolean(r.id_grupo));
        return [matched];
      }
      if (normalized.startsWith('UPDATE eventos SET estado = ?')) {
        updates.push({ sql: normalized, params });
        return [{ affectedRows: 1 }];
      }
      if (normalized.includes('FROM eventos') && !normalized.includes('fecha_evento BETWEEN')) {
        // Target rows lookup for validateStatusTransitionConflicts
        if (normalized.includes('WHERE id = ? LIMIT 1')) {
          const targetId = String(params[0] || '');
          return [dbEvents.filter((e) => String(e.id) === targetId)];
        }
        const [pRaw, pBase, pGrpBase, pGrpResolved, pPrefix] = params.map(String);
        const matched = dbEvents.filter((e) => {
          const id = String(e.id || '');
          const grp = String(e.id_grupo || '');
          return (
            id === pRaw ||
            id === pBase ||
            grp === pGrpBase ||
            grp === pGrpResolved ||
            (pPrefix && pPrefix !== '__none__' && id.startsWith(`${pPrefix}_`))
          );
        });
        return [matched];
      }
      if (normalized.includes('FROM eventos') && normalized.includes('fecha_evento BETWEEN')) {
        const [minDate, maxDate, ...rest] = params;
        // Aplicar filtrado equivalente al SQL (fechas, estados bloqueantes y exclusiones)
        let filtered = dbEvents.filter((e) => {
          if (!['Confirmado', 'Pre reserva', 'Mantenimiento'].includes(e.estado)) return false;
          if (e.fecha_evento < minDate || e.fecha_evento > maxDate) return false;
          return true;
        });

        const hasNotIn = normalized.includes('id NOT IN');
        if (hasNotIn) {
          const notInMatch = normalized.match(/id NOT IN \(([^)]+)\)/);
          const count = notInMatch ? notInMatch[1].split(',').length : 0;
          const exactIds = new Set(rest.slice(0, count).map(String));
          const likePrefixes = rest.slice(count * 2).map(String);
          filtered = filtered.filter((e) => {
            const id = String(e.id || '');
            const grp = String(e.id_grupo || '');
            if (exactIds.has(id) || (grp && exactIds.has(grp))) return false;
            for (const p of likePrefixes) {
              if (id.startsWith(`${p}_`)) return false;
            }
            return true;
          });
        }
        return [filtered];
      }
      return [[]];
    },
  };
}

test('Escenario San Pedro (captura): filas diarias expandidas multi-día NO generan falso traslape consigo mismas', async () => {
  const expanded = [
    {
      id: 'evt_viya',
      groupId: 'evt_viya',
      slotIndex: 0,
      _isExpandedDay: true,
      salon: 'San Pedro',
      date: '2026-12-08',
      eventDateStart: '2026-12-08',
      eventDateEnd: '2026-12-10',
      endDate: '2026-12-10',
      startTime: '08:00',
      endTime: '17:00',
      status: 'Confirmado',
    },
    {
      id: 'evt_viya_s1_20261209',
      groupId: 'evt_viya',
      slotIndex: 0,
      _isExpandedDay: true,
      salon: 'San Pedro',
      date: '2026-12-09',
      eventDateStart: '2026-12-08',
      eventDateEnd: '2026-12-10',
      endDate: '2026-12-10',
      startTime: '08:00',
      endTime: '17:00',
      status: 'Confirmado',
    },
    {
      id: 'evt_viya_s1_20261210',
      groupId: 'evt_viya',
      slotIndex: 0,
      _isExpandedDay: true,
      salon: 'San Pedro',
      date: '2026-12-10',
      eventDateStart: '2026-12-08',
      eventDateEnd: '2026-12-10',
      endDate: '2026-12-10',
      startTime: '08:00',
      endTime: '17:00',
      status: 'Confirmado',
    },
    {
      id: 'evt_viya_s2_20261211',
      groupId: 'evt_viya',
      slotIndex: 1,
      _isExpandedDay: true,
      salon: 'Mesa Reservada',
      date: '2026-12-11',
      eventDateStart: '2026-12-11',
      eventDateEnd: '2026-12-11',
      endDate: '2026-12-11',
      startTime: '07:00',
      endTime: '10:00',
      status: 'Confirmado',
    },
  ];

  // Aunque en BD ya exista este mismo evento guardado (edición), nunca debe chocar consigo mismo
  const dbEvents = expanded.map((row) => ({
    id: row.id,
    id_grupo: row.groupId,
    nombre: 'VIYA HEALTH-LATINOAMERICA',
    nombre_salon: row.salon,
    fecha_evento: row.date,
    hora_inicio: `${row.startTime}:00`,
    hora_fin: `${row.endTime}:00`,
    estado: row.status,
  }));

  const conn = createMockConn({ dbEvents, selfGroupIds: ['evt_viya'] });
  const res = await evaluateSlotsConflictsAgainstDb(conn, expanded, {
    excludeEventId: 'evt_viya_s1_20261209',
    excludeGroupId: 'evt_viya',
  });

  assert.equal(res.ok, true, 'No debe reportar falsos conflictos al guardar/editar reserva multi-día');
  assert.equal(res.hardConflicts.length, 0);
});

test('resolveSlotDateRange distingue fila diaria expandida vs rango de formulario', () => {
  // Fila diaria expandida (sin _isExpandedDay, compatibilidad hacia atrás)
  assert.deepEqual(
    resolveSlotDateRange({
      id: 'evt_1_s1_20261209',
      groupId: 'evt_1',
      date: '2026-12-09',
      endDate: '2026-12-10',
      eventDateEnd: '2026-12-10',
    }),
    { start: '2026-12-09', end: '2026-12-09' }
  );

  // Slot de formulario sin expandir (rango multi-día)
  assert.deepEqual(
    resolveSlotDateRange({
      dateStart: '2026-12-08',
      dateEnd: '2026-12-10',
    }),
    { start: '2026-12-08', end: '2026-12-10' }
  );
});

test('Mismo evento, mismo salón: permite horarios pegados y bloquea traslapes reales sin duplicar', async () => {
  const conn = createMockConn();

  // Horarios pegados (08:00-12:00 y 12:00-17:00) -> permitidos
  const adjacentSlots = [
    { slotIndex: 0, salon: 'San Pedro', dateStart: '2026-12-08', dateEnd: '2026-12-08', startTime: '08:00', endTime: '12:00', status: 'Confirmado' },
    { slotIndex: 1, salon: 'San Pedro', dateStart: '2026-12-08', dateEnd: '2026-12-08', startTime: '12:00', endTime: '17:00', status: 'Confirmado' },
  ];
  const okRes = await evaluateSlotsConflictsAgainstDb(conn, adjacentSlots);
  assert.equal(okRes.ok, true);
  assert.equal(checkSameSalonOverlap(adjacentSlots).length, 0);

  // Traslape real (08:00-12:00 y 11:00-15:00) -> 1 conflicto deduplicado afectando filas [0, 1]
  const overlapSlots = [
    { slotIndex: 0, salon: 'San Pedro', dateStart: '2026-12-08', dateEnd: '2026-12-08', startTime: '08:00', endTime: '12:00', status: 'Confirmado' },
    { slotIndex: 1, salon: ' san pedro ', dateStart: '2026-12-08', dateEnd: '2026-12-08', startTime: '11:00', endTime: '15:00', status: 'Confirmado' },
  ];
  const badRes = await evaluateSlotsConflictsAgainstDb(conn, overlapSlots);
  assert.equal(badRes.ok, false);
  assert.equal(badRes.hardConflicts.length, 1);
  assert.deepEqual(badRes.hardConflicts[0].affectedIndexes, [0, 1]);
  assert.ok(badRes.hardConflicts[0].message.includes('08/12/2026'));

  const feOverlaps = checkSameSalonOverlap(overlapSlots);
  assert.equal(feOverlaps.length, 1);
  assert.deepEqual(feOverlaps[0].affectedIndexes, [0, 1]);
});

test('Margen estricto de 1 hora entre eventos distintos (Confirmado / Pre reserva) en backend y frontend', async () => {
  const existingDb = [
    {
      id: 'evt_other',
      id_grupo: 'evt_other',
      nombre: 'Congreso Médico',
      nombre_salon: 'San Pedro',
      fecha_evento: '2026-12-09',
      hora_inicio: '08:00:00',
      hora_fin: '12:00:00',
      estado: 'Confirmado',
    },
  ];
  const existingFe = [
    {
      id: 'evt_other',
      groupId: 'evt_other',
      name: 'Congreso Médico',
      salon: 'San Pedro',
      date: '2026-12-09',
      startTime: '08:00',
      endTime: '12:00',
      status: 'Confirmado',
    },
  ];
  const conn = createMockConn({ dbEvents: existingDb });

  // 1) Exactamente 1 hora después (13:00-17:00) -> PERMITIDO
  const slot13 = [{ slotIndex: 0, salon: 'San Pedro', dateStart: '2026-12-09', dateEnd: '2026-12-09', startTime: '13:00', endTime: '17:00', status: 'Confirmado' }];
  assert.equal((await evaluateSlotsConflictsAgainstDb(conn, slot13)).ok, true);
  assert.equal(conflictService.checkAllSlots(slot13, existingFe).filter((r) => !r.ok).length, 0);

  // 2) Menos de 1 hora después (12:30-16:00) en Confirmado -> BLOQUEADO con conflictReason='buffer'
  const slot1230 = [{ slotIndex: 0, salon: 'San Pedro', dateStart: '2026-12-09', dateEnd: '2026-12-09', startTime: '12:30', endTime: '16:00', status: 'Confirmado' }];
  const beBuffer = await evaluateSlotsConflictsAgainstDb(conn, slot1230);
  assert.equal(beBuffer.ok, false);
  assert.equal(beBuffer.hardConflicts.length, 1);
  assert.equal(beBuffer.hardConflicts[0].conflictReason, 'buffer');
  assert.ok(beBuffer.hardConflicts[0].message.includes('1 h'));
  assert.ok(beBuffer.hardConflicts[0].message.includes('09/12/2026'));

  const feBuffer = conflictService.checkAllSlots(slot1230, existingFe).filter((r) => !r.ok);
  assert.equal(feBuffer.length, 1);
  assert.equal(feBuffer[0].conflictReason, 'buffer');

  // 3) Menos de 1 hora antes (06:00-07:30) vs 08:00-12:00 -> BLOQUEADO; 06:00-07:00 -> PERMITIDO
  const slotBeforeBlocked = [{ slotIndex: 0, salon: 'San Pedro', dateStart: '2026-12-09', dateEnd: '2026-12-09', startTime: '06:00', endTime: '07:30', status: 'Pre reserva' }];
  const slotBeforeAllowed = [{ slotIndex: 0, salon: 'San Pedro', dateStart: '2026-12-09', dateEnd: '2026-12-09', startTime: '06:00', endTime: '07:00', status: 'Pre reserva' }];
  assert.equal((await evaluateSlotsConflictsAgainstDb(conn, slotBeforeBlocked)).ok, false);
  assert.equal((await evaluateSlotsConflictsAgainstDb(conn, slotBeforeAllowed)).ok, true);

  // 4) Estado no bloqueante (Seguimiento / Lista de Espera) con margen < 1h -> PERMITIDO con warning
  const slotSeguimiento = [{ slotIndex: 0, salon: 'San Pedro', dateStart: '2026-12-09', dateEnd: '2026-12-09', startTime: '12:30', endTime: '16:00', status: 'Seguimiento' }];
  const beWarn = await evaluateSlotsConflictsAgainstDb(conn, slotSeguimiento);
  assert.equal(beWarn.ok, true);
  assert.equal(beWarn.warnings.length, 1);
  assert.equal(beWarn.warnings[0].conflictReason, 'buffer');

  const feWarn = conflictService.checkAllSlots(slotSeguimiento, existingFe);
  assert.equal(feWarn.filter((r) => !r.ok).length, 0);
  assert.equal(feWarn.filter((r) => r.type === 'warning').length, 1);
});

test('Mantenimiento: bloquea solo por traslape exacto (sin margen de 1h) y permite Cotización/Seguimiento con aviso', async () => {
  const maintDb = [
    {
      id: 'evt_maint',
      id_grupo: 'evt_maint',
      nombre: 'MANTENIMIENTO',
      nombre_salon: 'San Pedro',
      fecha_evento: '2026-12-09',
      hora_inicio: '08:00:00',
      hora_fin: '12:00:00',
      estado: 'Mantenimiento',
    },
  ];
  const conn = createMockConn({ dbEvents: maintDb });

  // Pegado después de mantenimiento (12:00-15:00) -> PERMITIDO (sin buffer de 1h contra Mantenimiento)
  const adjacentConfirmed = [{ slotIndex: 0, salon: 'San Pedro', dateStart: '2026-12-09', dateEnd: '2026-12-09', startTime: '12:00', endTime: '15:00', status: 'Confirmado' }];
  assert.equal((await evaluateSlotsConflictsAgainstDb(conn, adjacentConfirmed)).ok, true);

  // Traslape directo con Mantenimiento en Confirmado -> BLOQUEADO
  const overlapConfirmed = [{ slotIndex: 0, salon: 'San Pedro', dateStart: '2026-12-09', dateEnd: '2026-12-09', startTime: '10:00', endTime: '14:00', status: 'Confirmado' }];
  const blocked = await evaluateSlotsConflictsAgainstDb(conn, overlapConfirmed);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.hardConflicts[0].type, 'maintenance');

  // Traslape directo con Mantenimiento en 1er Cotizacion -> PERMITIDO con aviso
  const overlapQuote = [{ slotIndex: 0, salon: 'San Pedro', dateStart: '2026-12-09', dateEnd: '2026-12-09', startTime: '10:00', endTime: '14:00', status: '1er Cotizacion' }];
  const warned = await evaluateSlotsConflictsAgainstDb(conn, overlapQuote);
  assert.equal(warned.ok, true);
  assert.equal(warned.warnings.length, 1);
});

test('Salones sin conflicto (salonConflictDisabled) y helpers de tiempo funcionan de forma consistente', async () => {
  assert.equal(clockRangesOverlap('08:00', '12:00', '12:00', '16:00'), false);
  assert.equal(timesOverlap('08:00', '12:00', '12:00', '16:00'), false);
  assert.equal(clockRangesOverlapWithBuffer('08:00', '12:00', '12:00', '16:00', 60), true);
  assert.equal(timesOverlapWithBuffer('08:00', '12:00', '12:00', '16:00', 60), true);
  assert.equal(clockRangesOverlapWithBuffer('08:00', '12:00', '13:00', '16:00', 60), false);
  assert.equal(timesOverlapWithBuffer('08:00', '12:00', '13:00', '16:00', 60), false);

  const dbEvents = [
    {
      id: 'evt_other',
      id_grupo: 'evt_other',
      nombre: 'Otro',
      nombre_salon: 'No usa Salon',
      fecha_evento: '2026-12-09',
      hora_inicio: '08:00:00',
      hora_fin: '17:00:00',
      estado: 'Confirmado',
    },
  ];
  const conn = createMockConn({ dbEvents, noConflictSalons: ['No usa Salon'] });
  const slots = [
    { slotIndex: 0, salon: 'no usa salon', dateStart: '2026-12-09', dateEnd: '2026-12-09', startTime: '08:00', endTime: '17:00', status: 'Confirmado' },
  ];
  const res = await evaluateSlotsConflictsAgainstDb(conn, slots);
  assert.equal(res.ok, true);
});

test('slotsFromEventSeries agrupa solo días consecutivos y NO absorbe días libres intermedios', () => {
  // 1) Días consecutivos (08, 09, 10) -> 1 solo rango 08..10
  const consecutive = [
    { id: 'evt_1', salon: 'San Pedro', date: '2026-12-08', endDate: '2026-12-10', startTime: '08:00', endTime: '17:00', status: 'Confirmado', slotPax: 25, mainSalon: 'San Pedro' },
    { id: 'evt_1_s1_20261209', salon: 'San Pedro', date: '2026-12-09', endDate: '2026-12-10', startTime: '08:00', endTime: '17:00', status: 'Confirmado', slotPax: 25, mainSalon: 'San Pedro' },
    { id: 'evt_1_s1_20261210', salon: 'San Pedro', date: '2026-12-10', endDate: '2026-12-10', startTime: '08:00', endTime: '17:00', status: 'Confirmado', slotPax: 25, mainSalon: 'San Pedro' },
  ];
  const merged = slotsFromEventSeries(consecutive);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].dateStart, '2026-12-08');
  assert.equal(merged[0].dateEnd, '2026-12-10');

  // 2) Días no consecutivos (08 y 10, saltando 09) -> 2 filas separadas sin absorber el 09
  const nonContiguous = [
    { id: 'evt_2', salon: 'San Pedro', date: '2026-12-08', endDate: '2026-12-10', startTime: '08:00', endTime: '17:00', status: 'Confirmado', slotPax: 25, mainSalon: 'San Pedro' },
    { id: 'evt_2_s2_20261210', salon: 'San Pedro', date: '2026-12-10', endDate: '2026-12-10', startTime: '08:00', endTime: '17:00', status: 'Confirmado', slotPax: 25, mainSalon: 'San Pedro' },
  ];
  const split = slotsFromEventSeries(nonContiguous);
  assert.equal(split.length, 2);
  assert.equal(split[0].dateStart, '2026-12-08');
  assert.equal(split[0].dateEnd, '2026-12-08');
  assert.equal(split[1].dateStart, '2026-12-10');
  assert.equal(split[1].dateEnd, '2026-12-10');
});

test('Matriz completa de los 10 estados (+ Realizado): bloqueos, advertencias e ignorados en frontend y backend', async () => {
  const confirmedDb = [
    {
      id: 'evt_conf',
      id_grupo: 'evt_conf',
      nombre: 'Boda Principal',
      nombre_salon: 'San Pedro',
      fecha_evento: '2026-12-15',
      hora_inicio: '10:00:00',
      hora_fin: '14:00:00',
      estado: 'Confirmado',
    },
  ];
  const confirmedFe = [
    {
      id: 'evt_conf',
      groupId: 'evt_conf',
      name: 'Boda Principal',
      salon: 'San Pedro',
      date: '2026-12-15',
      startTime: '10:00',
      endTime: '14:00',
      status: 'Confirmado',
    },
  ];
  const conn = createMockConn({ dbEvents: confirmedDb });

  // 1) Estados bloqueantes (Confirmado, Pre reserva, Mantenimiento) NO pueden traslaparse con Confirmado
  for (const st of ['Confirmado', 'Pre reserva', 'Mantenimiento']) {
    const slot = [{ slotIndex: 0, salon: 'San Pedro', dateStart: '2026-12-15', dateEnd: '2026-12-15', startTime: '11:00', endTime: '13:00', status: st }];
    const be = await evaluateSlotsConflictsAgainstDb(conn, slot);
    const fe = conflictService.checkAllSlots(slot, confirmedFe);
    assert.equal(be.ok, false, `Backend debe bloquear ${st} sobre Confirmado`);
    assert.equal(fe.filter((r) => !r.ok).length, 1, `Frontend debe bloquear ${st} sobre Confirmado`);
  }

  // 2) Estados de cotización/seguimiento/espera SÍ permiten guardar pero muestran warning
  for (const st of ['Reserva sin Cotizacion', '1er Cotizacion', 'Seguimiento', 'Lista de Espera']) {
    const slot = [{ slotIndex: 0, salon: 'San Pedro', dateStart: '2026-12-15', dateEnd: '2026-12-15', startTime: '11:00', endTime: '13:00', status: st }];
    const be = await evaluateSlotsConflictsAgainstDb(conn, slot);
    const fe = conflictService.checkAllSlots(slot, confirmedFe);
    assert.equal(be.ok, true, `Backend debe permitir ${st} con aviso`);
    assert.equal(be.warnings.length, 1, `Backend debe emitir aviso para ${st}`);
    assert.equal(fe.filter((r) => !r.ok).length, 0, `Frontend debe permitir ${st}`);
    assert.equal(fe.filter((r) => r.type === 'warning').length, 1, `Frontend debe emitir aviso para ${st}`);
  }

  // 3) Estados cerrados/inactivos (Cancelado, Perdido, Mantenimiento Realizado, Realizado): ni bloquean ni reciben avisos
  for (const st of ['Cancelado', 'Perdido', 'Mantenimiento Realizado', 'Realizado']) {
    const slot = [{ slotIndex: 0, salon: 'San Pedro', dateStart: '2026-12-15', dateEnd: '2026-12-15', startTime: '11:00', endTime: '13:00', status: st }];
    const be = await evaluateSlotsConflictsAgainstDb(conn, slot);
    const fe = conflictService.checkAllSlots(slot, confirmedFe);
    assert.equal(be.ok, true, `Backend debe ignorar ${st}`);
    assert.equal(be.warnings.length, 0, `Backend no debe emitir aviso para ${st}`);
    assert.equal(fe.filter((r) => !r.ok || r.type === 'warning').length, 0, `Frontend debe ignorar ${st}`);
  }
});

test('Sincronización bidireccional de fechas multi-día: expandir, reducir y editar salón secundario', () => {
  // 1) Expandir evento de 1 día a 3 días (slot único sigue automáticamente)
  const exp1 = syncSlotsWithGlobalDateChange(
    { date: '2026-12-08', endDate: '2026-12-08' },
    [{ salon: 'San Pedro', dateStart: '2026-12-08', dateEnd: '2026-12-08', isPrincipal: true }],
    'endDate',
    '2026-12-10'
  );
  assert.equal(exp1.nextDate, '2026-12-08');
  assert.equal(exp1.nextEndDate, '2026-12-10');
  assert.equal(exp1.nextSlots[0].dateStart, '2026-12-08');
  assert.equal(exp1.nextSlots[0].dateEnd, '2026-12-10');

  // 2) Expandir evento con 2 salones: el que llegaba al límite global se expande, el personalizado interno se preserva
  const exp2 = syncSlotsWithGlobalDateChange(
    { date: '2026-12-08', endDate: '2026-12-10' },
    [
      { salon: 'San Pedro', dateStart: '2026-12-08', dateEnd: '2026-12-10', isPrincipal: true },
      { salon: 'Mesa Reservada', dateStart: '2026-12-09', dateEnd: '2026-12-09', isPrincipal: false },
    ],
    'endDate',
    '2026-12-12'
  );
  assert.equal(exp2.nextSlots[0].dateEnd, '2026-12-12');
  assert.equal(exp2.nextSlots[1].dateStart, '2026-12-09');
  assert.equal(exp2.nextSlots[1].dateEnd, '2026-12-09');

  // 3) Reducir evento de 3 días a 2 días: el slot que sobresalía se recorta dentro del nuevo rango (cero "fuera de rango")
  const shrink = syncSlotsWithGlobalDateChange(
    { date: '2026-12-08', endDate: '2026-12-10' },
    [
      { salon: 'San Pedro', dateStart: '2026-12-08', dateEnd: '2026-12-10', isPrincipal: true },
      { salon: 'Mesa Reservada', dateStart: '2026-12-10', dateEnd: '2026-12-10', isPrincipal: false },
    ],
    'endDate',
    '2026-12-09'
  );
  assert.equal(shrink.nextEndDate, '2026-12-09');
  assert.equal(shrink.nextSlots[0].dateEnd, '2026-12-09');
  assert.equal(shrink.nextSlots[1].dateStart, '2026-12-09');
  assert.equal(shrink.nextSlots[1].dateEnd, '2026-12-09');

  // 4) Editar fecha final en un salón secundario: el periodo global se recalcula a [min, max]
  const secEdit = syncGlobalDatesFromSlots(
    { date: '2026-12-08', endDate: '2026-12-10', salon: 'San Pedro' },
    [
      { salon: 'San Pedro', dateStart: '2026-12-08', dateEnd: '2026-12-10', startTime: '08:00', endTime: '17:00', isPrincipal: true },
      { salon: 'Mesa Reservada', dateStart: '2026-12-11', dateEnd: '2026-12-12', startTime: '08:00', endTime: '12:00', isPrincipal: false },
    ],
    1,
    'dateEnd'
  );
  assert.equal(secEdit.nextFormPatch.date, '2026-12-08');
  assert.equal(secEdit.nextFormPatch.endDate, '2026-12-12');
  assert.equal(secEdit.nextFormPatch.salon, 'San Pedro');
});

test('Cambiar cantidad de días en un evento multi-día editado desde día 2 nunca genera auto-choque', async () => {
  // Evento guardado originalmente de 3 días (Dec 08..10)
  const dbEvents = [
    { id: 'evt_multi', id_grupo: 'evt_multi', nombre: 'Congreso', nombre_salon: 'San Pedro', fecha_evento: '2026-12-08', hora_inicio: '08:00:00', hora_fin: '17:00:00', estado: 'Confirmado' },
    { id: 'evt_multi_s1_20261209', id_grupo: 'evt_multi', nombre: 'Congreso', nombre_salon: 'San Pedro', fecha_evento: '2026-12-09', hora_inicio: '08:00:00', hora_fin: '17:00:00', estado: 'Confirmado' },
    { id: 'evt_multi_s1_20261210', id_grupo: 'evt_multi', nombre: 'Congreso', nombre_salon: 'San Pedro', fecha_evento: '2026-12-10', hora_inicio: '08:00:00', hora_fin: '17:00:00', estado: 'Confirmado' },
  ];
  const conn = createMockConn({ dbEvents });

  // A) Expandir a 5 días (Dec 08..12) abriendo desde día 2
  const expanded5Days = ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12'].map((d, idx) => ({
    id: idx === 0 ? 'evt_multi' : `evt_multi_s1_${d.replace(/-/g, '')}`,
    groupId: 'evt_multi',
    slotIndex: 0,
    _isExpandedDay: true,
    salon: 'San Pedro',
    date: d,
    startTime: '08:00',
    endTime: '17:00',
    status: 'Confirmado',
  }));
  const resExpand = await evaluateSlotsConflictsAgainstDb(conn, expanded5Days, {
    excludeEventId: 'evt_multi_s1_20261209',
    excludeGroupId: 'evt_multi',
  });
  assert.equal(resExpand.ok, true);
  assert.equal(resExpand.hardConflicts.length, 0);

  // B) Reducir a 2 días (Dec 08..09) abriendo desde día 2
  const shrunk2Days = expanded5Days.slice(0, 2);
  const resShrink = await evaluateSlotsConflictsAgainstDb(conn, shrunk2Days, {
    excludeEventId: 'evt_multi_s1_20261209',
    excludeGroupId: 'evt_multi',
  });
  assert.equal(resShrink.ok, true);
  assert.equal(resShrink.hardConflicts.length, 0);
});

test('Cambio rápido de estado (updateEventStatus) bloquea 409 si hay traslape y permite si el salón está libre', async () => {
  const dbEvents = [
    {
      id: 'evt_existing_conf',
      id_grupo: 'evt_existing_conf',
      nombre: 'Evento Confirmado',
      nombre_salon: 'San Pedro',
      fecha_evento: '2026-12-20',
      hora_inicio: '09:00:00',
      hora_fin: '13:00:00',
      estado: 'Confirmado',
    },
    {
      id: 'evt_waitlist',
      id_grupo: 'evt_waitlist',
      nombre: 'En Espera',
      nombre_salon: 'San Pedro',
      fecha_evento: '2026-12-20',
      hora_inicio: '10:00:00',
      hora_fin: '14:00:00',
      estado: 'Lista de Espera',
    },
    {
      id: 'evt_free_slot',
      id_grupo: 'evt_free_slot',
      nombre: 'Evento Libre',
      nombre_salon: 'San Pedro',
      fecha_evento: '2026-12-20',
      hora_inicio: '15:00:00',
      hora_fin: '18:00:00',
      estado: 'Cancelado',
    },
  ];

  // 1) Lista de Espera -> Confirmado con traslape -> debe rechazar con HTTP 409 SALON_CONFLICT y NO actualizar
  const connBlocked = createMockConn({ dbEvents });
  await assert.rejects(
    () => updateEventStatus('evt_waitlist', { status: 'Confirmado' }, connBlocked),
    (err) => err?.status === 409 && err?.extra?.code === 'SALON_CONFLICT'
  );
  assert.equal(connBlocked.updates.length, 0, 'No debe ejecutar UPDATE si hay conflicto');

  // 2) Lista de Espera -> Mantenimiento con traslape sobre Confirmado -> también debe rechazar con 409
  const connMaintBlocked = createMockConn({ dbEvents });
  await assert.rejects(
    () => updateEventStatus('evt_waitlist', { status: 'Mantenimiento' }, connMaintBlocked),
    (err) => err?.status === 409 && err?.extra?.code === 'SALON_CONFLICT'
  );
  assert.equal(connMaintBlocked.updates.length, 0);

  // 3) Cancelado -> Confirmado en horario libre (>= 1h después: 15:00 vs 13:00) -> PERMITIDO
  const connAllowed = createMockConn({ dbEvents });
  const okRes = await updateEventStatus('evt_free_slot', { status: 'Confirmado' }, connAllowed);
  assert.equal(okRes.status, 'Confirmado');
  assert.equal(connAllowed.updates.length, 1);

  // 4) Confirmado -> Cancelado -> siempre permitido sin bloqueo
  const connCancel = createMockConn({ dbEvents });
  const cancelRes = await updateEventStatus('evt_existing_conf', { status: 'Cancelado' }, connCancel);
  assert.equal(cancelRes.status, 'Cancelado');
  assert.equal(connCancel.updates.length, 1);
});

test('Disponibilidad en Timeline y Móvil: solo bloqueantes consumen horas libres y priorizan sobre cotizaciones', () => {
  // 1) Estados ocultos en Timeline
  assert.equal(isTimelineVisibleEvent({ status: 'Cancelado' }), false);
  assert.equal(isTimelineVisibleEvent({ status: 'Perdido' }), false);
  assert.equal(isTimelineVisibleEvent({ status: 'Mantenimiento Realizado' }), false);
  assert.equal(isTimelineVisibleEvent({ status: 'Realizado' }), false);
  assert.equal(isTimelineVisibleEvent({ status: 'Lista de Espera' }), true);

  // 2) Salón solo con cotizaciones/lista de espera -> 100% libre (06:00-24:00)
  const quotesOnly = computeSalonAvailabilityTimeline(
    [
      { id: 'q1', status: '1er Cotizacion', startTime: '09:00', endTime: '12:00' },
      { id: 'q2', status: 'Lista de Espera', startTime: '14:00', endTime: '18:00' },
    ],
    { dayStartMin: 6 * 60, dayEndMin: 24 * 60, minSlotMinutes: 60 }
  );
  assert.equal(quotesOnly.statusType, 'libres');
  assert.equal(quotesOnly.hasBlockingEvents, false);
  assert.equal(quotesOnly.freeBlocks.length, 1);
  assert.equal(quotesOnly.freeBlocks[0].startTime, '06:00');
  assert.equal(quotesOnly.freeBlocks[0].endTime, '24:00');

  // 3) Confirmado (09:00-12:00) + Seguimiento (15:00-17:00) -> solo Confirmado (+1h margen: 08:00-13:00) bloquea
  const mixed = computeSalonAvailabilityTimeline(
    [
      { id: 'c1', status: 'Confirmado', startTime: '09:00', endTime: '12:00' },
      { id: 's1', status: 'Seguimiento', startTime: '15:00', endTime: '17:00' },
    ],
    { dayStartMin: 6 * 60, dayEndMin: 24 * 60, minSlotMinutes: 60 }
  );
  assert.equal(mixed.statusType, 'parcial');
  assert.equal(mixed.freeBlocks.length, 2);
  assert.deepEqual(
    mixed.freeBlocks.map((b) => `${b.startTime}-${b.endTime}`),
    ['06:00-08:00', '13:00-24:00']
  );

  // 4) En un bloque horario con Lista de Espera y Confirmado simultáneos, gana Confirmado
  const picked = pickPrimaryBlockEvent(
    [
      { id: 'w1', status: 'Lista de Espera', startTime: '09:00', endTime: '12:00' },
      { id: 'c1', status: 'Confirmado', startTime: '09:00', endTime: '12:00' },
    ],
    8 * 60,
    11 * 60
  );
  assert.equal(picked?.id, 'c1');
});


