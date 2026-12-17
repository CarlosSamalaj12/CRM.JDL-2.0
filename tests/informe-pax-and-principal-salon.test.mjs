import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { slotsFromEventSeries } from '../src/utils/eventSeriesInPast.js';

const ROOT = resolve(process.cwd());
const read = (rel) => readFileSync(resolve(ROOT, rel), 'utf8');

describe('Blindaje PAX en Informe de Evento', () => {
  it('InformeDocumentView.jsx prioriza diaPax sobre informe.Pax en PERSONAS (NO. PAX)', () => {
    const src = read('src/modules/informes/pages/informeView/InformeDocumentView.jsx');
    assert.match(src, /PERSONAS \(NO\. PAX\)/);
    assert.match(src, /\(diaPax && diaPax !== '-'\)\s*\?\s*diaPax\s*:\s*\(informe\.Pax \|\| '-'\)/);
    assert.doesNotMatch(src, /\{informe\.Pax \|\| diaPax \|\| '-'\} Pax/);
  });

  it('informeService.js prioriza EsPrincipal === 1 antes del fallback por nombre de salón', () => {
    const src = read('backend/src/services/informeService.js');
    assert.match(src, /SELECT Idocupacion, FechaEvento, Salon, Pax, HoraI, HoraF, NoDoc, SalonPrincipal, EsPrincipal/);
    assert.match(src, /seriesSlots\.find\(\(s\) => Number\(s\.EsPrincipal \|\| 0\) === 1\)/);
  });
});

describe('Blindaje Salón Principal por slot exacto (slotsFromEventSeries)', () => {
  it('mantiene isPrincipal en Tres Volcanes 28/12 (200 pax) aunque exista Tres Volcanes 27/12 (10 pax)', () => {
    const series = [
      { id: 'res_1', groupId: 'res_1', salon: 'Tres Volcanes', mainSalon: 'Tres Volcanes', isPrincipal: false, date: '2026-12-27', startTime: '18:00', endTime: '22:00', status: 'Confirmado', slotPax: 10, pax: 10 },
      { id: 'res_1_s2_20261228', groupId: 'res_1', salon: 'San Francisco', mainSalon: 'Tres Volcanes', isPrincipal: false, date: '2026-12-28', startTime: '06:00', endTime: '16:00', status: 'Confirmado', slotPax: 20, pax: 20 },
      { id: 'res_1_s3_20261228', groupId: 'res_1', salon: 'Muelle', mainSalon: 'Tres Volcanes', isPrincipal: false, date: '2026-12-28', startTime: '16:00', endTime: '17:00', status: 'Confirmado', slotPax: 200, pax: 200 },
      { id: 'res_1_s6_20261228', groupId: 'res_1', salon: 'Tres Volcanes', mainSalon: 'Tres Volcanes', isPrincipal: true, date: '2026-12-28', startTime: '18:00', endTime: '23:59', status: 'Confirmado', slotPax: 200, pax: 200 },
      { id: 'res_1_s7_20261228', groupId: 'res_1', salon: 'Jardin Vaqueros', mainSalon: 'Tres Volcanes', isPrincipal: false, date: '2026-12-28', startTime: '18:00', endTime: '23:59', status: 'Confirmado', slotPax: 200, pax: 200 },
    ];

    const slots = slotsFromEventSeries(series, series[0]);
    const principals = slots.filter((s) => s.isPrincipal === true);

    assert.equal(principals.length, 1);
    assert.equal(principals[0].salon, 'Tres Volcanes');
    assert.equal(principals[0].dateStart, '2026-12-28');
    assert.equal(principals[0].pax, 200);

    const dec27 = slots.find((s) => s.dateStart === '2026-12-27' && s.salon === 'Tres Volcanes');
    assert.equal(dec27?.isPrincipal, false);
  });

  it('mantiene isPrincipal al cambiar a otro salón (Jardin Vaqueros) en fecha posterior', () => {
    const series = [
      { id: 'res_1', groupId: 'res_1', salon: 'Tres Volcanes', mainSalon: 'Jardin Vaqueros', isPrincipal: false, date: '2026-12-27', startTime: '18:00', endTime: '22:00', status: 'Confirmado', slotPax: 10, pax: 10 },
      { id: 'res_1_s7_20261228', groupId: 'res_1', salon: 'Jardin Vaqueros', mainSalon: 'Jardin Vaqueros', isPrincipal: true, date: '2026-12-28', startTime: '18:00', endTime: '23:59', status: 'Confirmado', slotPax: 200, pax: 200 },
    ];

    const slots = slotsFromEventSeries(series, series[0]);
    const principals = slots.filter((s) => s.isPrincipal === true);

    assert.equal(principals.length, 1);
    assert.equal(principals[0].salon, 'Jardin Vaqueros');
    assert.equal(principals[0].pax, 200);
  });

  it('no fusiona dos días consecutivos del mismo salón si uno es principal y el otro no', () => {
    const series = [
      { id: 'e1', groupId: 'e1', salon: 'Tres Volcanes', mainSalon: 'Tres Volcanes', isPrincipal: false, date: '2026-12-27', startTime: '18:00', endTime: '22:00', status: 'Confirmado', slotPax: 200, pax: 200 },
      { id: 'e1_s2_20261228', groupId: 'e1', salon: 'Tres Volcanes', mainSalon: 'Tres Volcanes', isPrincipal: true, date: '2026-12-28', startTime: '18:00', endTime: '22:00', status: 'Confirmado', slotPax: 200, pax: 200 },
    ];

    const slots = slotsFromEventSeries(series, series[0]);
    assert.equal(slots.length, 2);
    assert.equal(slots[0].isPrincipal, false);
    assert.equal(slots[1].isPrincipal, true);
    assert.equal(slots[1].dateStart, '2026-12-28');
  });

  it('mantiene compatibilidad legacy por mainSalon si ningún slot trae isPrincipal explícito', () => {
    const series = [
      { id: 'e1', groupId: 'e1', salon: 'San Francisco', mainSalon: 'Muelle', date: '2026-12-27', startTime: '10:00', endTime: '12:00', status: 'Confirmado', slotPax: 20 },
      { id: 'e1_s2_20261228', groupId: 'e1', salon: 'Muelle', mainSalon: 'Muelle', date: '2026-12-28', startTime: '16:00', endTime: '18:00', status: 'Confirmado', slotPax: 200 },
    ];

    const slots = slotsFromEventSeries(series, series[0]);
    const principals = slots.filter((s) => s.isPrincipal === true);
    assert.equal(principals.length, 1);
    assert.equal(principals[0].salon, 'Muelle');
  });
});

describe('Blindaje de persistencia BD/Backend/Frontend para es_principal', () => {
  it('migraciones agregan es_principal a eventos y EsPrincipal a tbl_seguimientocotizaciones con nombre nuevo en migration_log', () => {
    const mig3 = read('backend/src/db/migrations/03_eventsAndQuotes.js');
    const mig7 = read('backend/src/db/migrations/07_startupSchemaAlignments.js');
    const migIdx = read('backend/src/db/migrations/index.js');
    assert.match(mig3, /export async function ensureEventSlotIsPrincipalStructure/);
    assert.match(mig3, /ADD COLUMN es_principal TINYINT\(1\) NOT NULL DEFAULT 0 AFTER salon_principal/);
    assert.match(mig3, /INNER JOIN reserva_salones_fechas r ON r\.id = e\.id/);
    assert.match(mig7, /e\.es_principal AS EsPrincipal/);
    assert.match(migIdx, /name:\s*'EventSlotIsPrincipal',\s*fn:\s*ensureEventSlotIsPrincipalStructure/);
    assert.match(migIdx, /'ensureEventSlotIsPrincipalStructure'/);
  });

  it('backend escribe y lee es_principal en eventos y expone isPrincipal en reservation y state', () => {
    const mut = read('backend/src/services/events/eventsMutationService.js');
    const resSvc = read('backend/src/services/events/eventsConflictAndReservationService.js');
    const reader = read('backend/src/services/legacyState/legacyStateReader.js');
    const writer = read('backend/src/services/legacyState/legacyStateWriter.js');
    const helpers = read('backend/src/services/legacyState/legacyStateHelpers.js');

    assert.match(mut, /es_principal = VALUES\(es_principal\)/);
    assert.match(resSvc, /salon_principal, es_principal,/);
    assert.match(resSvc, /isPrincipal:\s*Number\(e\.es_principal \|\| 0\) === 1 \|\| principalIdsFromTable\.has\(toStr\(e\.id\)\)/);
    assert.match(reader, /salon_principal, es_principal,/);
    assert.match(reader, /isPrincipal:\s*Number\(e\.es_principal \|\| 0\) === 1/);
    assert.match(writer, /es_principal = VALUES\(es_principal\)/);
    assert.match(helpers, /Boolean\(e\.isPrincipal\) !== Boolean\(oldEvent\.isPrincipal\)/);
  });

  it('eventService y ReservationForm priorizan principalSlot al guardar e hidratar', () => {
    const evtSvc = read('src/services/eventService.js');
    const form = read('src/modules/calendar/components/ReservationForm.jsx');

    assert.match(evtSvc, /const mainSalon = String\(\s*principalSlot\?\.salon\s*\|\|\s*eventData\?\.mainSalon/s);
    assert.match(form, /const loadedPrincipalSlot = seriesSlots\.find\(s => s\.isPrincipal === true\) \|\| seriesSlots\[0\] \|\| \{\};/);
    assert.match(form, /const isPrincipalPaxMode = formData\.paxCompartido === 'principal' \|\| formData\.paxCompartido === 2;/);
  });
});
