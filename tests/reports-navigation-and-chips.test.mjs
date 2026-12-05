import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();

test('ReportInfo.jsx y reports.css blindan el botón (i) con diseño perfectamente circular y color ejecutivo', () => {
  const reportInfoPath = path.join(ROOT_DIR, 'src/modules/reports/components/ReportInfo.jsx');
  const reportInfoContent = fs.readFileSync(reportInfoPath, 'utf8');

  const cssContent = fs
    .readdirSync(path.join(ROOT_DIR, 'src/modules/reports/styles'), { recursive: true })
    .filter((f) => String(f).endsWith('.css'))
    .map((f) => fs.readFileSync(path.join(ROOT_DIR, 'src/modules/reports/styles', String(f)), 'utf8'))
    .join('\n');

  // Verifica que ReportInfo usa la clase dedicada y renderiza un SVG vectorial en lugar de texto desfigurado
  assert.ok(reportInfoContent.includes('className="report-info-btn"'), 'ReportInfo debe tener className="report-info-btn"');
  assert.ok(reportInfoContent.includes('<svg'), 'ReportInfo debe renderizar icono SVG vectorial para (i)');
  assert.ok(reportInfoContent.includes("import '../reports.css';"), 'ReportInfo debe importar reports.css');

  // Verifica que reports.css blinda la geometría circular estricta contra botones globales inflados
  assert.ok(cssContent.includes('.report-info-btn'), 'reports.css debe definir regla .report-info-btn');
  assert.ok(cssContent.includes('border-radius: 50% !important;'), 'report-info-btn debe tener border-radius: 50% !important');
  assert.ok(cssContent.includes('aspect-ratio: 1 / 1 !important;'), 'report-info-btn debe tener aspect-ratio: 1 / 1 !important');
  assert.ok(cssContent.includes('padding: 0 !important;'), 'report-info-btn debe tener padding: 0 !important');
  assert.ok(cssContent.includes('width: 32px !important;'), 'report-info-btn debe tener width: 32px !important');
  assert.ok(cssContent.includes('height: 32px !important;'), 'report-info-btn debe tener height: 32px !important');
  assert.ok(cssContent.includes('background: #eff6ff !important;'), 'report-info-btn debe tener fondo azul hielo');
  assert.ok(cssContent.includes('color: #2563eb !important;'), 'report-info-btn debe tener icono azul real');
});

test('Todos los reportes y reports.css implementan botón de retorno estandarizado "Volver a Reportes" de alta visibilidad con color ejecutivo', () => {
  const ventasPath = path.join(ROOT_DIR, 'src/modules/reports/ReportsVentas.jsx');
  const ventasContent = fs.readFileSync(ventasPath, 'utf8');

  const cssContent = fs
    .readdirSync(path.join(ROOT_DIR, 'src/modules/reports/styles'), { recursive: true })
    .filter((f) => String(f).endsWith('.css'))
    .map((f) => fs.readFileSync(path.join(ROOT_DIR, 'src/modules/reports/styles', String(f)), 'utf8'))
    .join('\n');

  // Verifica botón en ReportsVentas
  assert.ok(ventasContent.includes('className="reports-btn-back"'), 'ReportsVentas debe usar className="reports-btn-back"');
  assert.ok(ventasContent.includes('Volver a Reportes'), 'ReportsVentas debe tener texto estandarizado Volver a Reportes');
  assert.ok(ventasContent.includes('<svg'), 'ReportsVentas debe renderizar flecha vectorial en botón volver');

  // Verifica que los demás reportes también tienen estandarizado "Volver a Reportes"
  const reportFilesToCheck = [
    'src/modules/reports/ReportsVentasHabitaciones.jsx',
    'src/modules/reports/ReportsContabilidad.jsx',
    'src/modules/reports/ReportsDashboard.jsx',
    'src/modules/reports/ReportsInstitucion.jsx',
    'src/modules/reports/ReportsSatisfaccion.jsx',
    'src/modules/reports/ReportsOcupacionBarras.jsx',
    'src/modules/reports/ReportsOcupacion.jsx',
    'src/modules/reports/ReportsEficenciaEventos.jsx',
    'src/modules/reports/ReportsEficenciaConfirmacion.jsx',
    'src/modules/reports/ReportsIngresosCategorias.jsx',
    'src/modules/reports/ReportsSeguimientosPendientes.jsx',
    'src/modules/reports/ReportsComisiones.jsx',
    'src/modules/reports/ReportsProyeccionMetas.jsx',
    'src/modules/reports/ReportsEventosAsignados.jsx',
  ];

  for (const relPath of reportFilesToCheck) {
    const content = fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
    assert.ok(content.includes('Volver a Reportes'), `${relPath} debe contener el texto estandarizado "Volver a Reportes"`);
  }

  // Verifica diseño en reports.css para .reports-btn-back y .btn-exit
  assert.ok(cssContent.includes('button.reports-btn-back'), 'reports.css debe definir button.reports-btn-back');
  assert.ok(cssContent.includes('.reports-page-header button.btn-exit'), 'reports.css debe estilizar .btn-exit en headers de reportes');
  assert.ok(cssContent.includes('background: #2563eb !important;') || cssContent.includes('#2563eb'), 'Botón volver debe tener color azul ejecutivo');
  assert.ok(cssContent.includes('color: #ffffff !important;'), 'Texto y flecha del botón volver deben ser blancos');
  assert.ok(cssContent.includes('transform: translateX(-2px) !important;'), 'Debe incluir micro-animación en hover');
});

test('ReportsModule y reports.css implementan chips de categorías con colores pastel, iconos e insignia de conteo', () => {
  const modulePath = path.join(ROOT_DIR, 'src/modules/reports/ReportsModule.jsx');
  const moduleContent = fs.readFileSync(modulePath, 'utf8');

  const cssContent = fs
    .readdirSync(path.join(ROOT_DIR, 'src/modules/reports/styles'), { recursive: true })
    .filter((f) => String(f).endsWith('.css'))
    .map((f) => fs.readFileSync(path.join(ROOT_DIR, 'src/modules/reports/styles', String(f)), 'utf8'))
    .join('\n');

  // Chips definidos
  assert.ok(moduleContent.includes("id: 'all',       label: 'Todos'"), 'Debe definir chip Todos');
  assert.ok(moduleContent.includes("id: 'Ventas',    label: 'Ventas'"), 'Debe definir chip Ventas');
  assert.ok(moduleContent.includes("id: 'Finanzas',  label: 'Finanzas'"), 'Debe definir chip Finanzas');
  assert.ok(moduleContent.includes("id: 'Operación', label: 'Operación'"), 'Debe definir chip Operación');
  assert.ok(moduleContent.includes("id: 'KPIs',      label: 'KPIs'"), 'Debe definir chip KPIs');
  assert.ok(moduleContent.includes("id: 'Clientes',  label: 'Clientes'"), 'Debe definir chip Clientes');
  assert.ok(moduleContent.includes("id: 'Calidad',   label: 'Calidad'"), 'Debe definir chip Calidad');
  assert.ok(moduleContent.includes("id: 'Pipeline',  label: 'Pipeline'"), 'Debe definir chip Pipeline');

  // Elementos estructurales
  assert.ok(moduleContent.includes('categoryCounts'), 'ReportsModule debe calcular conteos por categoría');
  assert.ok(moduleContent.includes('reports-hub-chip-icon-box'), 'ReportsModule debe renderizar cajita de icono');
  assert.ok(moduleContent.includes('reports-hub-chip-label'), 'ReportsModule debe renderizar etiqueta de categoría');
  assert.ok(moduleContent.includes('reports-hub-chip-badge'), 'ReportsModule debe renderizar insignia numérica de conteo');

  // CSS de categorías
  assert.ok(cssContent.includes('.reports-hub-chip-icon-box'), 'reports.css debe definir .reports-hub-chip-icon-box');
  assert.ok(cssContent.includes('.reports-hub-chip-badge'), 'reports.css debe definir .reports-hub-chip-badge');
  assert.ok(cssContent.includes('.reports-hub-chip--ventas'), 'reports.css debe definir estilos de Ventas (#ecfdf5)');
  assert.ok(cssContent.includes('.reports-hub-chip--finanzas'), 'reports.css debe definir estilos de Finanzas (#fffbeb)');
  assert.ok(cssContent.includes('.reports-hub-chip--operacion'), 'reports.css debe definir estilos de Operación (#f0f9ff)');
  assert.ok(cssContent.includes('.reports-hub-chip--kpis'), 'reports.css debe definir estilos de KPIs (#eef2ff)');
  assert.ok(cssContent.includes('.reports-hub-chip--clientes'), 'reports.css debe definir estilos de Clientes (#f5f3ff)');
  assert.ok(cssContent.includes('.reports-hub-chip--calidad'), 'reports.css debe definir estilos de Calidad (#fff1f2)');
  assert.ok(cssContent.includes('.reports-hub-chip--pipeline'), 'reports.css debe definir estilos de Pipeline (#ecfeff)');
  assert.ok(cssContent.includes('.reports-hub-chip--active'), 'reports.css debe definir estilo activo dark slate (#0f172a)');
});

test('ReportsModule y reports.css implementan cabecera móvil sticky compacta sin solapamiento (Stitch MCP)', () => {
  const modulePath = path.join(ROOT_DIR, 'src/modules/reports/ReportsModule.jsx');
  const moduleContent = fs.readFileSync(modulePath, 'utf8');

  const cssContent = fs
    .readdirSync(path.join(ROOT_DIR, 'src/modules/reports/styles'), { recursive: true })
    .filter((f) => String(f).endsWith('.css'))
    .map((f) => fs.readFileSync(path.join(ROOT_DIR, 'src/modules/reports/styles', String(f)), 'utf8'))
    .join('\n');

  assert.ok(moduleContent.includes('reports-hub-mobile-menu-btn'), 'Debe incluir botón integrado de menú móvil');
  assert.ok(moduleContent.includes("new CustomEvent('open-mobile-drawer')"), 'El botón de menú debe abrir el drawer global');
  assert.ok(moduleContent.includes('reports-hub-mobile-search-btn'), 'Debe incluir botón de búsqueda colapsable');
  assert.ok(moduleContent.includes('reports-hub-mobile-open'), 'Debe controlar la clase reports-hub-mobile-open en body');
  assert.ok(cssContent.includes('position: sticky !important;'), 'La cabecera móvil debe usar position: sticky para no tapar tarjetas');
  assert.ok(cssContent.includes('grid-template-columns: repeat(3, minmax(0, 1fr)) !important;'), 'Los chips móviles deben distribuirse en cuadrícula uniforme de 3 columnas');
  assert.ok(cssContent.includes('body.reports-hub-mobile-open .mobile-hamburger-btn'), 'Debe ocultar el FAB flotante en el Hub móvil');
});

test('Anti-regresión: AppointmentModal.css no filtra .btn-exit global y todos los botones azules Volver conservan ancho automático', () => {
  const appointmentCss = fs.readFileSync(
    path.join(ROOT_DIR, 'src/modules/calendar/components/AppointmentModal.css'),
    'utf8'
  );
  assert.ok(
    !/^\s*\.btn-exit\b/m.test(appointmentCss),
    'AppointmentModal.css no debe definir .btn-exit sin prefijo de scope (#btnAppointmentClose.btn-exit)'
  );
  assert.ok(
    appointmentCss.includes('#btnAppointmentClose.btn-exit'),
    'AppointmentModal.css debe acotar su botón de cierre a #btnAppointmentClose.btn-exit'
  );

  const bentoCss = fs.readFileSync(
    path.join(ROOT_DIR, 'src/modules/reports/styles/bento-base.css'),
    'utf8'
  );
  assert.ok(bentoCss.includes('width: auto !important;'), 'bento-base.css debe blindar width: auto !important en botones volver');
  assert.ok(bentoCss.includes('min-width: max-content !important;'), 'bento-base.css debe blindar min-width: max-content !important en botones volver');

  const mobileCss = fs.readFileSync(
    path.join(ROOT_DIR, 'src/modules/reports/styles/mobile-unified-subreports.css'),
    'utf8'
  );
  assert.ok(
    mobileCss.includes('.reports-page-header button.reports-btn-back > span'),
    'mobile-unified-subreports.css debe ocultar explícitamente los <span> en el modo compacto 32x32 móvil'
  );

  const reportFiles = fs
    .readdirSync(path.join(ROOT_DIR, 'src/modules/reports'))
    .filter((f) => f.endsWith('.jsx'));
  for (const file of reportFiles) {
    const content = fs.readFileSync(path.join(ROOT_DIR, 'src/modules/reports', file), 'utf8');
    assert.ok(
      !content.includes('reports-btn-back btn-exit'),
      `${file} no debe mezclar reports-btn-back con btn-exit`
    );
  }

  for (const rel of [
    'src/modules/settings/SettingsMain.jsx',
    'src/modules/settings/SettingsPlantillas.jsx',
    'src/modules/settings/SettingsServicios.jsx',
  ]) {
    const content = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
    assert.ok(
      content.includes('className="reports-btn-back"'),
      `${rel} debe usar className="reports-btn-back" en su botón Volver de encabezado`
    );
  }
});
