import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const readReport = (relPath) =>
  fs.readFileSync(path.resolve('src/modules/reports', relPath), 'utf8');

test('ReportsVentas inicia y restablece el filtro de estado únicamente en Confirmado', () => {
  const src = readReport('ReportsVentas.jsx');
  assert.match(src, /useState\(new Set\(\['Confirmado'\]\)\)/);
  assert.match(src, /setStatusFilter\(new Set\(\['Confirmado'\]\)\)/);
  assert.doesNotMatch(src, /new Set\(\['Confirmado',\s*'Pre reserva'\]\)/);
});

test('ReportsOcupacion inicia el filtro de estado únicamente en Confirmado y mantiene MultiSelect manual', () => {
  const src = readReport('ReportsOcupacion.jsx');
  assert.match(src, /useState\(new Set\(\[STATUS\.CONFIRMADO\]\)\)/);
  assert.doesNotMatch(src, /new Set\(\[STATUS\.PRERESERVA,\s*STATUS\.CONFIRMADO\]\)/);
  assert.match(src, /<MultiSelect[\s\S]*selected=\{statusFilter\}/);
});

test('ReportsProyeccionMetas inicia el filtro de estado únicamente en Confirmado y soporta vacío = todos', () => {
  const src = readReport('ReportsProyeccionMetas.jsx');
  assert.match(src, /useState\(new Set\(\['Confirmado'\]\)\)/);
  assert.doesNotMatch(src, /new Set\(\['Confirmado',\s*'Pre reserva'\]\)/);
  assert.match(src, /statusFilter\.size === 0 \|\| statusFilter\.has\(status\)/);
  assert.match(src, /<MultiSelect[\s\S]*selected=\{statusFilter\}/);
});

test('ReportsOcupacionBarras inicia en solo Confirmado y ofrece MultiSelect manual de estados', () => {
  const src = readReport('ReportsOcupacionBarras.jsx');
  assert.doesNotMatch(src, /const ACTIVE_STATUSES = new Set\(\[STATUS\.CONFIRMADO,\s*STATUS\.PRERESERVA\]\)/);
  assert.match(src, /useState\(\(\) => new Set\(\[STATUS\.CONFIRMADO\]\)\)/);
  assert.match(src, /statusFilter\.size > 0 && !statusFilter\.has\(String\(ev\.status \|\| ''\)\)/);
  assert.match(src, /<MultiSelect[\s\S]*selected=\{statusFilter\}/);
});

test('ReportsVentasHabitaciones filtra por defecto solo Confirmada y permite elegir otros estados manualmente', () => {
  const src = readReport('ReportsVentasHabitaciones.jsx');
  assert.match(src, /const \[estadoFilter, setEstadoFilter\] = useState\('Confirmada'\)/);
  assert.match(src, /estado:\s*estadoFilter \|\| undefined/);
  assert.match(src, /<BentoSelect[\s\S]*value=\{estadoFilter\}/);
  assert.match(src, /value:\s*'Confirmada'/);
  assert.match(src, /value:\s*'Pendiente'/);
  assert.match(src, /value:\s*'Cancelada'/);
});

test('Los demás reportes financieros/operativos mantienen Confirmado como criterio por defecto', () => {
  const comisiones = readReport('ReportsComisiones.jsx');
  assert.match(comisiones, /const ACTIVE_STATUSES = new Set\(\[\s*'Confirmado',?\s*\]\)/);

  const ingresosUtils = readReport('ingresosCategorias/ingresosCategoriasUtils.js');
  assert.match(ingresosUtils, /const allowedStatuses = new Set\(\['Confirmado'\]\)/);

  const dashboardUtils = readReport('dashboard/dashboardUtils.js');
  assert.match(dashboardUtils, /export const isGoalStatus = \(s\) => s === STATUS\.CONFIRMADO/);

  const institucion = readReport('ReportsInstitucion.jsx');
  assert.match(institucion, /useState\('confirmed'\)/);
});
