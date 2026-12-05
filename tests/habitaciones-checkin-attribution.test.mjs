import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildIngresosCategoriasReport } from '../src/modules/reports/ingresosCategorias/ingresosCategoriasUtils.js';

const ROOT = process.cwd();

function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('backend habitacionesService filtra estrictamente por fecha_check_in (nunca por traslape con fecha_check_out)', () => {
  const svc = read('backend/src/services/habitacionesService.js');

  assert.match(svc, /export function buildHabitacionesDateFilter\(/);
  assert.match(
    svc,
    /conditions\.push\('\(fecha_check_in >= \? AND fecha_check_in <= \?\)'\);/,
    'Rango desde/hasta debe filtrar estrictamente por fecha_check_in'
  );
  assert.match(
    svc,
    /conditions\.push\('DATE_FORMAT\(fecha_check_in, "%Y-%m"\) = \?'\);/,
    'Filtro por mes debe filtrar únicamente por el mes de fecha_check_in'
  );
  assert.doesNotMatch(
    svc,
    /DATE_FORMAT\(fecha_check_out,\s*"%Y-%m"\)\s*=\s*\?/,
    'No debe incluir OR DATE_FORMAT(fecha_check_out) que duplica el ingreso en el mes siguiente'
  );
  assert.doesNotMatch(
    svc,
    /\(fecha_check_in <= \? AND fecha_check_out >= \?\)/,
    'No debe usar traslape check_in<=hasta AND check_out>=desde para ingresos mensuales'
  );
});

test('HabitacionesModule, ReportsVentasHabitaciones y ReportsDashboard aplican atribución defensiva por fecha_check_in', () => {
  const habMod = read('src/modules/habitaciones/HabitacionesModule.jsx');
  const repHab = read('src/modules/reports/ReportsVentasHabitaciones.jsx');
  const repDash = read('src/modules/reports/ReportsDashboard.jsx');

  // HabitacionesModule: rango personalizado anula mes y filtra por check-in
  assert.match(habMod, /const hasCustomRange = Boolean\(desdeParam \|\| hastaParam\);/);
  assert.match(habMod, /const checkIn = String\(r\.fecha_check_in \|\| ''\)\.trim\(\)\.slice\(0, 10\);/);
  assert.match(habMod, /if \(!checkIn \|\| !checkIn\.startsWith\(filterMes\)\) return false;/);

  // ReportsVentasHabitaciones: filtra por fecha_check_in y excluye canceladas en desgloses
  assert.match(repHab, /const checkIn = String\(r\.fecha_check_in \|\| ''\)\.trim\(\)\.slice\(0, 10\);/);
  assert.match(repHab, /if \(fechaInicio && \(!checkIn \|\| checkIn < fechaInicio\)\) return false;/);
  assert.match(repHab, /if \(fechaFin && \(!checkIn \|\| checkIn > fechaFin\)\) return false;/);

  // ReportsDashboard: consolida habitaciones estrictamente por fecha_check_in
  assert.match(repDash, /const checkIn = String\(r\.fecha_check_in \|\| ''\)\.trim\(\)\.slice\(0, 10\);/);
  assert.match(repDash, /if \(!checkIn \|\| \(from && checkIn < from\) \|\| \(to && checkIn > to\)\) return acc;/);
});

test('Evento multi-día del 30 de nov al 2 de dic cuenta únicamente en noviembre (fecha de ingreso) en Ingresos por Categoría', () => {
  const quote = {
    code: 'COT-CROSS-01',
    companyName: 'Empresa Cruce Mes',
    currency: 'GTQ',
    total: 5000,
    subtotal: 5000,
    items: [
      { name: 'Hospedaje Suite JDL', category: 'Hospedaje', qty: 2, price: 2500, total: 5000 },
    ],
  };

  const events = [
    { id: 'ev_1', groupId: 'grp_cross', date: '2026-11-30', status: 'Confirmado', userId: 'u1', salon: 'San Pedro', quote },
    { id: 'ev_2', groupId: 'grp_cross', date: '2026-12-01', status: 'Confirmado', userId: 'u1', salon: 'San Pedro', quote },
    { id: 'ev_3', groupId: 'grp_cross', date: '2026-12-02', status: 'Confirmado', userId: 'u1', salon: 'San Pedro', quote },
  ];
  const users = [{ id: 'u1', fullName: 'Jorge Cortez' }];

  const novReport = buildIngresosCategoriasReport({
    events,
    users,
    fromDate: '2026-11-01',
    toDate: '2026-11-30',
  });
  const decReport = buildIngresosCategoriasReport({
    events,
    users,
    fromDate: '2026-12-01',
    toDate: '2026-12-31',
  });

  assert.equal(novReport.grandTotal, 5000, 'Debe contar Q 5,000.00 en noviembre (día 30)');
  assert.equal(
    novReport.categoryData.find((c) => c.key === 'hospedajeJdl')?.totalAmount,
    5000
  );
  assert.equal(decReport.grandTotal, 0, 'NO debe duplicar el evento en diciembre (días 1 y 2)');
  assert.equal(
    decReport.categoryData.find((c) => c.key === 'hospedajeJdl')?.totalAmount,
    0
  );
});
