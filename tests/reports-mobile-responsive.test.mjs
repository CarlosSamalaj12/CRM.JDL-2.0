import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();

test('MobileCollapsibleFilters.jsx y reports.css implementan el sistema móvil unificado (Stitch MCP)', () => {
  const compPath = path.join(ROOT_DIR, 'src/modules/reports/components/MobileCollapsibleFilters.jsx');
  assert.ok(fs.existsSync(compPath), 'Debe existir MobileCollapsibleFilters.jsx');

  const compCode = fs.readFileSync(compPath, 'utf8');
  assert.ok(compCode.includes('reports-mobile-filter-shell'), 'Debe usar clase reports-mobile-filter-shell');
  assert.ok(compCode.includes('reports-mobile-filter-trigger'), 'Debe renderizar botón colapsable de filtros');
  assert.ok(compCode.includes('max-width: 768px'), 'Debe detectar breakpoint móvil <= 768px');

  const stylesDir = path.join(ROOT_DIR, 'src/modules/reports/styles');
  const cssCode = fs
    .readdirSync(stylesDir, { recursive: true })
    .filter((f) => String(f).endsWith('.css'))
    .map((f) => fs.readFileSync(path.join(stylesDir, String(f)), 'utf8'))
    .join('\n');
  assert.ok(cssCode.includes('.reports-mobile-filter-shell'), 'reports.css debe definir .reports-mobile-filter-shell');
  assert.ok(cssCode.includes('.reports-mobile-cards'), 'reports.css debe definir .reports-mobile-cards');
  assert.ok(cssCode.includes('.reports-desktop-table-wrap'), 'reports.css debe definir .reports-desktop-table-wrap');
  assert.ok(cssCode.includes('.reports-swipe-hint'), 'reports.css debe definir .reports-swipe-hint');
  assert.ok(cssCode.includes('.reports-mobile-kpi-2x2'), 'reports.css debe definir .reports-mobile-kpi-2x2');
  assert.ok(cssCode.includes('.reports-section-search'), 'reports.css debe definir .reports-section-search al 100% en móvil');
  assert.ok(cssCode.includes('.reports-pax-buckets-grid'), 'reports.css debe definir .reports-pax-buckets-grid');
  assert.ok(cssCode.includes('grid-column: span 2 !important;'), 'Los KPIs/buckets impares deben abarcar 2 columnas en móvil');
  assert.ok(cssCode.includes('overflow-x: clip !important;'), 'Contenedor móvil debe usar overflow-x: clip para preservar sticky header');
  assert.ok(cssCode.includes('body.reports-module-active .mobile-hamburger-btn'), 'reports.css debe ocultar FAB flotante en todo /reports móvil');
  assert.ok(cssCode.includes('flex-wrap: nowrap !important;'), 'La cabecera sticky móvil debe mantenerse en 1 sola fila');
});

test('Los 15 sub-reportes adoptan controles responsivos móviles y tarjetas/deslizamiento sin desbordes', () => {
  const reportsWithCollapsible = [
    'ReportsVentasHabitaciones.jsx',
    'ReportsVentas.jsx',
    'ReportsComisiones.jsx',
    'ReportsDashboard.jsx',
    'ReportsEventosAsignados.jsx',
    'ReportsProyeccionMetas.jsx',
    'ReportsInstitucion.jsx',
    'ReportsSatisfaccion.jsx',
    'ReportsSeguimientosPendientes.jsx',
    'ReportsOcupacion.jsx',
    'ReportsOcupacionBarras.jsx',
    'ReportsEficenciaEventos.jsx',
    'ReportsEficenciaConfirmacion.jsx',
    'ReportsIngresosCategorias.jsx',
  ];

  for (const fileName of reportsWithCollapsible) {
    let content = fs.readFileSync(path.join(ROOT_DIR, 'src/modules/reports', fileName), 'utf8');
    if (fileName === 'ReportsVentas.jsx') {
      const ventasDir = path.join(ROOT_DIR, 'src/modules/reports/ventas');
      content += '\n' + fs.readdirSync(ventasDir).map(f => fs.readFileSync(path.join(ventasDir, f), 'utf8')).join('\n');
    }
    assert.ok(content.includes('MobileCollapsibleFilters'), `${fileName} debe integrar MobileCollapsibleFilters`);
  }

  const contabDir = path.join(ROOT_DIR, 'src/modules/reports/contabilidad');
  const contabilidad = fs.readFileSync(path.join(ROOT_DIR, 'src/modules/reports/ReportsContabilidad.jsx'), 'utf8') + '\n' +
    fs.readdirSync(contabDir).map(f => fs.readFileSync(path.join(contabDir, f), 'utf8')).join('\n');
  assert.ok(contabilidad.includes('reports-page-header'), 'ReportsContabilidad debe usar reports-page-header');
  assert.ok(contabilidad.includes('acct-mobile-carousel-header'), 'ReportsContabilidad debe mantener vista móvil dedicada');

  const evAsigDir = path.join(ROOT_DIR, 'src/modules/reports/eventosAsignados');
  const eventosAsignados = fs.readFileSync(path.join(ROOT_DIR, 'src/modules/reports/ReportsEventosAsignados.jsx'), 'utf8') + '\n' +
    fs.readdirSync(evAsigDir).map(f => fs.readFileSync(path.join(evAsigDir, f), 'utf8')).join('\n');
  assert.ok(eventosAsignados.includes('reports-section-search'), 'ReportsEventosAsignados debe usar reports-section-search');
  assert.ok(eventosAsignados.includes('reports-pax-buckets-grid'), 'ReportsEventosAsignados debe usar reports-pax-buckets-grid');

  const ocupacionBarras = fs.readFileSync(path.join(ROOT_DIR, 'src/modules/reports/ReportsOcupacionBarras.jsx'), 'utf8');
  assert.ok(ocupacionBarras.includes('reports-brand-badge'), 'ReportsOcupacionBarras debe usar reports-brand-badge en cabecera');
  assert.ok(ocupacionBarras.includes('className="reports-title"'), 'ReportsOcupacionBarras debe usar reports-title en cabecera');

  const satisfaccion = fs.readFileSync(path.join(ROOT_DIR, 'src/modules/reports/ReportsSatisfaccion.jsx'), 'utf8');
  assert.ok(satisfaccion.includes('/api/reportes/satisfaccion-data'), 'ReportsSatisfaccion debe usar endpoint ligero /api/reportes/satisfaccion-data');
  assert.ok(!satisfaccion.includes('loadState({ cacheBust: true })'), 'ReportsSatisfaccion no debe forzar recarga de 17MB vía loadState({ cacheBust: true })');
  assert.ok(satisfaccion.includes('eventsById'), 'ReportsSatisfaccion debe indexar eventos en Map O(1)');

  const reportsRoutes = fs.readFileSync(path.join(ROOT_DIR, 'backend/src/routes/reportsRoutes.js'), 'utf8');
  assert.ok(reportsRoutes.includes('/satisfaccion-data'), 'reportsRoutes.js debe exponer /satisfaccion-data');
  assert.ok(reportsRoutes.includes('/informe-config'), 'reportsRoutes.js debe exponer /informe-config');

  const reassignModal = fs.readFileSync(path.join(ROOT_DIR, 'src/modules/informes/components/ReassignSalonModal.jsx'), 'utf8');
  assert.ok(reassignModal.includes('fetchEventReservation'), 'ReassignSalonModal debe usar fetchEventReservation en lugar de descargar todo /api/state');

  const constructorInforme = fs.readFileSync(path.join(ROOT_DIR, 'src/modules/informes/pages/ConstructorInforme.jsx'), 'utf8');
  assert.ok(!constructorInforme.includes('window.location.reload()'), 'ConstructorInforme no debe hacer window.location.reload() al reasignar salón');
  assert.ok(constructorInforme.includes('fetchEventReservation'), 'ConstructorInforme debe usar fetchEventReservation');
  assert.ok(constructorInforme.includes('fetchInformeConfig'), 'ConstructorInforme debe usar fetchInformeConfig');

  const informeView = fs.readFileSync(path.join(ROOT_DIR, 'src/modules/informes/pages/InformeView.jsx'), 'utf8');
  assert.ok(informeView.includes('fetchInformeConfig'), 'InformeView debe usar fetchInformeConfig');

  const reportsWithMobileCards = [
    'ReportsVentasHabitaciones.jsx',
    'ReportsVentas.jsx',
    'ReportsComisiones.jsx',
    'ReportsEventosAsignados.jsx',
    'ReportsProyeccionMetas.jsx',
    'ReportsInstitucion.jsx',
  ];

  const subDirsByReport = {
    'ReportsVentas.jsx': 'ventas',
    'ReportsInstitucion.jsx': 'institucion',
    'ReportsProyeccionMetas.jsx': 'proyeccionMetas',
    'ReportsEventosAsignados.jsx': 'eventosAsignados',
  };

  for (const fileName of reportsWithMobileCards) {
    let content = fs.readFileSync(path.join(ROOT_DIR, 'src/modules/reports', fileName), 'utf8');
    const subDirName = subDirsByReport[fileName];
    if (subDirName) {
      const subDir = path.join(ROOT_DIR, 'src/modules/reports', subDirName);
      content += '\n' + fs.readdirSync(subDir).map(f => fs.readFileSync(path.join(subDir, f), 'utf8')).join('\n');
    }
    assert.ok(content.includes('reports-mobile-cards'), `${fileName} debe renderizar vista de tarjetas apiladas en móvil`);
    assert.ok(content.includes('reports-desktop-table-wrap'), `${fileName} debe ocultar tabla ancha en móvil`);
  }
});
