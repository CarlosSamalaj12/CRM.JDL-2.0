import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  hasPendingMontajeDraft,
  mergePendingMontajeIntoDias,
  prepareInformeCompletoDias,
} from '../src/modules/informes/pages/constructor/constructorUtils.js';

const ROOT = process.cwd();

function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function assertBalancedBraces(css, label) {
  let depth = 0;
  for (const ch of css) {
    if (ch === '{') depth += 1;
    else if (ch === '}') depth -= 1;
    assert.ok(depth >= 0, `${label}: llave de cierre inesperada`);
  }
  assert.equal(depth, 0, `${label}: llaves desbalanceadas (depth=${depth})`);
}

test('hasPendingMontajeDraft y mergePendingMontajeIntoDias auto-incluyen montaje escrito sin perder datos', () => {
  assert.equal(hasPendingMontajeDraft({}), false);
  assert.equal(hasPendingMontajeDraft({ salon: '   ', mesas: '' }), false);
  assert.equal(hasPendingMontajeDraft({ tipo_montaje: 'Escuela' }), true);

  const originalDias = [
    {
      fecha: '2026-12-02',
      salon: 'Santa Catarina',
      horario: '08:00 A 14:00',
      selectedItems: [],
      montaje: [{ salon: 'Santa Catarina', tipo_montaje: 'Banquete' }],
    },
  ];

  // Agregar nuevo borrador usando el salón del día automáticamente
  const resAdd = mergePendingMontajeIntoDias(
    originalDias,
    0,
    { tipo_montaje: 'Escuela', mesas: 'Redondas' },
    null,
    'Salón Fallback'
  );
  assert.equal(resAdd.merged, true);
  assert.equal(resAdd.dias[0].montaje.length, 2);
  assert.equal(resAdd.dias[0].montaje[1].salon, 'Santa Catarina');
  assert.equal(resAdd.dias[0].montaje[1].tipo_montaje, 'Escuela');
  // Inmutabilidad del arreglo original
  assert.equal(originalDias[0].montaje.length, 1);

  // Editar montaje existente vía montajeEditIdx
  const resEdit = mergePendingMontajeIntoDias(
    originalDias,
    0,
    { salon: 'San Pedro', tipo_montaje: 'Auditorio' },
    0,
    'Fallback'
  );
  assert.equal(resEdit.merged, true);
  assert.equal(resEdit.dias[0].montaje.length, 1);
  assert.equal(resEdit.dias[0].montaje[0].salon, 'San Pedro');
  assert.equal(resEdit.dias[0].montaje[0].tipo_montaje, 'Auditorio');
});

test('prepareInformeCompletoDias avisa si un día con contenido no tiene fecha en lugar de omitirlo en silencio', () => {
  const resContentNoDate = prepareInformeCompletoDias(
    [
      {
        fecha: '2026-12-02',
        selectedItems: [{ ingrediente_id: 5, ingrediente_nombre: 'Café', cantidad: 1 }],
      },
      {
        fecha: '',
        selectedItems: [{ ingrediente_id: 8, ingrediente_nombre: 'Tamal', cantidad: 10 }],
      },
    ],
    () => ({ menu_id: null, descripcion_montaje: '{}', comentario_menu: null })
  );
  assert.equal(resContentNoDate.ok, false);
  assert.match(resContentNoDate.error, /Día 2/);
  assert.match(resContentNoDate.error, /no tiene fecha/i);

  // Un día completamente vacío sin fecha no bloquea si hay otro día válido
  const resEmptyExtra = prepareInformeCompletoDias(
    [
      {
        fecha: '2026-12-02',
        selectedItems: [{ ingrediente_id: 5, ingrediente_nombre: 'Café', cantidad: 1 }],
      },
      {
        fecha: '',
        selectedItems: [],
        montaje: [],
        alertas: [],
      },
    ],
    () => ({ menu_id: null, descripcion_montaje: '{}', comentario_menu: null })
  );
  assert.equal(resEmptyExtra.ok, true);
  assert.equal(resEmptyExtra.diasPayload.length, 1);
});

test('ConstructorInforme nunca deshabilita Guardar por !hasChanges, protege carga de versión y limpia referencias huérfanas', () => {
  const jsx = read('src/modules/informes/pages/ConstructorInforme.jsx');

  assert.doesNotMatch(
    jsx,
    /disabled=\{loading\s*\|\|\s*saving\s*\|\|\s*!hasChanges\}/,
    'Guardar no debe bloquearse por !hasChanges'
  );
  assert.match(jsx, /const saveDisabled = loading \|\| loadingVersion \|\| saving;/);
  assert.match(jsx, /className="pos-unsaved-indicator"/);
  assert.match(jsx, /mergePendingMontajeIntoDias\(/);
  assert.match(jsx, /const hasOrphanOption = Boolean\(item\.opcion_id\) && !item\.opcion_nombre;/);
  assert.match(jsx, /const hasOrphanMenu = Boolean\(d\.menu_id\) && !d\.nombre_menu;/);
  assert.doesNotMatch(
    jsx,
    /targetDay\.selectedItems\s*=/,
    'trasladarDiaAFecha no debe mutar targetDay.selectedItems directamente'
  );
});

test('informesApi aplica timeout en guardado y backend auto-limpia menús/opciones eliminadas manteniendo bloqueo de ingredientes', () => {
  const apiJs = read('src/modules/informes/services/informesApi.js');
  assert.match(apiJs, /SAVE_INFORME_TIMEOUT_MS/);
  assert.match(apiJs, /fetchWithTimeout\(`\$\{apiUrl\}\/api\/informes\/completo`/);
  assert.match(apiJs, /err\?\.name === 'AbortError'/);

  const serviceJs = read('backend/src/services/informeService.js');
  assert.match(serviceJs, /autoCleanDeletedOptionals\s*=\s*false/);
  assert.match(serviceJs, /autoCleanDeletedOptionals:\s*true/);
  assert.match(serviceJs, /cleaned_references:\s*cleanedReferences/);
  assert.match(serviceJs, /missingIngredientes\.length > 0/);
  assert.match(serviceJs, /mismatchedOpciones\.length > 0/);
});

test('CSS del control de cantidad (- [ ] +) en el ticket vence el padding global de body.informes-theme button', () => {
  const css = read('src/modules/informes/styles/pos-constructor/part-02.css');
  assertBalancedBraces(css, 'pos-constructor/part-02.css');

  assert.match(
    css,
    /body\.informes-theme\s+\.pos-ticket-item-qty-control\s*\{[\s\S]*?flex-shrink:\s*0;/
  );
  assert.match(
    css,
    /body\.informes-theme\s+\.pos-ticket-qty-btn\s*\{[\s\S]*?padding:\s*0;/
  );
  assert.match(
    css,
    /body\.informes-theme\s+\.pos-ticket-qty-input\s*\{[\s\S]*?padding:\s*0\s+2px;/
  );
});

test('InformeCreator usa actualizaciones funcionales inmutables de dias y protege activeDay', () => {
  const creatorJsx = read('src/modules/informes/pages/InformeCreator.jsx');
  assert.match(creatorJsx, /if \(dias\.length > 0 && activeDay >= dias\.length\)/);
  assert.doesNotMatch(creatorJsx, /newDias\[diaIndex\]\.selectedItems\s*=/);
  assert.doesNotMatch(creatorJsx, /updated\[diaIndex\]\.platilloDetalle\s*=/);
});
