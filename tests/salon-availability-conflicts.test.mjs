import test from 'node:test';
import assert from 'node:assert/strict';

import {
  evaluateSlotsConflictsAgainstDb,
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

function createMockConn({ dbEvents = [], noConflictSalons = [], selfGroupIds = [] } = {}) {
  return {
    async query(sql, params = []) {
      const normalized = String(sql).replace(/\s+/g, ' ').trim();
      if (normalized.includes("clave = 'salonConflictDisabled'")) {
        return [[{ valor_json: JSON.stringify(noConflictSalons) }]];
      }
      if (normalized.startsWith('SELECT DISTINCT id_grupo FROM eventos')) {
        return [selfGroupIds.map((gid) => ({ id_grupo: gid }))];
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

