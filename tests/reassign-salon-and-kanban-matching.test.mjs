import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { reassignSlotSchema } from '../backend/src/validators/informeValidators.js';

const ROOT = resolve(process.cwd());
const read = (rel) => readFileSync(resolve(ROOT, rel), 'utf8');

describe('Reasignar Salón — Validador y Backend (informeService)', () => {
  it('reassignSlotSchema acepta diaId, sourceFecha, sourceSalon, targetPax y updateDayContent', () => {
    const parsed = reassignSlotSchema.safeParse({
      targetSlotId: '25249_s2_20270115',
      targetSalon: 'San Pedro',
      targetHorario: '15:00 - 18:00',
      targetFecha: '2027-01-15',
      targetPax: 130,
      sourceFecha: '2027-01-16',
      sourceSalon: 'Tres Volcanes',
      diaId: 4997,
      updateDayContent: true,
    });
    assert.equal(parsed.success, true);
    assert.equal(parsed.data.diaId, 4997);
    assert.equal(parsed.data.targetPax, 130);
    assert.equal(parsed.data.sourceSalon, 'Tres Volcanes');
  });

  it('updateTargetDiaMontaje usa DATE_FORMAT ISO, respeta diaId/sourceFecha+sourceSalon, bloquea colisiones 409, limpia vacíos y actualiza PAX', () => {
    const src = read('backend/src/services/informeService.js');
    assert.match(src, /DATE_FORMAT\(fecha_evento,\s*'%Y-%m-%d'\)\s+AS\s+fecha_iso/);
    assert.match(src, /ORDER BY \(id = \?\) DESC, version DESC, id DESC/);
    assert.match(src, /if \(diaRowHasContent\(col\)\)\s*\{\s*throw createHttpError\(\s*409,/s);
    assert.match(src, /DELETE FROM informe_dias_detalle WHERE id = \? AND informe_id = \?/);
    assert.match(src, /if \(safeTargetPax\) m\.num_personas = safeTargetPax;/);
    assert.match(src, /movedDiaId:\s*moveResult\?\.movedDiaId/);
  });

  it('informeController devuelve movedDiaId, targetFecha y targetPax al reasignar', () => {
    const src = read('backend/src/controllers/informeController.js');
    assert.match(src, /movedDiaId:\s*result\.movedDiaId/);
    assert.match(src, /targetFecha:\s*result\.targetFecha/);
    assert.match(src, /io\.emit\('informe:reassigned',\s*result\)/);
  });
});

describe('Kanban TIENE_INFORME_DIA_SQL — Emparejamiento estricto por Fecha + Salón', () => {
  it('filtra informes activos no eliminados y valida coincidencia de salón en descripcion_montaje', () => {
    const src = read('backend/src/services/events/eventsHelpers.js');
    assert.match(src, /AND ie\.deleted_at IS NULL\s+AND \(ie\.estado IS NULL OR ie\.estado = 'activo'\)/);
    assert.match(src, /JSON_VALUE\(dd\.descripcion_montaje,\s*'\$\.salon'\)/);
    assert.match(src, /JSON_VALUE\(dd\.descripcion_montaje,\s*'\$\.montajes\[0\]\.salon'\)/);
    assert.match(src, /JSON_EXTRACT\(dd\.descripcion_montaje,\s*'\$\.montajes\[\*\]\.salon'\)/);
  });
});

describe('Frontend — ReassignSalonModal, InformeView, EventCard y Kanban', () => {
  it('ReassignSalonModal soporta activeDia, selector de día en multi-día y envía diaId/sourceFecha/sourceSalon/targetPax', () => {
    const src = read('src/modules/informes/components/ReassignSalonModal.jsx');
    assert.match(src, /activeDia = null/);
    assert.match(src, /selectedSourceDiaId/);
    assert.match(src, /diaId:\s*selectedSourceDia\?\.id \?\? undefined/);
    assert.match(src, /sourceFecha:\s*selectedSourceDia\?\.fecha \|\| undefined/);
    assert.match(src, /sourceSalon:\s*selectedSourceDia\?\.salon \|\| undefined/);
    assert.match(src, /targetPax:/);
    assert.match(src, /movedDiaId:\s*res\?\.movedDiaId/);
  });

  it('InformeView filtra por diaId o fecha+salón sin mezclar dos salones del mismo día y navega al destino tras reasignar', () => {
    const src = read('src/modules/informes/pages/InformeView.jsx');
    assert.match(src, /searchParams\.get\('diaId'\)/);
    assert.match(src, /searchParams\.get\('salon'\)/);
    assert.match(src, /const optVal = item\.dia\?\.id \? `id:\$\{item\.dia\.id\}`/);
    assert.match(src, /activeDia=\{activeDiaForReassign\}/);
    assert.match(src, /if \(newInfo\?\.movedDiaId\) nextParams\.set\('diaId'/);
  });

  it('EventCard navega con date + salon y Kanban invalida caché con useRef en informe:reassigned', () => {
    const cardSrc = read('src/modules/informes/components/EventCard.jsx');
    const kanbanSrc = read('src/modules/informes/pages/Kanban.jsx');

    assert.match(cardSrc, /params\.set\('salon',\s*cardSalon\)/);
    assert.match(kanbanSrc, /useDataSyncMulti\(\['evento_status',\s*'evento',\s*'informe',\s*'informes'/);
    assert.match(kanbanSrc, /onEvent\('informe:reassigned'/);
    assert.match(kanbanSrc, /loadEventsRef\.current\?\.\(\)/);
  });

  it('ConstructorInforme pasa activeDia a ReassignSalonModal y no sobrescribe silenciosamente un salón ya definido', () => {
    const src = read('src/modules/informes/pages/ConstructorInforme.jsx');
    assert.match(src, /if \(cdMatch\?\.salon && !salon\)/);
    assert.match(src, /activeDia=\{diaActivo \? \{/);
    assert.match(src, /itemsCount:\s*Array\.isArray\(diaActivo\.selectedItems\)/);
  });
});
