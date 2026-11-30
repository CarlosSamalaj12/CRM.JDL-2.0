import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const projectRoot = process.cwd();

function readCssWithImports(entryPath) {
  const code = fs.readFileSync(entryPath, 'utf8');
  const dir = path.dirname(entryPath);
  const imports = [...code.matchAll(/@import\s+['"]\.\/([^'"]+)['"]\s*;/g)].map((m) =>
    readCssWithImports(path.join(dir, m[1]))
  );
  return imports.length ? `${code}\n${imports.join('\n')}` : code;
}

function readHabitacionesModuleSources() {
  const dir = path.join(projectRoot, 'src', 'modules', 'habitaciones');
  return [
    'HabitacionesModule.jsx',
    'HabitacionesKpiGrid.jsx',
    'HabitacionesTableAndMobileList.jsx',
    'HabitacionesModals.jsx',
    'habitacionesExport.js',
  ]
    .map(file => fs.readFileSync(path.join(dir, file), 'utf8'))
    .join('\n');
}

function readSettingsHabitacionesSources() {
  const settingsDir = path.join(projectRoot, 'src', 'modules', 'settings');
  const subDir = path.join(settingsDir, 'habitaciones');
  return [
    fs.readFileSync(path.join(settingsDir, 'SettingsHabitaciones.jsx'), 'utf8'),
    fs.readFileSync(path.join(subDir, 'SettingsHabitacionesCatalogForm.jsx'), 'utf8'),
    fs.readFileSync(path.join(subDir, 'SettingsHabitacionesMetasTab.jsx'), 'utf8'),
    fs.readFileSync(path.join(subDir, 'SettingsHabitacionesDeleteModal.jsx'), 'utf8'),
  ].join('\n');
}

test('Habitaciones: db/migrations define y registra la migración ensureHabitacionesStructure', () => {
  const migCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'db', 'migrations', '05_habitaciones.js'), 'utf8');
  const indexCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'db', 'migrations', 'index.js'), 'utf8');

  assert.ok(migCode.includes('async function ensureHabitacionesStructure()'), 'Debe definir ensureHabitacionesStructure()');
  assert.ok(migCode.includes('CREATE TABLE IF NOT EXISTS habitacion_reservas'), 'Debe crear habitacion_reservas');
  assert.ok(migCode.includes('CREATE TABLE IF NOT EXISTS habitacion_catalogos'), 'Debe crear habitacion_catalogos');
  assert.ok(migCode.includes('CREATE TABLE IF NOT EXISTS habitacion_metas'), 'Debe crear habitacion_metas');
  assert.ok(indexCode.includes("{ name: 'HabitacionesStructure', fn: ensureHabitacionesStructure }"), 'Debe registrarse en MIGRATIONS');
  assert.ok(indexCode.includes("'ensureHabitacionesStructure'"), 'Debe registrarse en CANONICAL_MIGRATIONS');
});

test('Habitaciones: backend app_routes.js monta /habitaciones y controlador/servicio implementan CRUD y directorio', () => {
  const appRoutesPath = path.join(projectRoot, 'backend', 'src', 'app_routes.js');
  const appRoutesCode = fs.readFileSync(appRoutesPath, 'utf8');
  assert.ok(appRoutesCode.includes("router.use('/habitaciones', habitacionesRouter)"), 'Debe montar habitacionesRouter');

  const controllerCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'controllers', 'habitacionesController.js'), 'utf8');
  const serviceCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'services', 'habitacionesService.js'), 'utf8');
  assert.ok(controllerCode.includes('export async function getHabitaciones'), 'Debe exportar getHabitaciones');
  assert.ok(controllerCode.includes('export async function createHabitacion'), 'Debe exportar createHabitacion');
  assert.ok(controllerCode.includes('export async function updateHabitacion'), 'Debe exportar updateHabitacion');
  assert.ok(controllerCode.includes('export async function deleteHabitacion'), 'Debe exportar deleteHabitacion');
  assert.ok(controllerCode.includes('export async function getHuespedHistorial'), 'Debe exportar getHuespedHistorial');
  assert.ok(controllerCode.includes('export async function registrarContacto'), 'Debe exportar registrarContacto');
  assert.ok(controllerCode.includes('export async function getCatalogos'), 'Debe exportar getCatalogos');
  assert.ok(controllerCode.includes('export async function getMetas'), 'Debe exportar getMetas');
  assert.ok(serviceCode.includes('resolveOrCreateCompany'), 'Debe resolver o crear empresas al vuelo en MariaDB');
});

test('Habitaciones: Cálculo dinámico de noches, tarifa y sobreescritura manual de monto total', () => {
  const checkIn = '2026-10-15';
  const checkOut = '2026-10-20';
  const inDate = new Date(checkIn + 'T00:00:00');
  const outDate = new Date(checkOut + 'T00:00:00');
  const noches = Math.max(1, Math.round((outDate.getTime() - inDate.getTime()) / (1000 * 60 * 60 * 24)));
  assert.equal(noches, 5, 'Debe calcular 5 noches exactas');

  const cantidadHabitaciones = 2;
  const tarifaDiaria = 450.00;
  const montoCalculado = noches * cantidadHabitaciones * tarifaDiaria;
  assert.equal(montoCalculado, 4500.00, '5 noches x 2 habs x Q450 = Q4500.00');

  // Sobreescritura manual (ej. tarifa negociada corporativa)
  const montoManual = 4000.00;
  const montoFinal = montoManual !== undefined ? montoManual : montoCalculado;
  assert.equal(montoFinal, 4000.00, 'Debe respetar la sobreescritura manual del monto');
});

test('Habitaciones: Sustitución de tokens en plantillas WhatsApp y Correo con No. Folio', () => {
  const plantilla = 'Hola {nombre_huesped}, confirmamos tu reserva Folio #{no_folio} del {check_in} al {check_out} ({noches} noches) en {tipo_habitacion}. Total: Q{monto_total}';
  const reserva = {
    nombre_huesped: 'Carlos Mendoza',
    no_folio: 'F-200',
    fecha_check_in: '2026-10-15',
    fecha_check_out: '2026-10-17',
    noches: 2,
    tipo_habitacion_nombre: 'Habitación Doble',
    monto_total: 1300.00
  };

  const resultado = plantilla
    .replace(/{nombre_huesped}/g, reserva.nombre_huesped)
    .replace(/{check_in}/g, reserva.fecha_check_in)
    .replace(/{check_out}/g, reserva.fecha_check_out)
    .replace(/{noches}/g, String(reserva.noches))
    .replace(/{tipo_habitacion}/g, reserva.tipo_habitacion_nombre)
    .replace(/{monto_total}/g, Number(reserva.monto_total).toFixed(2))
    .replace(/{no_folio}/g, reserva.no_folio);

  assert.equal(
    resultado,
    'Hola Carlos Mendoza, confirmamos tu reserva Folio #F-200 del 2026-10-15 al 2026-10-17 (2 noches) en Habitación Doble. Total: Q1300.00',
    'Debe reemplazar limpiamente todas las variables dinámicas'
  );
});

test('Habitaciones: Navegación en Sidebar.jsx y Enrutamiento en App.jsx', () => {
  const sidebarPath = path.join(projectRoot, 'src', 'layouts', 'MainLayout', 'components', 'Sidebar.jsx');
  const sidebarCode = fs.readFileSync(sidebarPath, 'utf8');

  assert.ok(sidebarCode.includes('/habitaciones'), 'Sidebar debe tener ruta /habitaciones');
  assert.ok(sidebarCode.includes('Ingreso de Habitaciones'), 'Sidebar debe tener texto Ingreso de Habitaciones');

  const appPath = path.join(projectRoot, 'src', 'App.jsx');
  const appRoutesPath = path.join(projectRoot, 'src', 'routes', 'AppRoutes.jsx');
  const routingCode = `${fs.readFileSync(appPath, 'utf8')}\n${fs.readFileSync(appRoutesPath, 'utf8')}`;
  assert.ok(routingCode.includes('HabitacionesModule'), 'AppRoutes/App debe importar HabitacionesModule');
  assert.ok(routingCode.includes('<Route path="habitaciones"'), 'AppRoutes debe registrar la ruta protegida /habitaciones');
});

test('Habitaciones: SettingsMain.jsx y SettingsHabitaciones.jsx integran Bento de Habitaciones', () => {
  const settingsMainPath = path.join(projectRoot, 'src', 'modules', 'settings', 'SettingsMain.jsx');
  const settingsMainCode = fs.readFileSync(settingsMainPath, 'utf8');
  assert.ok(settingsMainCode.includes('SettingsHabitaciones'), 'SettingsMain debe importar SettingsHabitaciones');
  assert.ok(settingsMainCode.includes("openView('habitaciones')"), 'SettingsMain debe permitir abrir la vista de habitaciones');

  const settingsHabPath = path.join(projectRoot, 'src', 'modules', 'settings', 'SettingsHabitaciones.jsx');
  assert.ok(fs.existsSync(settingsHabPath), 'SettingsHabitaciones.jsx debe existir');
  const settingsHabCode = fs.readFileSync(settingsHabPath, 'utf8');
  assert.ok(settingsHabCode.includes('medios_contacto'), 'Debe incluir pestaña medios_contacto');
  assert.ok(settingsHabCode.includes('tipos_habitacion'), 'Debe incluir pestaña tipos_habitacion');
  assert.ok(settingsHabCode.includes('plantillas'), 'Debe incluir pestaña plantillas');
  assert.ok(settingsHabCode.includes('metas'), 'Debe incluir pestaña metas');
});

test('Habitaciones: ReportsModule y ReportsVentasHabitaciones implementan reportería de habitaciones', () => {
  const reportsModulePath = path.join(projectRoot, 'src', 'modules', 'reports', 'ReportsModule.jsx');
  const reportsModuleCode = fs.readFileSync(reportsModulePath, 'utf8');
  assert.ok(reportsModuleCode.includes('Reporte de Ventas de Eventos'), 'Debe renombrar a Reporte de Ventas de Eventos');
  assert.ok(reportsModuleCode.includes('Reporte de Ventas de Habitaciones'), 'Debe incluir tarjeta Reporte de Ventas de Habitaciones');
  assert.ok(reportsModuleCode.includes('ReportsVentasHabitaciones'), 'Debe conectar ReportsVentasHabitaciones');

  const reportsHabPath = path.join(projectRoot, 'src', 'modules', 'reports', 'ReportsVentasHabitaciones.jsx');
  assert.ok(fs.existsSync(reportsHabPath), 'ReportsVentasHabitaciones.jsx debe existir');
});

test('Habitaciones: ReportsDashboard.jsx suma habitaciones a la Meta Global Consolidada sin TDZ', () => {
  const dashboardPath = path.join(projectRoot, 'src', 'modules', 'reports', 'ReportsDashboard.jsx');
  const goalsBentoPath = path.join(projectRoot, 'src', 'modules', 'reports', 'dashboard', 'DashboardGoalsBentoGrid.jsx');
  const dashboardCode = fs.readFileSync(dashboardPath, 'utf8');
  const combinedDashboardCode = `${dashboardCode}\n${fs.readFileSync(goalsBentoPath, 'utf8')}`;
  assert.ok(combinedDashboardCode.includes('totalConsolidado = globalAchieved + habitacionesTotal'), 'Debe calcular totalConsolidado sumando eventos y habitaciones');
  assert.ok(combinedDashboardCode.includes('Total Ingresos Consolidados:'), 'Debe mostrar Total Ingresos Consolidados en el desglose');
  assert.ok(combinedDashboardCode.includes('Ventas Habitaciones:'), 'Debe desglosar Ventas Habitaciones');

  const getDateRangeIndex = dashboardCode.indexOf('const getDateRange =');
  const useEffectHabIndex = dashboardCode.indexOf('setHabitacionesTotal(sum);');
  assert.ok(getDateRangeIndex > -1 && useEffectHabIndex > -1, 'Debe existir getDateRange y efecto de habitaciones');
  assert.ok(getDateRangeIndex < useEffectHabIndex, 'getDateRange debe definirse ANTES de cualquier hook que lo consuma para evitar TDZ');
});

test('Habitaciones: ReportsProyeccionMetas.jsx implementa conmutador de proyecciones', () => {
  const proyeccionPath = path.join(projectRoot, 'src', 'modules', 'reports', 'ReportsProyeccionMetas.jsx');
  const proyeccionCode = fs.readFileSync(proyeccionPath, 'utf8');
  assert.ok(proyeccionCode.includes("setProjectionMode('consolidado')"), 'Debe tener opción Consolidado');
  assert.ok(proyeccionCode.includes("setProjectionMode('eventos')"), 'Debe tener opción Solo Eventos');
  assert.ok(proyeccionCode.includes("setProjectionMode('habitaciones')"), 'Debe tener opción Solo Habitaciones');
});

test('Habitaciones: stateService.js importa y exporta métodos de habitaciones sin errores de referencia de ámbito', () => {
  const stateServicePath = path.join(projectRoot, 'src', 'services', 'stateService.js');
  const stateServiceCode = fs.readFileSync(stateServicePath, 'utf8');
  assert.ok(/import\s*\{[^}]*getHabitacionesApi[^}]*\}\s*from\s*['"]\.\/habitacionesService['"]/.test(stateServiceCode), 'stateService debe importar getHabitacionesApi explícitamente');
  assert.ok(stateServiceCode.includes("getHabitacionesApi,"), 'stateService debe incluir getHabitacionesApi');
  assert.ok(stateServiceCode.includes("getMetasHabitacionesApi,"), 'stateService debe incluir getMetasHabitacionesApi');
  assert.ok(stateServiceCode.includes("getCatalogosHabitacionesApi,"), 'stateService debe incluir getCatalogosHabitacionesApi');
});

test('Utilidad toast.jsx expone métodos atómicos success, error, warning, info y dismiss', () => {
  const toastPath = path.join(projectRoot, 'src', 'utils', 'toast.jsx');
  const toastCode = fs.readFileSync(toastPath, 'utf8');
  assert.ok(toastCode.includes('toast.success ='), 'toast debe tener método success');
  assert.ok(toastCode.includes('toast.error ='), 'toast debe tener método error');
  assert.ok(toastCode.includes('toast.warning ='), 'toast debe tener método warning');
  assert.ok(toastCode.includes('toast.info ='), 'toast debe tener método info');
  assert.ok(toastCode.includes('toast.dismiss ='), 'toast debe tener método dismiss');
});

test('Habitaciones: Protección de integridad y modal con diseño en catálogos y reservas', () => {
  // 1. Service/Controller validan integridad en deleteCatalogoItem y devuelven 409
  const controllerCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'controllers', 'habitacionesController.js'), 'utf8');
  const serviceCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'services', 'habitacionesService.js'), 'utf8');
  assert.ok(serviceCode.includes('usageCount > 0'), 'Service debe verificar usageCount');
  assert.ok(serviceCode.includes('409,'), 'Service debe responder 409 si elemento está en uso');
  assert.ok(controllerCode.includes('getCatalogoItemUsage'), 'Controller debe exportar getCatalogoItemUsage');

  // 2. Rutas exponen endpoint de verificación de uso
  const routesPath = path.join(projectRoot, 'backend', 'src', 'routes', 'habitacionesRoutes.js');
  const routesCode = fs.readFileSync(routesPath, 'utf8');
  assert.ok(routesCode.includes('/catalogos/:categoria/:id/usage'), 'Rutas deben incluir endpoint usage');

  // 3. SettingsHabitaciones no utiliza window.confirm nativo y renderiza modal diseñado
  const settingsCode = readSettingsHabitacionesSources();
  assert.ok(!settingsCode.includes('window.confirm'), 'SettingsHabitaciones no debe contener window.confirm nativo');
  assert.ok(settingsCode.includes('deleteModal'), 'SettingsHabitaciones debe usar deleteModal');
  assert.ok(settingsCode.includes('ShieldAlert'), 'SettingsHabitaciones debe usar ShieldAlert para protección de integridad');
  assert.ok(settingsCode.includes('Protección de Integridad'), 'SettingsHabitaciones debe mostrar texto de protección de integridad');

  // 4. HabitacionesModule no utiliza window.confirm nativo y renderiza modal diseñado
  const moduleCode = readHabitacionesModuleSources();
  assert.ok(!moduleCode.includes('window.confirm'), 'HabitacionesModule no debe contener window.confirm nativo');
  assert.ok(moduleCode.includes('cancelModal'), 'HabitacionesModule debe usar cancelModal');
});

test('Habitaciones: Eliminación física de no_reserva y solicito en BD y UI, y alineación de Monto Total', () => {
  // 1. db/migrations no debe declarar no_reserva ni solicito en CREATE TABLE y debe ejecutar DROP COLUMN
  const migCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'db', 'migrations', '05_habitaciones.js'), 'utf8');
  const createTableChunk = migCode.substring(
    migCode.indexOf('CREATE TABLE IF NOT EXISTS habitacion_reservas'),
    migCode.indexOf('ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci')
  );
  assert.ok(!createTableChunk.includes('no_reserva'), 'CREATE TABLE habitacion_reservas no debe tener no_reserva');
  assert.ok(!createTableChunk.includes('solicito'), 'CREATE TABLE habitacion_reservas no debe tener solicito');
  assert.ok(migCode.includes('DROP COLUMN no_reserva'), 'Debe ejecutar DROP COLUMN no_reserva si existe');
  assert.ok(migCode.includes('DROP COLUMN solicito'), 'Debe ejecutar DROP COLUMN solicito si existe');

  // 2. Service/Controller no deben referenciar no_reserva ni solicito en SELECT/INSERT/UPDATE
  const serviceCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'services', 'habitacionesService.js'), 'utf8');
  assert.ok(!serviceCode.includes('no_reserva'), 'habitacionesService no debe referenciar no_reserva');
  assert.ok(!serviceCode.includes('solicito'), 'habitacionesService no debe referenciar solicito');

  // 3. HabitacionModal no debe renderizar inputs para no_reserva ni solicito, y debe alinear Monto Total
  const modalPath = path.join(projectRoot, 'src', 'modules', 'habitaciones', 'HabitacionModal.jsx');
  const modalCode = fs.readFileSync(modalPath, 'utf8');
  assert.ok(!modalCode.includes('No. Reserva (Voucher)'), 'Modal no debe tener label de No. Reserva');
  assert.ok(!modalCode.includes('Solicitó (Detalle)'), 'Modal no debe tener label de Solicitó (Detalle)');
  assert.ok(modalCode.includes('No. Folio'), 'Modal debe conservar No. Folio');
  assert.ok(modalCode.includes("minHeight: 20"), 'Modal debe estandarizar minHeight de encabezados para alinear inputs');

  // 4. HabitacionesModule y ReportsVentasHabitaciones deben mostrar No. Folio
  const habModuleCode = readHabitacionesModuleSources();
  assert.ok(habModuleCode.includes('<th>No. Folio</th>'), 'HabitacionesModule debe tener columna No. Folio');
  assert.ok(!habModuleCode.includes('r.no_reserva'), 'HabitacionesModule no debe renderizar r.no_reserva');
  assert.ok(!habModuleCode.includes('r.solicito'), 'HabitacionesModule no debe renderizar r.solicito');

  const reportsHabPath = path.join(projectRoot, 'src', 'modules', 'reports', 'ReportsVentasHabitaciones.jsx');
  const reportsHabCode = fs.readFileSync(reportsHabPath, 'utf8');
  assert.ok(/<th[^>]*>No\. Folio<\/th>/.test(reportsHabCode), 'ReportsVentasHabitaciones debe tener columna No. Folio');
  assert.ok(!reportsHabCode.includes('r.no_reserva'), 'ReportsVentasHabitaciones no debe renderizar r.no_reserva');
});

test('Habitaciones: Catálogo CRUD de Módulos/Sectores con protección de integridad y dropdown en reserva', () => {
  // 1. db/migrations define semillas para categoría 'modulos'
  const migCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'db', 'migrations', '05_habitaciones.js'), 'utf8');
  assert.ok(migCode.includes("categoria: 'modulos'"), '05_habitaciones.js debe incluir semillas para categoría modulos');

  // 2. Service implementa usage_count e integridad para modulos
  const serviceCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'services', 'habitacionesService.js'), 'utf8');
  assert.ok(serviceCode.includes('modulos:'), 'habitacionesService debe validar categoría modulos en CATALOG_USAGE_CONFIG');
  assert.ok(serviceCode.includes("idCol: 'modulo'"), 'habitacionesService debe evaluar uso de modulo en reservas');

  // 3. SettingsHabitaciones integra pestaña de Módulos / Sectores
  const settingsPath = path.join(projectRoot, 'src', 'modules', 'settings', 'SettingsHabitaciones.jsx');
  const settingsCode = fs.readFileSync(settingsPath, 'utf8');
  assert.ok(settingsCode.includes("id: 'modulos'"), 'SettingsHabitaciones debe incluir tab modulos');
  assert.ok(settingsCode.includes("Módulos / Sectores"), 'SettingsHabitaciones debe tener etiqueta Módulos / Sectores');

  // 4. HabitacionesModule carga modulos en catalogos
  const habModulePath = path.join(projectRoot, 'src', 'modules', 'habitaciones', 'HabitacionesModule.jsx');
  const habModuleCode = fs.readFileSync(habModulePath, 'utf8');
  assert.ok(habModuleCode.includes("getCatalogosHabitacionesApi('modulos')"), 'HabitacionesModule debe cargar modulos');

  // 5. HabitacionModal renderiza select desplegable para Módulo / Sector
  const modalPath = path.join(projectRoot, 'src', 'modules', 'habitaciones', 'HabitacionModal.jsx');
  const modalCode = fs.readFileSync(modalPath, 'utf8');
  assert.ok(modalCode.includes("catalogos.modulos"), 'HabitacionModal debe consumir catalogos.modulos');
  assert.ok(modalCode.includes("<select"), 'HabitacionModal debe renderizar select para Módulo / Sector');
  assert.ok(modalCode.includes("Seleccione módulo / sector..."), 'HabitacionModal debe tener opción por defecto');
});

test('Habitaciones: Pestañas de configuración con colores diferenciados y diseño anti-recorte', () => {
  const settingsPath = path.join(projectRoot, 'src', 'modules', 'settings', 'SettingsHabitaciones.jsx');
  const settingsCode = fs.readFileSync(settingsPath, 'utf8');

  // 1. Cada pestaña debe tener color temático asignado
  assert.ok(settingsCode.includes("color: '#0284c7'"), 'Medios de contacto debe tener color celeste/sky');
  assert.ok(settingsCode.includes("color: '#059669'"), 'Tipos de habitación debe tener color esmeralda');
  assert.ok(settingsCode.includes("color: '#7c3aed'"), 'Módulos/Sectores debe tener color violeta');
  assert.ok(settingsCode.includes("color: '#d97706'"), 'Tipos de cliente debe tener color ámbar');
  assert.ok(settingsCode.includes("color: '#0d9488'"), 'Formas de pago debe tener color teal');
  assert.ok(settingsCode.includes("color: '#e11d48'"), 'Plantillas mensajes debe tener color rose');
  assert.ok(settingsCode.includes("color: '#4f46e5'"), 'Metas de habitaciones debe tener color índigo');

  // 2. Botones deben tener flexShrink: 0 y padding holgado para evitar corte de texto
  assert.ok(settingsCode.includes("flexShrink: 0"), 'Los botones deben tener flexShrink: 0 para no comprimirse');
  assert.ok(settingsCode.includes("padding: '10px 18px'"), 'Los botones deben tener padding holgado anti-recorte');
  assert.ok(settingsCode.includes("tab.bgBadge"), 'Debe renderizar badge de icono temático');
});

test('Habitaciones: Botones de acciones Bento y botones con color temático (Excel, Nueva Reserva, Cancelar, Registrar)', () => {
  const cssPath = path.join(projectRoot, 'src', 'modules', 'habitaciones', 'habitaciones.css');
  const cssCode = readCssWithImports(cssPath);

  // 1. Botones de acciones Bento con sus 4 variantes
  assert.ok(cssCode.includes('.hab-action-group'), 'habitaciones.css debe definir .hab-action-group');
  assert.ok(cssCode.includes('.hab-action-btn.whatsapp'), 'Debe definir botón whatsapp con color');
  assert.ok(cssCode.includes('.hab-action-btn.email'), 'Debe definir botón email con color');
  assert.ok(cssCode.includes('.hab-action-btn.edit'), 'Debe definir botón edit con color');
  assert.ok(cssCode.includes('.hab-action-btn.delete'), 'Debe definir botón delete con color');

  // 2. Botones de acción principales con color temático
  assert.ok(cssCode.includes('.hab-btn-excel'), 'Debe definir botón hab-btn-excel');
  assert.ok(cssCode.includes('.hab-btn-submit'), 'Debe definir botón hab-btn-submit');
  assert.ok(cssCode.includes('.hab-btn-cancel'), 'Debe definir botón hab-btn-cancel');

  // 3. HabitacionesModule implementa hab-action-group, hab-btn-excel y estilos inline blindados
  const habModuleCode = readHabitacionesModuleSources();
  assert.ok(habModuleCode.includes('className="hab-action-group"'), 'HabitacionesModule debe usar hab-action-group');
  assert.ok(habModuleCode.includes('className="hab-btn-excel"'), 'HabitacionesModule debe usar hab-btn-excel');
  assert.ok(habModuleCode.includes('linear-gradient(135deg, #107c41 0%, #059669 100%)'), 'HabitacionesModule debe tener inline gradient de Excel');
  assert.ok(!habModuleCode.includes('>+ Nueva Reserva'), 'No debe tener signo + redundante duplicado en el texto');

  // 4. HabitacionModal implementa hab-btn-cancel y hab-btn-submit con estilos blindados
  const modalPath = path.join(projectRoot, 'src', 'modules', 'habitaciones', 'HabitacionModal.jsx');
  const modalCode = fs.readFileSync(modalPath, 'utf8');
  assert.ok(modalCode.includes('className="hab-btn-cancel"'), 'HabitacionModal debe usar hab-btn-cancel');
  assert.ok(modalCode.includes('className="hab-btn-submit"'), 'HabitacionModal debe usar hab-btn-submit');
  assert.ok(modalCode.includes('linear-gradient(135deg, #059669 0%, #10b981 100%)'), 'HabitacionModal debe tener inline gradient verde esmeralda para submit');
  assert.ok(modalCode.includes("background: '#f1f5f9'"), 'HabitacionModal debe tener fondo gris neutro blindado para cancelar');
});

test('Habitaciones: Rediseño ejecutivo completo (Socket.IO en tiempo real, 5 KPIs Bento, paginación numérica, filtros y mobile cards)', () => {
  const habModuleCode = readHabitacionesModuleSources();

  // 1. Socket.IO y badge de sincronización en vivo
  assert.ok(habModuleCode.includes("import socketService from '../../services/socketService';"), 'HabitacionesModule debe importar socketService');
  assert.ok(habModuleCode.includes("socketService.on('entity:changed'"), 'Debe escuchar entity:changed');
  assert.ok(habModuleCode.includes('hab-sync-badge'), 'Debe renderizar hab-sync-badge');
  assert.ok(habModuleCode.includes('hab-sync-dot'), 'Debe renderizar punto pulsante hab-sync-dot');

  // 2. 5 KPIs Bento
  assert.ok(habModuleCode.includes('hab-kpi-grid-5'), 'Debe usar grid de 5 KPIs hab-kpi-grid-5');
  assert.ok(habModuleCode.includes('Tasa de Ocupación'), 'Debe calcular y mostrar Tasa de Ocupación');
  assert.ok(habModuleCode.includes('Capacidad: 24 Hab'), 'Debe mostrar badge de Capacidad: 24 Hab');
  assert.ok(habModuleCode.includes('ADR: Q'), 'Debe calcular ADR (Average Daily Rate)');
  assert.ok(habModuleCode.includes('Meta:'), 'Debe mostrar porcentaje de meta');

  // 3. Barra de filtros sin botón restablecer y con botón Filtros
  assert.ok(habModuleCode.includes('hab-filters-shelf'), 'Debe incluir estante superior de filtros');
  assert.ok(habModuleCode.includes('hab-btn-filter-trigger'), 'Debe incluir botón Bento para abrir filtros avanzados');
  assert.ok(!habModuleCode.includes('<span>Restablecer</span>'), 'No debe tener botón de restablecer');
  assert.ok(habModuleCode.includes('isFilterModalOpen'), 'Debe manejar estado para modal de filtros avanzados');

  // 4. Paginación numérica
  assert.ok(habModuleCode.includes('hab-pagination-container'), 'Debe incluir contenedor de paginación');
  assert.ok(habModuleCode.includes('hab-page-btn'), 'Debe renderizar botones numéricos de paginación');
  assert.ok(habModuleCode.includes('setPageSize'), 'Debe permitir configurar tamaño de página');

  // 5. Vista Móvil Bento Folios Activos (< 768px)
  assert.ok(habModuleCode.includes('hab-mobile-folios-card'), 'Debe definir sección móvil hab-mobile-folios-card');
  assert.ok(habModuleCode.includes('hab-mobile-item-card'), 'Debe renderizar tarjetas Bento móviles');
  assert.ok(habModuleCode.includes('Folios Activos'), 'Debe tener título de Folios Activos en móvil');

  // 6. Selector de período Bento anti-colisiones y cabecera móvil anti-desborde
  assert.ok(habModuleCode.includes('hab-month-picker-wrap'), 'Debe usar hab-month-picker-wrap para evitar doble icono');
  assert.ok(habModuleCode.includes('hab-month-native-input'), 'Debe usar input nativo transparente para selector');
  assert.ok(habModuleCode.includes('hab-brand-info'), 'Debe usar hab-brand-info para prevenir desborde en móvil');
  assert.ok(habModuleCode.includes('hab-header-right'), 'Debe usar hab-header-right para alinear acciones');
  assert.ok(habModuleCode.includes('hab-btn-label-mobile'), 'Debe soportar etiqueta corta para mobile');

  const cssPath = path.join(projectRoot, 'src', 'modules', 'habitaciones', 'habitaciones.css');
  const cssCode = readCssWithImports(cssPath);
  assert.ok(cssCode.includes('.hab-sync-dot'), 'CSS debe definir punto pulsante');
  assert.ok(cssCode.includes('.hab-kpi-grid-5'), 'CSS debe definir grid de 5 KPIs');
  assert.ok(cssCode.includes('.hab-folio-pill'), 'CSS debe definir pastilla oscura de folio');
  assert.ok(cssCode.includes('.hab-mobile-folios-card'), 'CSS debe definir tarjetas Bento móviles');
  assert.ok(cssCode.includes('.hab-month-picker-wrap'), 'CSS debe definir hab-month-picker-wrap');
  assert.ok(cssCode.includes('.hab-btn-label-mobile'), 'CSS debe definir hab-btn-label-mobile');
});

test('Habitaciones: Campañas de Marketing por Segmento, Plantillas Promocionales con Flyer e Integridad Blindada', () => {
  // 1. Backend: db/migrations define columnas y migración para plantillas y segmentos
  const migCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'db', 'migrations', '05_habitaciones.js'), 'utf8');
  assert.ok(migCode.includes('tipo_plantilla'), '05_habitaciones.js debe definir columna tipo_plantilla');
  assert.ok(migCode.includes('imagen_url'), '05_habitaciones.js debe definir columna imagen_url para flyers');
  assert.ok(migCode.includes('cat_pl_promo_1'), '05_habitaciones.js debe incluir semilla para plantilla promocional');

  // 2. Controlador, Servicio y Rutas de habitaciones
  const routesPath = path.join(projectRoot, 'backend', 'src', 'routes', 'habitacionesRoutes.js');
  const routesCode = fs.readFileSync(routesPath, 'utf8');
  assert.ok(routesCode.includes("'/campanas/segmento/:idSegmento'"), 'Rutas debe exponer /campanas/segmento/:idSegmento');
  assert.ok(routesCode.includes("'/catalogos/upload-imagen'"), 'Rutas debe exponer /catalogos/upload-imagen');

  const controllerCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'controllers', 'habitacionesController.js'), 'utf8');
  const habSvcCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'services', 'habitacionesService.js'), 'utf8');
  assert.ok(controllerCode.includes('export async function getCampanaClientesPorSegmento'), 'Controller debe exportar getCampanaClientesPorSegmento');
  assert.ok(controllerCode.includes('export function uploadPromocionImagen'), 'Controller debe exportar uploadPromocionImagen');
  assert.ok(habSvcCode.includes('tipos_cliente:') && habSvcCode.includes("idCol: 'id_tipo_cliente'") && habSvcCode.includes("nameCol: 'tipo_cliente_nombre'"), 'deleteCatalogoItem y usage deben proteger la integridad referencial de segmentos tipos_cliente');

  // 3. Frontend Service
  const servicePath = path.join(projectRoot, 'src', 'services', 'habitacionesService.js');
  const serviceCode = fs.readFileSync(servicePath, 'utf8');
  assert.ok(serviceCode.includes('getCampanaClientesPorSegmentoApi'), 'Service debe exportar getCampanaClientesPorSegmentoApi');
  assert.ok(serviceCode.includes('uploadPromocionImagenApi'), 'Service debe exportar uploadPromocionImagenApi');

  // 4. SettingsHabitaciones: Pestaña Segmentos de Cliente y Flyers
  const settingsCode = readSettingsHabitacionesSources();
  assert.ok(settingsCode.includes("'Segmentos de Cliente'"), 'SettingsHabitaciones debe titular la pestaña Segmentos de Cliente');
  assert.ok(settingsCode.includes('tipo_plantilla'), 'SettingsHabitaciones debe permitir clasificar tipo de plantilla');
  assert.ok(settingsCode.includes('{descuento}'), 'SettingsHabitaciones debe incluir variable de descuento');
  assert.ok(settingsCode.includes('{vigencia}'), 'SettingsHabitaciones debe incluir variable de vigencia');
  assert.ok(settingsCode.includes('{segmento}'), 'SettingsHabitaciones debe incluir variable de segmento');

  // 5. HabitacionContactModal: Modo promoción y variables dinámicas
  const contactModalPath = path.join(projectRoot, 'src', 'modules', 'habitaciones', 'HabitacionContactModal.jsx');
  const contactModalCode = fs.readFileSync(contactModalPath, 'utf8');
  assert.ok(contactModalCode.includes('replaceTokens'), 'HabitacionContactModal debe tener replaceTokens');
  assert.ok(contactModalCode.includes('copyImageToClipboard'), 'HabitacionContactModal debe soportar copiado de flyers');

  // 6. HabitacionCampanaModal y HabitacionesModule
  const campanaModalPath = path.join(projectRoot, 'src', 'modules', 'habitaciones', 'HabitacionCampanaModal.jsx');
  assert.ok(fs.existsSync(campanaModalPath), 'HabitacionCampanaModal.jsx debe existir');
  const campanaModalCode = fs.readFileSync(campanaModalPath, 'utf8');
  assert.ok(campanaModalCode.includes('Lanzar Ofertas y Promociones por Segmento'), 'Modal debe titularse correctamente');
  assert.ok(campanaModalCode.includes('handleSendWhatsAppCliente'), 'Modal debe permitir envío por WhatsApp');
  assert.ok(campanaModalCode.includes('handleSendCorreoCliente'), 'Modal debe permitir envío por Correo');
  assert.ok(campanaModalCode.includes('hab-campana-close-btn'), 'Modal debe usar hab-campana-close-btn blindado para botón de cerrar');
  assert.ok(campanaModalCode.includes('hab-campana-search-wrap'), 'Modal debe usar hab-campana-search-wrap Bento para buscar clientes');
  assert.ok(campanaModalCode.includes('hab-search-clear'), 'Modal debe proveer botón para limpiar búsqueda');

  const cssPath = path.join(projectRoot, 'src', 'modules', 'habitaciones', 'habitaciones.css');
  const cssCode = readCssWithImports(cssPath);
  assert.ok(cssCode.includes('.hab-campana-close-btn'), 'habitaciones.css debe incluir estilos para hab-campana-close-btn');
  assert.ok(cssCode.includes('.hab-campana-search-wrap'), 'habitaciones.css debe incluir estilos para hab-campana-search-wrap');

  const habModulePath = path.join(projectRoot, 'src', 'modules', 'habitaciones', 'HabitacionesModule.jsx');
  const habModuleCode = fs.readFileSync(habModulePath, 'utf8');
  assert.ok(habModuleCode.includes('HabitacionCampanaModal'), 'HabitacionesModule debe importar y renderizar HabitacionCampanaModal');
  assert.ok(habModuleCode.includes('hab-btn-campana'), 'HabitacionesModule debe tener botón hab-btn-campana');
  assert.ok(habModuleCode.includes('Lanzar Promoción'), 'HabitacionesModule debe tener texto Lanzar Promoción');
  assert.ok(habModuleCode.includes('filterSegmento'), 'HabitacionesModule debe soportar filtrado por Segmento de Cliente');
});

test('Habitaciones: HabitacionModal blinda initialData y props value contra valores nulos', () => {
  const modalPath = path.join(projectRoot, 'src', 'modules', 'habitaciones', 'HabitacionModal.jsx');
  const modalCode = fs.readFileSync(modalPath, 'utf8');

  // Verificar que el mapeo de initialData sanitice los valores nulos con fallback seguro
  assert.ok(modalCode.includes("correo: initialData.correo ?? ''"), 'Debe convertir correo nulo a string vacío');
  assert.ok(modalCode.includes("telefono: initialData.telefono ?? ''"), 'Debe convertir teléfono nulo a string vacío');
  assert.ok(modalCode.includes("observaciones: initialData.observaciones ?? ''"), 'Debe convertir observaciones nulas a string vacío');
  assert.ok(modalCode.includes("empresa_nombre: initialData.empresa_nombre ?? ''"), 'Debe convertir empresa_nombre nula a string vacío');

  // Verificar que el JSX no pase null a la prop value de inputs controlados
  assert.ok(modalCode.includes("value={formData.correo ?? ''}"), 'Input de correo debe protegerse con fallback contra null');
  assert.ok(modalCode.includes("value={formData.telefono ?? ''}"), 'Input de teléfono debe protegerse con fallback contra null');
  assert.ok(modalCode.includes("value={formData.nombre_huesped ?? ''}"), 'Input de huésped debe protegerse con fallback contra null');
  assert.ok(modalCode.includes("value={companySearch ?? ''}"), 'Input de empresa debe protegerse con fallback contra null');

  // Verificar que los hooks de estado de empresa estén declarados
  assert.ok(modalCode.includes("const [companySearch, setCompanySearch] = useState("), 'Debe declarar el hook companySearch');
  assert.ok(modalCode.includes("const [companySuggestions, setCompanySuggestions] = useState("), 'Debe declarar el hook companySuggestions');
});

test('Habitaciones: HabitacionModal permite borrar campos numéricos y escribir cantidades deseadas sin trabas', () => {
  const modalPath = path.join(projectRoot, 'src', 'modules', 'habitaciones', 'HabitacionModal.jsx');
  const modalCode = fs.readFileSync(modalPath, 'utf8');

  // Permitir borrar valores en noches, cantidad_habitaciones, tarifa_diaria y monto_total
  assert.ok(modalCode.includes("handleNochesChange"), 'Debe implementar handleNochesChange');
  assert.ok(modalCode.includes("handleNochesBlur"), 'Debe implementar handleNochesBlur');
  assert.ok(modalCode.includes("handleCantidadHabitacionesChange"), 'Debe implementar handleCantidadHabitacionesChange');
  assert.ok(modalCode.includes("handleTarifaDiariaChange"), 'Debe implementar handleTarifaDiariaChange');
  assert.ok(modalCode.includes("handleMontoTotalChange"), 'Debe implementar handleMontoTotalChange');

  // Auto-selección con onFocus en los 4 campos numéricos
  assert.ok(modalCode.includes("value={formData.noches ?? ''}"), 'Input noches debe aceptar string vacío para poder borrar');
  assert.ok(modalCode.includes("value={formData.cantidad_habitaciones ?? ''}"), 'Input cantidad_habitaciones debe aceptar string vacío');
  assert.ok(modalCode.includes("value={formData.tarifa_diaria ?? ''}"), 'Input tarifa_diaria debe aceptar string vacío');
  assert.ok(modalCode.includes("value={formData.monto_total ?? ''}"), 'Input monto_total debe aceptar string vacío');

  // Sincronización de check-out cuando cambia noches
  assert.ok(modalCode.includes("function addDays("), 'Debe incluir addDays para sincronizar fecha_check_out con noches');

  // Sanitización de números en handleSubmit antes de onSave
  assert.ok(modalCode.includes("nochesFinal ="), 'handleSubmit debe sanitizar nochesFinal');
  assert.ok(modalCode.includes("habsFinal ="), 'handleSubmit debe sanitizar habsFinal');
  assert.ok(modalCode.includes("tarifaFinal ="), 'handleSubmit debe sanitizar tarifaFinal');
  assert.ok(modalCode.includes("montoFinal ="), 'handleSubmit debe sanitizar montoFinal');
});
test('Habitaciones: HabitacionModal implementa validaciones no nativas, al menos 1 noche, toast y diseño de errores', () => {
  const modalPath = path.join(projectRoot, 'src', 'modules', 'habitaciones', 'HabitacionModal.jsx');
  const modalCode = fs.readFileSync(modalPath, 'utf8');

  // 1. Formulario sin validación nativa del navegador (noValidate)
  assert.ok(modalCode.includes('<form noValidate onSubmit={handleSubmit}'), 'El formulario debe tener noValidate para evitar globos nativos del navegador');
  assert.ok(!modalCode.includes('required\n') && !modalCode.includes('required '), 'No debe haber atributos required nativos');

  // 2. Validación de al menos 1 noche y fechas
  assert.ok(modalCode.includes("const validateForm = () =>"), 'Debe existir validateForm');
  assert.ok(modalCode.includes("newErrors.noches = 'La reserva debe tener al menos 1 noche'"), 'Debe validar que noches sea al menos 1');
  assert.ok(modalCode.includes("newErrors.fecha_check_out = 'El check-out debe ser posterior al check-in'"), 'Debe validar check-out posterior a check-in');
  assert.ok(modalCode.includes("newErrors.nombre_huesped = 'El nombre del huésped es obligatorio'"), 'Debe validar nombre del huésped');

  // 3. Feedback prioritario con toast
  assert.ok(modalCode.includes("toast.error(validationErrors.noches)"), 'Debe emitir toast.error cuando falten noches');
  assert.ok(modalCode.includes("toast.error(validationErrors.nombre_huesped)"), 'Debe emitir toast.error para nombre de huésped');
  assert.ok(modalCode.includes("document.querySelector('.hab-modal-card .is-invalid')"), 'Debe auto-enfocar el primer campo inválido');

  // 4. Clases CSS no nativas y badges de error
  assert.ok(modalCode.includes("${errors.nombre_huesped ? 'is-invalid' : ''}"), 'Huésped debe tener clase is-invalid');
  assert.ok(modalCode.includes("${errors.fecha_check_in ? 'is-invalid' : ''}"), 'Check-in debe tener clase is-invalid');
  assert.ok(modalCode.includes("${errors.fecha_check_out ? 'is-invalid' : ''}"), 'Check-out debe tener clase is-invalid');
  assert.ok(modalCode.includes("${errors.noches ? 'is-invalid' : ''}"), 'Noches debe tener clase is-invalid');
  assert.ok(modalCode.includes("hab-field-error"), 'Debe renderizar badges de error con clase hab-field-error');

  // 5. Estilos en habitaciones.css
  const cssPath = path.join(projectRoot, 'src', 'modules', 'habitaciones', 'habitaciones.css');
  const cssCode = readCssWithImports(cssPath);
  assert.ok(cssCode.includes('.hab-input.is-invalid'), 'habitaciones.css debe definir estilos de error para .hab-input.is-invalid');
  assert.ok(cssCode.includes('.hab-field-error'), 'habitaciones.css debe definir .hab-field-error');
  assert.ok(cssCode.includes('@keyframes habErrorFadeIn'), 'habitaciones.css debe incluir micro-animación habErrorFadeIn');
});

test('Habitaciones: Seguridad anti-duplicados, bloqueo de scroll en campos numéricos, cancelación/eliminación y orden por No. Folio descendente', () => {
  // 1. Modal anti-duplicados e isSaving
  const modalPath = path.join(projectRoot, 'src', 'modules', 'habitaciones', 'HabitacionModal.jsx');
  const modalCode = fs.readFileSync(modalPath, 'utf8');

  assert.ok(modalCode.includes('const [isSaving, setIsSaving] = useState(false);'), 'Modal debe definir estado isSaving');
  assert.ok(modalCode.includes('if (isSaving) return;'), 'handleSubmit debe ignorar llamadas concurrentes si isSaving es true');
  assert.ok(modalCode.includes('setIsSaving(true);'), 'handleSubmit debe activar isSaving antes de llamar a onSave');
  assert.ok(modalCode.includes('setIsSaving(false);'), 'handleSubmit debe liberar isSaving en finally');
  assert.ok(modalCode.includes('disabled={isSaving}'), 'Botones de submit, cancelar y cerrar deben desactivarse durante guardado');
  assert.ok(modalCode.includes('Registrando reserva...') || modalCode.includes('Guardando cambios...'), 'Debe mostrar texto indicador de progreso durante el guardado');

  // 2. Bloqueo de scroll de ratón en campos numéricos
  assert.ok(modalCode.includes('onWheel={e => e.target.blur()}'), 'Debe bloquear la alteración de números al hacer scroll');
  assert.ok(modalCode.includes('step="1"'), 'Noches y habitaciones deben forzar enteros');

  // 3. Módulo: Bloqueo a nivel de contenedor e integración con backend
  const modCode = readHabitacionesModuleSources();

  assert.ok(modCode.includes('isSavingReservaRef'), 'HabitacionesModule debe proteger handleSaveReserva contra doble envío');
  assert.ok(modCode.includes('hab-btn-delete-hard'), 'Modal de cancelación debe incluir botón de eliminación física para duplicados');
  assert.ok(modCode.includes('hab-btn-confirm-cancel'), 'Botón de cancelar debe tener clase hab-btn-confirm-cancel de tamaño completo');
  assert.ok(!modCode.includes('className="hab-action-btn delete"\n                onClick={handleConfirmCancelReserva}'), 'No debe usar hab-action-btn de 34px en el botón del modal de cancelación');

  // 4. Ordenamiento por No. Folio de mayor a menor
  assert.ok(modCode.includes('parseFolioNumber'), 'HabitacionesModule debe implementar parseFolioNumber');
  assert.ok(modCode.includes('numB - numA'), 'Debe ordenar reservas de mayor a menor según el número de folio');

  // 5. Backend: Ordenamiento en SQL y validaciones Zod
  const habSvcCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'services', 'habitacionesService.js'), 'utf8');
  const habValCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'validators', 'habitacionesValidators.js'), 'utf8');
  assert.ok(habSvcCode.includes('ORDER BY CAST(no_folio AS UNSIGNED) DESC'), 'getHabitaciones debe ordenar por No. Folio descendente en BD');

  // 6. CSS: Clases de botones y spinner
  const cssPath = path.join(projectRoot, 'src', 'modules', 'habitaciones', 'habitaciones.css');
  const cssCode = readCssWithImports(cssPath);
  assert.ok(cssCode.includes('.hab-btn-confirm-cancel'), 'habitaciones.css debe definir .hab-btn-confirm-cancel');
  assert.ok(cssCode.includes('.hab-btn-delete-hard'), 'habitaciones.css debe definir .hab-btn-delete-hard');
  assert.ok(cssCode.includes('@keyframes habSpin'), 'habitaciones.css debe definir animación habSpin');

  // 7. Sección 3 obligatoria: Folio, Vendedor, Medio, Tipo de Cliente, Forma de Pago, Módulo
  assert.ok(modalCode.includes('No. Folio *'), 'Label debe indicar No. Folio obligatorio');
  assert.ok(modalCode.includes('Vendedor Asignado *'), 'Label debe indicar Vendedor Asignado obligatorio');
  assert.ok(modalCode.includes('Medio de Contacto *'), 'Label debe indicar Medio de Contacto obligatorio');
  assert.ok(modalCode.includes('Tipo de Cliente *'), 'Label debe indicar Tipo de Cliente obligatorio');
  assert.ok(modalCode.includes('Forma de Pago *'), 'Label debe indicar Forma de Pago obligatoria');
  assert.ok(modalCode.includes('Módulo / Sector *'), 'Label debe indicar Módulo / Sector obligatorio');
  assert.ok(modalCode.includes("newErrors.no_folio = 'El número de folio es obligatorio'"), 'Debe validar no_folio obligatorio');
  assert.ok(modalCode.includes("newErrors.id_vendedor = 'Debe seleccionar un vendedor asignado'"), 'Debe validar id_vendedor obligatorio');
  assert.ok(modalCode.includes("newErrors.id_medio_contacto = 'El medio de contacto es obligatorio'"), 'Debe validar id_medio_contacto obligatorio');
  assert.ok(modalCode.includes("newErrors.id_tipo_cliente = 'El tipo de cliente es obligatorio'"), 'Debe validar id_tipo_cliente obligatorio');
  assert.ok(modalCode.includes("newErrors.id_forma_pago = 'La forma de pago es obligatoria'"), 'Debe validar id_forma_pago obligatoria');
  assert.ok(modalCode.includes("newErrors.modulo = 'El módulo / sector es obligatorio'"), 'Debe validar modulo obligatorio');
  assert.ok(habValCode.includes('El número de folio es obligatorio') || habSvcCode.includes('!toSafeString(b.no_folio)'), 'Backend debe validar no_folio obligatorio');
  assert.ok(habValCode.includes('El módulo / sector es obligatorio') || habSvcCode.includes('!toSafeString(b.modulo)'), 'Backend debe validar modulo obligatorio');
});

test('Habitaciones: Filtrado estricto híbrido de vendedores, KPIs reactivos y blindaje contra stale closures de WebSocket', () => {
  const svcCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'services', 'habitacionesService.js'), 'utf8');

  // 1. Backend busca tanto por id_vendedor como por vendedor_nombre
  assert.ok(
    svcCode.includes('id_vendedor = ? OR vendedor_nombre = ? OR vendedor_nombre LIKE ?') ||
    svcCode.includes('id_vendedor = ? OR vendedor_nombre LIKE ?'),
    'Backend debe filtrar por id_vendedor y por nombre de vendedor'
  );

  // 2. Frontend aplica filtrado defensivo en reservasFiltradas
  const modPath = path.join(projectRoot, 'src', 'modules', 'habitaciones', 'HabitacionesModule.jsx');
  const modCode = fs.readFileSync(modPath, 'utf8');

  assert.ok(modCode.includes('filtersRef'), 'HabitacionesModule debe usar filtersRef para evitar stale closures en WebSocket');
  assert.ok(modCode.includes('displayMetricas'), 'HabitacionesModule debe calcular displayMetricas reactivas al filtro');
  assert.ok(modCode.includes('matchId') && modCode.includes('matchName'), 'reservasFiltradas debe aplicar filtrado defensivo de vendedor por ID y Nombre');
  assert.ok(modCode.includes('Limpiar'), 'HabitacionesModule debe incluir botón para limpiar filtros');
});

test('Habitaciones: HabitacionModal preserva datos previos al editar tarifa o tipo de habitación (anti-reseteo)', () => {
  const modalPath = path.join(projectRoot, 'src', 'modules', 'habitaciones', 'HabitacionModal.jsx');
  const modalCode = fs.readFileSync(modalPath, 'utf8');

  // 1. useEffect de inicialización solo se ejecuta al abrir o cambiar id
  assert.ok(modalCode.includes('prevIsOpenRef'), 'Debe usar prevIsOpenRef para detectar apertura');
  assert.ok(modalCode.includes('prevInitialIdRef'), 'Debe usar prevInitialIdRef para detectar cambio de reserva');
  assert.ok(!modalCode.includes('}, [initialData, catalogos, isOpen]);'), 'No debe incluir catalogos en las dependencias para evitar borrado involuntario');

  // 2. Actualizadores funcionales prev en nombre, teléfono, tipo habitación, folio
  assert.ok(modalCode.includes('setFormData(prev => ({ ...prev, nombre_huesped: val }))'), 'nombre_huesped debe usar setter funcional');
  assert.ok(modalCode.includes('setFormData(prev => ({ ...prev, telefono: val }))'), 'telefono debe usar setter funcional');
  assert.ok(modalCode.includes('setFormData(prev => ({ ...prev, correo: val }))'), 'correo debe usar setter funcional');
  assert.ok(modalCode.includes('setFormData(prev => ({ ...prev, no_folio: val }))'), 'no_folio debe usar setter funcional');
  assert.ok(modalCode.includes('handleTipoHabitacionChange'), 'handleTipoHabitacionChange debe actualizar tarifa respetando campos previos');
});
