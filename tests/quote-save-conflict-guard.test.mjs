import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const projectRoot = process.cwd();

const readEventsBackendBundle = () => {
  const evDir = path.join(projectRoot, 'backend', 'src', 'services', 'events');
  return fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'services', 'eventsService.js'), 'utf8') + '\n' +
    fs.readdirSync(evDir).map(f => fs.readFileSync(path.join(evDir, f), 'utf8')).join('\n');
};

test('eventsService.js implementa toIsoDate, DATE_FORMAT y filtrado por última versión activa de informes', () => {
  const filePath = path.join(projectRoot, 'backend', 'src', 'services', 'eventsService.js');
  assert.ok(fs.existsSync(filePath), 'eventsService.js debe existir');
  const content = readEventsBackendBundle();

  // toIsoDate helper
  assert.ok(content.includes('export const toIsoDate = (val) =>'), 'Debe definir toIsoDate');

  // Query solo a la última versión activa de cada informe/ocupación
  assert.ok(content.includes('ORDER BY i2.version DESC, i2.id DESC'), 'Debe filtrar por la versión más reciente en informesActivos');
  assert.ok(content.includes('LIMIT 1'), 'Debe limitar la subconsulta de versión a 1');

  // Consulta de días con DATE_FORMAT
  assert.ok(content.includes("DATE_FORMAT(idd.fecha_evento, '%Y-%m-%d') AS fecha_evento"), 'Debe formatear fecha_evento con DATE_FORMAT');

  // Comparación de fechas usando toIsoDate
  assert.ok(content.includes('const diaFecha = toIsoDate(d.fecha_evento);'), 'Debe normalizar diaFecha con toIsoDate');
  assert.ok(content.includes('toIsoDate(s.dateStart'), 'Debe normalizar sStart con toIsoDate');
});

test('informeService.js implementa toIsoDate, DATE_FORMAT y filtrado por versión en checkEventInformes', () => {
  const filePath = path.join(projectRoot, 'backend', 'src', 'services', 'informeService.js');
  assert.ok(fs.existsSync(filePath), 'informeService.js debe existir');
  const content = fs.readFileSync(filePath, 'utf8');

  // toIsoDate helper
  assert.ok(content.includes('export function toIsoDate(value)'), 'Debe definir toIsoDate');

  // checkEventInformes solo toma la última versión activa
  assert.ok(content.includes('ORDER BY i2.version DESC, i2.id DESC'), 'checkEventInformes debe filtrar por última versión');

  // Consulta con DATE_FORMAT y toIsoDate
  assert.ok(content.includes("DATE_FORMAT(idd.fecha_evento, '%Y-%m-%d') AS fecha_evento"), 'checkEventInformes debe usar DATE_FORMAT');
  assert.ok(content.includes('fecha: toIsoDate(d.fecha_evento)'), 'checkEventInformes debe formatear fecha con toIsoDate');
});

test('ReservationForm.jsx guarda cotizaciones atómicamente sin gatillar handleAddEvent innecesario para eventos existentes', () => {
  const filePath = path.join(projectRoot, 'src', 'modules', 'calendar', 'components', 'ReservationForm.jsx');
  assert.ok(fs.existsSync(filePath), 'ReservationForm.jsx debe existir');
  const content = fs.readFileSync(filePath, 'utf8');

  assert.ok(content.includes('await eventService.saveQuote(targetId, quoteData, newStatus)'), 'Debe llamar a eventService.saveQuote');
  assert.ok(content.includes('refreshData(true)'), 'Debe refrescar datos en segundo plano');
  
  // Verificar que dentro de if (typeof eventService?.saveQuote... ) NO se llame a handleAddEvent
  const saveQuoteBlockMatch = content.match(/if \(typeof eventService\?\.saveQuote === 'function' && \(id \|\| currentEvent\.id\)\) \{([\s\S]*?)\} else \{/);
  assert.ok(saveQuoteBlockMatch, 'Debe existir el bloque if para saveQuote');
  assert.ok(!saveQuoteBlockMatch[1].includes('handleAddEvent'), 'El bloque atómico de saveQuote no debe invocar handleAddEvent redundante');
});

test('eventsService.js protege actualizaciones parciales con hasExplicitMultiSlots y slotsForCoverageCheck', () => {
  const content = readEventsBackendBundle();

  assert.ok(content.includes('const hasExplicitMultiSlots ='), 'Debe detectar si es una actualización multi-slot explícita');
  assert.ok(content.includes('let slotsForCoverageCheck = expanded;'), 'Debe inicializar slotsForCoverageCheck');
  assert.ok(content.includes('if (!hasExplicitMultiSlots) {'), 'Debe consultar slots existentes de BD si no es multi-slot');
  assert.ok(content.includes('if (hasExplicitMultiSlots && expanded.length > 0) {'), 'Solo debe borrar slots huérfanos si es multi-slot explícito');
});

test('db/migrations asegura nulabilidad de id_empresa e id_encargado en cotizaciones_evento', () => {
  const migPath = path.join(projectRoot, 'backend', 'src', 'db', 'migrations', '04_informesAndLeads.js');
  const content = fs.readFileSync(migPath, 'utf8');

  assert.ok(content.includes('ALTER TABLE cotizaciones_evento MODIFY COLUMN id_empresa VARCHAR(200) NULL DEFAULT NULL'), 'Debe incluir migración para id_empresa NULL');
  assert.ok(content.includes('MODIFY COLUMN id_encargado VARCHAR(200) NULL DEFAULT NULL'), 'Debe incluir migración para id_encargado NULL');
});

test('db/migrations registra ensureQuotePropinasStructure en MIGRATIONS y CANONICAL_MIGRATIONS', () => {
  const quoteMigCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'db', 'migrations', '03_eventsAndQuotes.js'), 'utf8');
  const indexCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'db', 'migrations', 'index.js'), 'utf8');

  assert.ok(quoteMigCode.includes('export async function ensureQuotePropinasStructure()'), 'Debe existir ensureQuotePropinasStructure');
  assert.ok(indexCode.includes("{ name: 'QuotePropinasStructure', fn: ensureQuotePropinasStructure }"), 'Debe registrarse en MIGRATIONS');
  assert.ok(indexCode.includes("'ensureQuotePropinasStructure'"), 'Debe registrarse en CANONICAL_MIGRATIONS');
});

test('eventsService.js, eventsQuoteService.js y eventService.js protegen guardado de cotizaciones con isQuoteOnly y auto-migración de propinas', () => {
  const evSvcCodeBackend = readEventsBackendBundle();
  const evQuoteSvcCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'services', 'eventsQuoteService.js'), 'utf8');

  assert.ok(evSvcCodeBackend.includes('const isQuoteOnly = !!(body?.isQuoteOnly || eventData?.isQuoteOnly || body?.quoteOnly);'), 'updateEvent debe detectar isQuoteOnly');
  assert.ok(evSvcCodeBackend.includes('(!isQuoteOnly && informesActivos.length > 0)'), 'updateEvent debe omitir conflicto de informes cuando isQuoteOnly es true');
  assert.ok(evQuoteSvcCode.includes('Columnas de propina faltantes en cotizaciones_evento'), 'saveEventQuote debe tener auto-recuperación ante columnas faltantes');

  const evSvcPath = path.join(projectRoot, 'src', 'services', 'eventService.js');
  const evSvcCode = fs.readFileSync(evSvcPath, 'utf8');
  assert.ok(evSvcCode.includes('isQuoteOnly: true'), 'eventService.saveQuote debe enviar isQuoteOnly: true en el fallback');
  assert.ok(evSvcCode.includes('isTransientErr'), 'eventService.saveQuote debe reintentar ante 503/red sin caer al flujo de fechas');
  assert.ok(evSvcCode.includes('Number(err?.status) === 404 || Number(err?.status) === 405'), 'Solo debe caer a update() cuando /quote devuelva 404/405');
});

test('eventsService.js, eventsQuoteService.js y QuoteModal.jsx blindan guardado ante 503/409 y permiten descargar/restaurar respaldo JSON', () => {
  const evSvcCodeBackend = readEventsBackendBundle();
  const evQuoteSvcCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'services', 'eventsQuoteService.js'), 'utf8');
  assert.ok(evSvcCodeBackend.includes('hasScheduleOrSalonFields'), 'updateEvent debe detectar si el payload incluye cambios de fechas o salones');
  assert.ok(evSvcCodeBackend.includes('await saveEventQuote(rawId,'), 'updateEvent debe delegar payloads solo-cotización sin fechas ni salones a saveEventQuote');
  assert.ok(evQuoteSvcCode.includes('const hasIncomingItems = items.length > 0;'), 'saveEventQuote debe evaluar hasIncomingItems en Node para evitar pasar quoteJson 5 veces a MariaDB');

  const quoteModalDir = path.join(projectRoot, 'src', 'modules', 'calendar', 'components', 'quoteModal');
  const quoteModalCode = [
    fs.readFileSync(path.join(projectRoot, 'src', 'modules', 'calendar', 'components', 'QuoteModal.jsx'), 'utf8'),
    fs.readFileSync(path.join(quoteModalDir, 'hooks', 'useQuoteCatalogAndBackup.js'), 'utf8'),
    fs.readFileSync(path.join(quoteModalDir, 'hooks', 'useQuoteSaveAndPrint.js'), 'utf8'),
    fs.readFileSync(path.join(quoteModalDir, 'QuoteSubModals.jsx'), 'utf8'),
  ].join('\n');
  assert.ok(quoteModalCode.includes('downloadQuoteJsonBackup'), 'QuoteModal debe incluir descarga de respaldo .json');
  assert.ok(quoteModalCode.includes('handleApplyJsonBackup'), 'QuoteModal debe incluir restauración desde respaldo JSON');
  assert.ok(quoteModalCode.includes('qav-btn-download-json'), 'Alerta de error debe permitir descargar .json sin cerrar el modal');
  assert.ok(!quoteModalCode.includes('saveCrmState'), 'QuoteModal no debe importar ni usar saveCrmState monolítico');

  for (const rel of ['src/services/eventService.js', 'src/services/historyService.js', 'src/services/reminderService.js']) {
    const code = fs.readFileSync(path.join(projectRoot, rel), 'utf8');
    assert.ok(!code.includes('saveState('), `${rel} no debe invocar saveState monolítico`);
  }
});

test('Bloque 1: Reservas y Calendario operan con endpoints atómicos sin loadState al guardar ni quote duplicado en slots', () => {
  const routesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'routes', 'events.js'), 'utf8');
  assert.ok(routesCode.includes("'/check-conflicts'") && routesCode.includes('checkEventConflicts'), 'Debe exponer POST /api/events/check-conflicts');
  assert.ok(routesCode.includes("'/:id/reservation'") && routesCode.includes('getEventReservation'), 'Debe exponer GET /api/events/:id/reservation');
  assert.ok(routesCode.includes("'/:id/reminders/:reminderId'") && routesCode.includes('updateEventReminder'), 'Debe exponer PUT /api/events/:id/reminders/:reminderId');

  const ctrlCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'controllers', 'eventsController.js'), 'utf8');
  const backendSvcCode = readEventsBackendBundle();
  const valCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'validators', 'eventsValidators.js'), 'utf8');
  assert.ok(ctrlCode.includes('export async function checkEventConflicts'), 'eventsController debe exportar checkEventConflicts');
  assert.ok(ctrlCode.includes('export async function getEventReservation'), 'eventsController debe exportar getEventReservation');
  assert.ok(backendSvcCode.includes("code: 'SALON_CONFLICT'"), 'createEvent/updateEvent deben validar colisiones atómicamente en MariaDB');
  assert.ok(valCode.includes('ALLOWED_CRM_STATUSES'), 'updateEventStatus debe aceptar estatus numérico (Informes) y status texto (CRM)');

  const svcCode = fs.readFileSync(path.join(projectRoot, 'src', 'services', 'eventService.js'), 'utf8');
  assert.ok(svcCode.includes('stripHeavyFields'), 'eventService debe desacoplar quote de los slots de reservación');
  assert.ok(svcCode.includes('/api/events/check-conflicts'), 'eventService debe exponer checkConflicts atómico');
  assert.ok(svcCode.includes('/reservation'), 'eventService debe exponer getReservation atómico');
  assert.ok(svcCode.includes('patchCachedEventGroup'), 'eventService debe parchear caché incrementalmente sin invalidar todo /api/state');

  const resFormCode = fs.readFileSync(path.join(projectRoot, 'src', 'modules', 'calendar', 'components', 'ReservationForm.jsx'), 'utf8');
  assert.ok(!resFormCode.includes('loadCrmState('), 'ReservationForm no debe descargar /api/state monolítico al abrir');
  assert.ok(resFormCode.includes("getSettingApi('salonCapacities'"), 'ReservationForm debe leer salonCapacities por endpoint atómico');
  assert.ok(resFormCode.includes("code === 'SALON_CONFLICT'"), 'ReservationForm debe diferenciar 409 de conflicto de salón vs desfase de informes');
});

test('Bloque 2: Configuración (Empresas, Checklist, Salones, Usuarios) opera por endpoints atómicos sin saveCrmState monolítico', () => {
  const userSvcCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'services', 'userService.js'), 'utf8');
  assert.ok(userSvcCode.includes('u.canAuthorizeDiscount !== undefined'), 'PUT /api/users/:id debe preservar permisos existentes cuando no se envían');

  const settingsValCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'validators', 'settingsValidators.js'), 'utf8');
  assert.ok(settingsValCode.includes("'checklistTemplates'"), 'ALLOWED_SETTINGS_KEYS debe permitir checklistTemplates');

  const salonesRoutesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'routes', 'salonesRoutes.js'), 'utf8');
  const salonesSvcCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'services', 'salonesService.js'), 'utf8');
  assert.ok(salonesRoutesCode.includes("router.post('/', authenticate, authorizeRoles('admin')"), 'salonesRoutes debe exponer POST /api/salones con JWT y rol admin');
  assert.ok(salonesRoutesCode.includes("router.delete("), 'salonesRoutes debe exponer DELETE /api/salones/:name');
  assert.ok(salonesSvcCode.includes('if (usageCount > 0)'), 'deleteSalon debe verificar uso en eventos y devolver 409 Conflict');

  const stateSvcCode = fs.readFileSync(path.join(projectRoot, 'src', 'services', 'stateService.js'), 'utf8');
  assert.ok(stateSvcCode.includes('export async function saveSalonApi'), 'stateService debe exportar saveSalonApi');
  assert.ok(stateSvcCode.includes('export async function deleteSalonApi'), 'stateService debe exportar deleteSalonApi');

  const migratedSettings = [
    'src/modules/settings/CompanyModal.jsx',
    'src/modules/settings/SettingsEmpresas.jsx',
    'src/modules/settings/SettingsChecklist.jsx',
    'src/modules/settings/SettingsSalones.jsx',
    'src/modules/settings/SettingsUsuarios.jsx'
  ];
  for (const rel of migratedSettings) {
    const code = fs.readFileSync(path.join(projectRoot, rel), 'utf8');
    assert.ok(!code.includes('saveCrmState'), `${rel} no debe invocar ni importar saveCrmState monolítico`);
  }
});

test('Dominio db/migrations: las 48 migraciones están modularizadas, sincronizadas y desacopladas de server.cjs', async () => {
  const { MIGRATIONS, CANONICAL_MIGRATIONS, runMigrations } = await import('../backend/src/db/migrations/index.js');
  assert.equal(typeof runMigrations, 'function', 'index.js debe exportar runMigrations');
  assert.equal(MIGRATIONS.length, 48, 'Deben existir las 48 migraciones registradas (44 originales + 4 DDLs de start)');

  const names = MIGRATIONS.map((m) => m.name);
  assert.equal(new Set(names).size, names.length, 'No debe haber nombres duplicados en MIGRATIONS');

  const fnNames = new Set(MIGRATIONS.map((m) => m.fn.name));
  const missing = [...CANONICAL_MIGRATIONS].filter((n) => !fnNames.has(n));
  const extra = [...fnNames].filter((n) => !CANONICAL_MIGRATIONS.has(n));
  assert.deepEqual(missing, [], 'No deben faltar migraciones de CANONICAL_MIGRATIONS');
  assert.deepEqual(extra, [], 'No deben sobrar migraciones fuera de CANONICAL_MIGRATIONS');

  const serverCode = fs.readFileSync(path.join(projectRoot, 'server.cjs'), 'utf8');
  assert.ok(serverCode.includes('./backend/src/db/migrations/index.js'), 'server.cjs debe delegar runMigrations a backend/src/db/migrations/index.js');
  const inlineEnsureMigrations = serverCode.match(/^async function ensure[A-Z]\w+\s*\(/gm) || [];
  assert.deepEqual(
    inlineEnsureMigrations.map((s) => s.trim()),
    [],
    'server.cjs no debe contener ninguna función inline ensure* tras completar la modularización'
  );

  const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts?.migrate, 'node backend/src/db/migrations/run.js', 'package.json debe exponer npm run migrate');
});

test('Dominio 1 (salones): arquitectura de 4 capas (routes/validators/controllers/services), JWT unificado y clientes atómicos', async () => {
  const validators = await import('../backend/src/validators/salonesValidators.js');
  const service = await import('../backend/src/services/salonesService.js');
  const controller = await import('../backend/src/controllers/salonesController.js');
  const routes = await import('../backend/src/routes/salonesRoutes.js');

  assert.equal(typeof service.listSalones, 'function');
  assert.equal(typeof service.saveSalon, 'function');
  assert.equal(typeof service.toggleSalonStatus, 'function');
  assert.equal(typeof service.deleteSalon, 'function');
  assert.equal(typeof controller.listSalones, 'function');
  assert.ok(routes.default, 'salonesRoutes debe exportar Router por defecto');

  // Validar schemas Zod
  const okSave = validators.saveSalonSchema.safeParse({ name: '  Salón Atitlán  ', capacity: '120', active: true });
  assert.equal(okSave.success, true);
  assert.equal(okSave.data.name, 'Salón Atitlán');
  assert.equal(okSave.data.capacity, 120);

  const badEmpty = validators.saveSalonSchema.safeParse({ name: '   ', capacity: 50 });
  assert.equal(badEmpty.success, false);

  const badCap = validators.saveSalonSchema.safeParse({ name: 'Salón X', capacity: 0 });
  assert.equal(badCap.success, false);

  const okToggle = validators.toggleSalonStatusSchema.safeParse({ active: false });
  assert.equal(okToggle.success, true);

  const badToggle = validators.toggleSalonStatusSchema.safeParse({ active: 'no' });
  assert.equal(badToggle.success, false);

  // Verificar retiro completo de server.cjs y montaje en app_routes.js
  const serverCode = fs.readFileSync(path.join(projectRoot, 'server.cjs'), 'utf8');
  assert.ok(!serverCode.includes('app.get("/api/salones"'), 'server.cjs no debe registrar GET /api/salones inline');
  assert.ok(!serverCode.includes('app.post("/api/salones"'), 'server.cjs no debe registrar POST /api/salones inline');
  assert.ok(!serverCode.includes('app.delete("/api/salones/:name"'), 'server.cjs no debe registrar DELETE /api/salones/:name inline');

  const appRoutesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'app_routes.js'), 'utf8');
  assert.ok(appRoutesCode.includes("router.use('/salones', salonesRouter)"), 'app_routes.js debe montar salonesRouter');

  // Verificar clientes frontend: autenticados y sin loadCrmState en SettingsSalones / salonService
  const settingsSalonesCode = fs.readFileSync(path.join(projectRoot, 'src', 'modules', 'settings', 'SettingsSalones.jsx'), 'utf8');
  assert.ok(!settingsSalonesCode.includes('loadCrmState('), 'SettingsSalones no debe descargar /api/state al montar');
  assert.ok(settingsSalonesCode.includes('getSalonesConfigApi()'), 'SettingsSalones debe cargar configuración por endpoint atómico');
  assert.ok(settingsSalonesCode.includes('toggleSalonStatusApi('), 'SettingsSalones debe usar PATCH /api/salones/:name/status');

  const salonSvcCode = fs.readFileSync(path.join(projectRoot, 'src', 'services', 'salonService.js'), 'utf8');
  assert.ok(!salonSvcCode.includes('loadState('), 'salonService no debe depender de /api/state');

  const constructorCode = fs.readFileSync(path.join(projectRoot, 'src', 'modules', 'informes', 'pages', 'ConstructorInforme.jsx'), 'utf8');
  assert.ok(!constructorCode.includes("fetch('/api/salones')"), 'ConstructorInforme no debe llamar a /api/salones sin JWT');
  assert.ok(constructorCode.includes('salonService.getSalones()'), 'ConstructorInforme debe usar salonService.getSalones() con JWT');
});

test('Dominio 2 (exchangeRate): arquitectura de 4 capas, JWT unificado, resolución por fecha y retiro de server.cjs', async () => {
  const validators = await import('../backend/src/validators/exchangeRateValidators.js');
  const service = await import('../backend/src/services/exchangeRateService.js');
  const controller = await import('../backend/src/controllers/exchangeRateController.js');
  const routes = await import('../backend/src/routes/exchangeRateRoutes.js');

  assert.equal(typeof service.getExchangeRateOverview, 'function');
  assert.equal(typeof service.resolveExchangeRateAtDate, 'function');
  assert.equal(typeof service.addHistoryEntry, 'function');
  assert.equal(typeof service.updateHistoryEntry, 'function');
  assert.equal(typeof service.deleteHistoryEntry, 'function');
  assert.equal(typeof service.saveQuickExchangeRate, 'function');
  assert.equal(typeof controller.getOverview, 'function');
  assert.ok(routes.default, 'exchangeRateRoutes debe exportar Router');

  // Validar lógica pura de resolución histórica por fecha
  const sampleHistory = [
    { fechaVigencia: '2024-01-01', tasa: 7.75, notas: 'Base' },
    { fechaVigencia: '2025-06-01', tasa: 7.82, notas: 'Ajuste medio año' },
    { fechaVigencia: '2026-01-01', tasa: 7.90, notas: 'Tarifa 2026' },
  ];
  assert.equal(service.resolveRateFromHistory([], '2025-05-01').rate, 7.75);
  assert.equal(service.resolveRateFromHistory(sampleHistory, '2023-12-01').rate, 7.75);
  assert.equal(service.resolveRateFromHistory(sampleHistory, '2025-06-01').rate, 7.82);
  assert.equal(service.resolveRateFromHistory(sampleHistory, '2025-11-15').rate, 7.82);
  assert.equal(service.resolveRateFromHistory(sampleHistory, '2026-08-20').rate, 7.90);

  // Validar schemas Zod
  const okHist = validators.exchangeRateHistoryBodySchema.safeParse({ fechaVigencia: '2026-03-15', tasa: '7.85', notas: 'Banguat' });
  assert.equal(okHist.success, true);
  assert.equal(okHist.data.tasa, 7.85);

  assert.equal(validators.exchangeRateHistoryBodySchema.safeParse({ fechaVigencia: '15/03/2026', tasa: 7.85 }).success, false);
  assert.equal(validators.exchangeRateHistoryBodySchema.safeParse({ fechaVigencia: '2026-03-15', tasa: 0 }).success, false);
  assert.equal(validators.quickExchangeRateSchema.safeParse({ exchangeRate: '7.80' }).success, true);
  assert.equal(validators.quickExchangeRateSchema.safeParse({ tasa: -1 }).success, false);

  // Verificar retiro completo de server.cjs y montaje con JWT
  const serverCode = fs.readFileSync(path.join(projectRoot, 'server.cjs'), 'utf8');
  assert.ok(!serverCode.includes('app.get("/api/exchange-rate"'), 'server.cjs no debe registrar GET /api/exchange-rate inline');
  assert.ok(!serverCode.includes('app.post("/api/exchange-rate/history"'), 'server.cjs no debe registrar POST /api/exchange-rate/history inline');

  const routesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'routes', 'exchangeRateRoutes.js'), 'utf8');
  assert.ok(routesCode.includes('router.use(authenticate)'), 'exchangeRateRoutes debe proteger sus rutas con authenticate');

  const appRoutesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'app_routes.js'), 'utf8');
  assert.ok(appRoutesCode.includes("router.use('/exchange-rate', exchangeRateRouter)"), 'app_routes.js debe montar exchangeRateRouter');
});

test('Dominio 3 (settings): arquitectura de 4 capas, JWT unificado, propinas, maintenanceMode y retiro de server.cjs', async () => {
  const validators = await import('../backend/src/validators/settingsValidators.js');
  const service = await import('../backend/src/services/settingsService.js');
  const controller = await import('../backend/src/controllers/settingsController.js');
  const routes = await import('../backend/src/routes/settingsRoutes.js');

  assert.equal(validators.ALLOWED_SETTINGS_KEYS.size, 15, 'Deben existir las 15 claves permitidas en ALLOWED_SETTINGS_KEYS');
  assert.ok(validators.ALLOWED_SETTINGS_KEYS.has('checklistTemplates'));
  assert.ok(validators.ALLOWED_SETTINGS_KEYS.has('maintenanceMode'));
  assert.ok(validators.ALLOWED_SETTINGS_KEYS.has('tipConfig'));

  assert.equal(validators.settingKeyParamSchema.safeParse({ key: 'salonCapacities' }).success, true);
  assert.equal(validators.settingKeyParamSchema.safeParse({ key: 'clave_no_permitida' }).success, false);

  const clampedTip = validators.tipConfigBodySchema.safeParse({ defaultPercent: 150, enabled: true, note: '  Servicio  ' });
  assert.equal(clampedTip.success, true);
  assert.equal(clampedTip.data.defaultPercent, 100);
  assert.equal(clampedTip.data.note, 'Servicio');

  const now = 1_700_000_000_000;
  const mImmediate = service.parseMaintenancePayload({ enabled: true, immediate: true, duration: 45 }, {}, {}, now);
  assert.equal(mImmediate.isEnabled, true);
  assert.equal(mImmediate.startsAt, now);

  const mDelayed = service.parseMaintenancePayload({ enabled: true, immediate: false, duration: 30 }, {}, {}, now);
  assert.equal(mDelayed.isEnabled, true);
  assert.equal(mDelayed.startsAt, now + 30_000);

  const mOff = service.parseMaintenancePayload(false, {}, {}, now);
  assert.equal(mOff.isEnabled, false);
  assert.equal(mOff.startsAt, null);

  assert.equal(typeof controller.getTipConfig, 'function');
  assert.equal(typeof controller.saveSetting, 'function');
  assert.ok(routes.default);

  // Orden de rutas: /propina antes de /:key y JWT activo
  const routesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'routes', 'settingsRoutes.js'), 'utf8');
  assert.ok(routesCode.includes('router.use(authenticate)'), 'settingsRoutes debe exigir authenticate');
  assert.ok(routesCode.indexOf("'/propina'") < routesCode.indexOf("'/:key'"), '/propina debe registrarse antes de /:key');

  const serverCode = fs.readFileSync(path.join(projectRoot, 'server.cjs'), 'utf8');
  assert.ok(!serverCode.includes('app.get("/api/settings/propina"'), 'server.cjs no debe registrar /api/settings/propina inline');
  assert.ok(!serverCode.includes('app.get("/api/settings/:key"'), 'server.cjs no debe registrar /api/settings/:key inline');

  const appRoutesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'app_routes.js'), 'utf8');
  assert.ok(appRoutesCode.includes("router.use('/settings', settingsRouter)"), 'app_routes.js debe montar settingsRouter');
});

test('Dominio 4 (webPush): unificación /api/push + /api/webpush en 4 capas sin 3er pool ni authenticatePushJWT', async () => {
  const validators = await import('../backend/src/validators/webPushValidators.js');
  const service = await import('../backend/src/services/webPushService.js');
  const controller = await import('../backend/src/controllers/webPushController.js');
  const pushRoutes = await import('../backend/src/routes/pushRoutes.js');
  const webPushRoutes = await import('../backend/src/routes/webPushRoutes.js');

  assert.equal(typeof service.saveSubscription, 'function');
  assert.equal(typeof service.removeSubscription, 'function');
  assert.equal(typeof service.listUserSubscriptions, 'function');
  assert.equal(typeof service.sendPushToUser, 'function');
  assert.equal(controller.guardarSuscripcion, controller.subscribe, 'guardarSuscripcion debe ser alias de subscribe');
  assert.ok(pushRoutes.default);
  assert.ok(webPushRoutes.default);

  // Validar schemas Zod
  const okSub = validators.subscribePushSchema.safeParse({
    subscription: { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'k1', auth: 'k2' } },
  });
  assert.equal(okSub.success, true);
  assert.equal(validators.subscribePushSchema.safeParse({ subscription: { endpoint: '' } }).success, false);
  assert.equal(validators.unsubscribePushSchema.safeParse({ endpoint: 'https://push.example/1' }).success, true);
  assert.equal(validators.unsubscribePushSchema.safeParse({ endpoint: '' }).success, false);

  // Verificar eliminación del 3er pool en webPushController.js
  const ctrlCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'controllers', 'webPushController.js'), 'utf8');
  assert.ok(!ctrlCode.includes('createPool'), 'webPushController no debe crear un pool de BD propio');

  // Verificar retiro de authenticatePushJWT y /api/push/* de server.cjs
  const serverCode = fs.readFileSync(path.join(projectRoot, 'server.cjs'), 'utf8');
  assert.ok(!serverCode.includes('function authenticatePushJWT'), 'server.cjs no debe duplicar authenticatePushJWT');
  assert.ok(!serverCode.includes('app.post("/api/push/subscribe"'), 'server.cjs no debe registrar /api/push/subscribe inline');

  const appRoutesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'app_routes.js'), 'utf8');
  assert.ok(appRoutesCode.includes("router.use('/push', pushRouter)"), 'app_routes.js debe montar pushRouter');
  assert.ok(appRoutesCode.includes("router.use('/webpush', webPushRouter)"), 'app_routes.js debe conservar alias webPushRouter');
});

test('Dominio 5 (system): health, version/force-logout, maintenance y print en 4 capas y retirados de server.cjs', async () => {
  const validators = await import('../backend/src/validators/systemValidators.js');
  const service = await import('../backend/src/services/systemService.js');
  const controller = await import('../backend/src/controllers/systemController.js');
  const routes = await import('../backend/src/routes/systemRoutes.js');

  assert.equal(typeof service.readAppVersion, 'function');
  assert.equal(typeof service.startVersionWatcher, 'function');
  assert.equal(typeof service.checkDatabaseHealth, 'function');
  assert.equal(typeof service.getMaintenanceStatus, 'function');
  assert.equal(typeof service.disableMaintenanceMode, 'function');
  assert.equal(typeof controller.getHealth, 'function');
  assert.ok(routes.default);

  // Verificar lectura de versión y global.__readAppVersion
  const ver = service.readAppVersion();
  assert.ok(ver && typeof ver.version === 'string' && ver.version.length > 0);
  assert.equal(typeof global.__readAppVersion, 'function');

  // Verificar código de mantenimiento
  assert.equal(service.verifyMaintenanceCode(service.MAINTENANCE_ADMIN_CODE), true);
  assert.equal(service.verifyMaintenanceCode('WRONG-CODE'), false);

  // Verificar caché de impresión temporal y validadores Zod
  assert.equal(validators.preparePrintSchema.safeParse({ html: '<html>ok</html>' }).success, true);
  assert.equal(validators.preparePrintSchema.safeParse({ html: '' }).success, false);
  const { id } = service.preparePrintDocument('<h1>Cotización</h1>');
  assert.ok(id.startsWith('print_'));
  assert.equal(service.getPrintDocument(id), '<h1>Cotización</h1>');
  assert.equal(service.getPrintDocument('print_inexistente'), null);

  // Verificar retiro de server.cjs y montaje en app_routes.js
  const serverCode = fs.readFileSync(path.join(projectRoot, 'server.cjs'), 'utf8');
  assert.ok(!serverCode.includes('app.get("/api/health"'), 'server.cjs no debe definir /api/health inline');
  assert.ok(!serverCode.includes('app.get("/api/version"'), 'server.cjs no debe definir /api/version inline');
  assert.ok(!serverCode.includes('app.post("/api/maintenance/disable"'), 'server.cjs no debe definir /api/maintenance/disable inline');
  assert.ok(!serverCode.includes('app.post("/api/print/prepare"'), 'server.cjs no debe definir /api/print/prepare inline');
  assert.ok(serverCode.includes('startVersionWatcher(io)'), 'server.cjs debe iniciar startVersionWatcher(io)');

  const appRoutesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'app_routes.js'), 'utf8');
  assert.ok(appRoutesCode.includes("router.use('/', systemRouter)"), 'app_routes.js debe montar systemRouter');
});

test('Dominio 6 (companies & import): 4 capas, GET atómico, JWT en /:id/managers, 409 en borrado en uso y retiro de server.cjs', async () => {
  const validators = await import('../backend/src/validators/companiesValidators.js');
  const service = await import('../backend/src/services/companiesService.js');
  const controller = await import('../backend/src/controllers/companiesController.js');
  const companiesRoutes = await import('../backend/src/routes/companiesRoutes.js');
  const importRoutes = await import('../backend/src/routes/importRoutes.js');

  assert.equal(typeof service.listCompanies, 'function');
  assert.equal(typeof service.saveCompany, 'function');
  assert.equal(typeof service.saveQuickManager, 'function');
  assert.equal(typeof service.toggleCompanyStatus, 'function');
  assert.equal(typeof service.deleteCompany, 'function');
  assert.equal(typeof service.bulkImportCompanies, 'function');
  assert.equal(typeof service.bulkImportManagers, 'function');
  assert.equal(typeof controller.listCompanies, 'function');
  assert.ok(companiesRoutes.default);
  assert.ok(importRoutes.default);

  // Validar schemas Zod
  assert.equal(validators.saveCompanySchema.safeParse({ company: { name: 'Empresa ACME' } }).success, true);
  assert.equal(validators.saveCompanySchema.safeParse({ company: { name: '   ' } }).success, false);
  assert.equal(validators.saveQuickManagerSchema.safeParse({ manager: { name: 'Ana Gómez' } }).success, true);
  assert.equal(validators.saveQuickManagerSchema.safeParse({ manager: { name: '' } }).success, false);
  assert.equal(validators.bulkImportCompaniesSchema.safeParse({ companies: [] }).success, false);
  assert.equal(validators.bulkImportCompaniesSchema.safeParse({ companies: [{ id: '1', name: 'A' }] }).success, true);

  // Verificar integridad 409 en deleteCompany y JWT en todas las rutas
  const svcCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'services', 'companiesService.js'), 'utf8');
  assert.ok(svcCode.includes('if (usageCount > 0)'), 'deleteCompany debe validar uso antes de borrar');
  assert.ok(svcCode.includes("'COMPANY_IN_USE'"), 'deleteCompany debe devolver 409 COMPANY_IN_USE cuando está en uso');

  const routesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'routes', 'companiesRoutes.js'), 'utf8');
  assert.ok(routesCode.includes('router.use(authenticate)'), 'companiesRoutes debe proteger todas sus rutas con authenticate (incluyendo /:id/managers)');

  // Verificar retiro de server.cjs y montaje en app_routes.js
  const serverCode = fs.readFileSync(path.join(projectRoot, 'server.cjs'), 'utf8');
  assert.ok(!serverCode.includes('app.post("/api/companies"'), 'server.cjs no debe registrar POST /api/companies inline');
  assert.ok(!serverCode.includes('app.post("/api/companies/:id/managers"'), 'server.cjs no debe registrar /:id/managers inline');
  assert.ok(!serverCode.includes('app.post("/api/import/companies"'), 'server.cjs no debe registrar /api/import/companies inline');

  const appRoutesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'app_routes.js'), 'utf8');
  assert.ok(appRoutesCode.includes("router.use('/companies', companiesRouter)"), 'app_routes.js debe montar companiesRouter');
  assert.ok(appRoutesCode.includes("router.use('/import', importRouter)"), 'app_routes.js debe montar importRouter');

  // Verificar clientes frontend sin loadCrmState en SettingsEmpresas y CompanyModal
  for (const rel of ['src/modules/settings/SettingsEmpresas.jsx', 'src/modules/settings/CompanyModal.jsx']) {
    const code = fs.readFileSync(path.join(projectRoot, rel), 'utf8');
    assert.ok(!code.includes('loadCrmState('), `${rel} debe leer empresas por GET /api/companies en lugar de /api/state`);
    assert.ok(code.includes('loadCompanies()'), `${rel} debe usar loadCompanies()`);
  }
});

test('Dominio 7 (serviceCatalog): 4 capas, JWT por ruta sin bloquear públicas, 409 en servicio en uso y retiro de stubs muertos', async () => {
  const validators = await import('../backend/src/validators/serviceCatalogValidators.js');
  const service = await import('../backend/src/services/serviceCatalogService.js');
  const controller = await import('../backend/src/controllers/serviceCatalogController.js');
  const routes = await import('../backend/src/routes/serviceCatalogRoutes.js');

  assert.equal(typeof service.listCategorias, 'function');
  assert.equal(typeof service.listCategoriasFull, 'function');
  assert.equal(typeof service.listSubcategorias, 'function');
  assert.equal(typeof service.listServicios, 'function');
  assert.equal(typeof service.createServicio, 'function');
  assert.equal(typeof service.updateServicio, 'function');
  assert.equal(typeof service.deleteServicio, 'function');
  assert.equal(typeof service.batchImportServicios, 'function');
  assert.equal(typeof service.listPlantillas, 'function');
  assert.equal(typeof service.savePlantilla, 'function');
  assert.equal(typeof service.deletePlantilla, 'function');
  assert.equal(typeof service.reserveNextDocCode, 'function');
  assert.equal(service.formatQuoteCode(7), 'COT-007');
  assert.equal(typeof controller.listServicios, 'function');
  assert.ok(routes.default);

  // Validar schemas Zod
  assert.equal(validators.categoriaBodySchema.safeParse({ nombre: 'Alimentos' }).success, true);
  assert.equal(validators.categoriaBodySchema.safeParse({ nombre: '   ' }).success, false);
  assert.equal(validators.subcategoriaBodySchema.safeParse({ id_categoria: '3', nombre: 'Desayunos' }).success, true);
  assert.equal(validators.servicioBodySchema.safeParse({ servicio: { name: 'Coffee Break', price: '75' } }).success, true);
  assert.equal(validators.serviciosBatchSchema.safeParse({ servicios: [] }).success, false);
  assert.equal(validators.serviciosBatchSchema.safeParse({ servicios: [{ name: 'A', price: 10 }] }).success, true);
  assert.equal(validators.plantillaBodySchema.safeParse({ plantilla: { name: 'Paquete Boda', items: [] } }).success, true);
  assert.equal(validators.plantillaBodySchema.safeParse({ plantilla: { name: '' } }).success, false);

  // Verificar seguridad: NO debe usar router.use(authenticate) al montarse en '/', orden /full y /batch antes de /:id
  const routesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'routes', 'serviceCatalogRoutes.js'), 'utf8');
  assert.ok(!routesCode.includes('router.use(authenticate)'), 'serviceCatalogRoutes montado en / no debe usar router.use(authenticate) global');
  assert.ok(routesCode.indexOf("'/categorias-servicio/full'") < routesCode.indexOf("'/categorias-servicio/:id'"), '/full debe ir antes de /:id');
  assert.ok(routesCode.indexOf("'/servicios/batch'") < routesCode.indexOf("'/servicios/:id'"), '/batch debe ir antes de /:id');

  // Integridad 409 en deleteServicio
  const svcCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'services', 'serviceCatalogService.js'), 'utf8');
  assert.ok(svcCode.includes("'SERVICE_IN_USE'"), 'deleteServicio debe proteger con 409 SERVICE_IN_USE cuando está referenciado en cotizaciones');

  // Retiro de server.cjs incluyendo los 5 stubs muertos
  const serverCode = fs.readFileSync(path.join(projectRoot, 'server.cjs'), 'utf8');
  assert.ok(!serverCode.includes('app.get("/api/servicios"'), 'server.cjs no debe registrar /api/servicios inline');
  assert.ok(!serverCode.includes('app.get("/api/plantillas"'), 'server.cjs no debe registrar /api/plantillas inline');
  assert.ok(!serverCode.includes('app.get("/api/menu-catalog/:kind"'), 'stubs muertos /api/menu-catalog deben estar retirados');
  assert.ok(!serverCode.includes('app.get("/api/menu-suggestions"'), 'stubs muertos /api/menu-suggestions deben estar retirados');

  const appRoutesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'app_routes.js'), 'utf8');
  assert.ok(appRoutesCode.includes("router.use('/', serviceCatalogRouter)"), 'app_routes.js debe montar serviceCatalogRouter');
});

test('Dominio 8 (discountAuth): 4 capas, JWT unificado, reutilización de webPushHelper y retiro de web-push de server.cjs', async () => {
  const validators = await import('../backend/src/validators/discountAuthValidators.js');
  const service = await import('../backend/src/services/discountAuthService.js');
  const controller = await import('../backend/src/controllers/discountAuthController.js');
  const routes = await import('../backend/src/routes/discountAuthRoutes.js');

  assert.equal(typeof service.solicitarAutorizacion, 'function');
  assert.equal(typeof service.cancelarAutorizacion, 'function');
  assert.equal(typeof service.responderAutorizacion, 'function');
  assert.equal(typeof service.contarPendientes, 'function');
  assert.equal(typeof service.listarPendientes, 'function');
  assert.equal(typeof service.listarHistorial, 'function');
  assert.equal(typeof service.obtenerEstadoEvento, 'function');
  assert.equal(typeof controller.solicitar, 'function');
  assert.ok(routes.default);

  // Validar schemas Zod
  const okReq = validators.solicitarDiscountAuthSchema.safeParse({
    eventoId: 'evt_1',
    solicitanteId: 'usr_1',
    tipoDescuento: 'percent',
    valorDescuento: '10',
    montoDescuento: '250',
  });
  assert.equal(okReq.success, true);
  assert.equal(okReq.data.tipoDescuento, 'PERCENT');
  assert.equal(okReq.data.montoDescuento, 250);

  assert.equal(validators.solicitarDiscountAuthSchema.safeParse({ eventoId: '', solicitanteId: 'u1' }).success, false);
  assert.equal(validators.responderDiscountAuthSchema.safeParse({ solicitudId: 5, autorizadorId: 'admin', estado: 'aprobado' }).success, true);
  assert.equal(validators.responderDiscountAuthSchema.safeParse({ solicitudId: 5, autorizadorId: 'admin', estado: 'invalido' }).success, false);

  const routesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'routes', 'discountAuthRoutes.js'), 'utf8');
  assert.ok(routesCode.includes('router.use(authenticate)'), 'discountAuthRoutes debe proteger sus 7 rutas con authenticate');

  const serverCode = fs.readFileSync(path.join(projectRoot, 'server.cjs'), 'utf8');
  assert.ok(!serverCode.includes('app.post("/api/discount-auth/solicitar"'), 'server.cjs no debe registrar discount-auth inline');
  assert.ok(!serverCode.includes("require('web-push')"), 'server.cjs ya no debe requerir ni configurar web-push directamente');

  const appRoutesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'app_routes.js'), 'utf8');
  assert.ok(appRoutesCode.includes("router.use('/discount-auth', discountAuthRouter)"), 'app_routes.js debe montar discountAuthRouter');
});

test('Dominio 9 (reports): 4 capas, JWT unificado en /api/reportes/*, cliente autenticado y retiro de server.cjs', async () => {
  const validators = await import('../backend/src/validators/reportsValidators.js');
  const service = await import('../backend/src/services/reportsService.js');
  const controller = await import('../backend/src/controllers/reportsController.js');
  const routes = await import('../backend/src/routes/reportsRoutes.js');

  assert.equal(typeof validators.parseMenuEventIds, 'function');
  assert.equal(typeof service.getMenuItemsRanking, 'function');
  assert.equal(typeof service.getSatisfaccionData, 'function');
  assert.equal(typeof controller.getMenuItems, 'function');
  assert.equal(typeof controller.getSatisfaccionData, 'function');
  assert.ok(routes.default);

  // Validación de parseMenuEventIds (trim + deduplicación + vacío)
  assert.deepEqual(validators.parseMenuEventIds('evt_1, evt_2 , evt_1, ,evt_3'), ['evt_1', 'evt_2', 'evt_3']);
  assert.deepEqual(validators.parseMenuEventIds(''), []);
  assert.equal(validators.menuItemsQuerySchema.safeParse({ ids: 'evt_1,evt_2' }).success, true);
  assert.equal(validators.menuItemsQuerySchema.safeParse({}).success, true);

  // Respuesta vacía sin tocar BD cuando no hay IDs
  assert.deepEqual(await service.getMenuItemsRanking(''), {});

  const routesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'routes', 'reportsRoutes.js'), 'utf8');
  assert.ok(routesCode.includes('router.use(authenticate)'), 'reportsRoutes debe proteger ambas rutas con authenticate');

  const serverCode = fs.readFileSync(path.join(projectRoot, 'server.cjs'), 'utf8');
  assert.ok(!serverCode.includes('app.get("/api/reportes/menu-items"'), 'server.cjs no debe registrar /api/reportes/menu-items inline');
  assert.ok(!serverCode.includes('app.get("/api/reportes/satisfaccion-data"'), 'server.cjs no debe registrar /api/reportes/satisfaccion-data inline');

  const appRoutesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'app_routes.js'), 'utf8');
  assert.ok(appRoutesCode.includes("router.use('/reportes', reportsRouter)"), 'app_routes.js debe montar reportsRouter en /reportes');

  const reportsInstCode = fs.readFileSync(path.join(projectRoot, 'src', 'modules', 'reports', 'ReportsInstitucion.jsx'), 'utf8');
  assert.ok(reportsInstCode.includes("api.get('/api/reportes/menu-items'"), 'ReportsInstitucion.jsx debe consumir /api/reportes/menu-items con api.get autenticado');
  assert.ok(!reportsInstCode.includes('fetch(`${API}/api/reportes/menu-items'), 'ReportsInstitucion.jsx no debe usar fetch sin JWT');
});

test('Dominio 10 (googleCalendar): 4 capas ESM, JWT en /api/calendar/*, /auth/google* montado y retiro de server.cjs', async () => {
  const validators = await import('../backend/src/validators/googleCalendarValidators.js');
  const service = await import('../backend/src/services/googleCalendarService.js');
  const controller = await import('../backend/src/controllers/googleCalendarController.js');
  const routes = await import('../backend/src/routes/googleCalendarRoutes.js');

  assert.equal(typeof service.getAuthUrl, 'function');
  assert.equal(typeof service.handleAuthCallback, 'function');
  assert.equal(typeof service.createUserReminder, 'function');
  assert.equal(typeof service.deleteUserReminder, 'function');
  assert.equal(typeof service.getGoogleEventId, 'function');
  assert.equal(typeof service.getStatusColorId, 'function');
  assert.equal(typeof service.getEventStartAndEnd, 'function');
  assert.equal(typeof service.escapeHtml, 'function');
  assert.equal(typeof controller.startGoogleAuth, 'function');
  assert.equal(typeof controller.inviteCalendarReminder, 'function');
  assert.ok(routes.default);
  assert.ok(routes.googleAuthRouter);

  // Helpers puros
  assert.equal(service.getGoogleEventId('rem_123-ABC'), 'evtrem123abc');
  assert.equal(service.getStatusColorId('Confirmado'), '10');
  assert.equal(service.escapeHtml('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
  const range = service.getEventStartAndEnd({ date: '2026-06-10', startTime: '14:00', endTime: '13:00' });
  assert.equal(range.startStr, '2026-06-10T14:00:00');
  assert.equal(range.endStr, '2026-06-10T15:00:00');

  // Schemas Zod
  assert.equal(
    validators.calendarInviteSchema.safeParse({
      date: '2026-06-10',
      time: '10:00',
      eventName: 'Cita: Boda',
      email: 'vendedor@ejemplo.com',
      reminderId: 'rem_1',
    }).success,
    true
  );
  assert.equal(
    validators.calendarInviteSchema.safeParse({ date: '2026-06-10', time: '10:00', eventName: 'Cita', email: 'invalido' }).success,
    false
  );
  assert.equal(validators.deleteReminderSchema.safeParse({ reminderId: 'rem_1' }).success, true);
  assert.equal(validators.deleteReminderSchema.safeParse({ reminderId: '' }).success, false);

  const routesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'routes', 'googleCalendarRoutes.js'), 'utf8');
  assert.ok(routesCode.includes('calendarRouter.use(authenticate)'), 'calendarRouter debe proteger /api/calendar/* con authenticate');

  const appRoutesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'app_routes.js'), 'utf8');
  assert.ok(appRoutesCode.includes("router.use('/calendar', calendarRouter)"), 'app_routes.js debe montar calendarRouter en /calendar');

  const serverCode = fs.readFileSync(path.join(projectRoot, 'server.cjs'), 'utf8');
  assert.ok(!serverCode.includes('require("./googleCalendar.cjs")'), 'server.cjs ya no debe requerir googleCalendar.cjs');
  assert.ok(!serverCode.includes('app.get("/auth/google"'), 'server.cjs no debe registrar /auth/google inline');
  assert.ok(!serverCode.includes('app.post("/api/calendar/invite"'), 'server.cjs no debe registrar /api/calendar/invite inline');
  assert.ok(serverCode.includes('app.use("/auth", googleAuthRouter)'), 'server.cjs debe montar googleAuthRouter en /auth');
});

test('Dominio 11 (advances): 4 capas ESM, transacciones, JWT en /api/anticipos/* y /api/events/:eventId/anticipos*, y URLs autenticadas', async () => {
  const quoteFin = await import('../backend/src/helpers/quoteFinancials.js');
  const validators = await import('../backend/src/validators/advancesValidators.js');
  const service = await import('../backend/src/services/advancesService.js');
  const controller = await import('../backend/src/controllers/advancesController.js');
  const routes = await import('../backend/src/routes/advancesRoutes.js');

  assert.equal(typeof quoteFin.normalizeQuoteFinancials, 'function');
  assert.equal(typeof quoteFin.resolveBaseEventId, 'function');
  assert.equal(typeof service.getAdvanceEvidence, 'function');
  assert.equal(typeof service.getAdvanceHistory, 'function');
  assert.equal(typeof service.listEventAdvances, 'function');
  assert.equal(typeof service.createEventAdvance, 'function');
  assert.equal(typeof service.updateEventAdvance, 'function');
  assert.equal(typeof service.deleteEventAdvance, 'function');
  assert.equal(typeof controller.createForEvent, 'function');
  assert.ok(routes.default);
  assert.ok(routes.eventAdvancesRouter);

  // Helpers puros y schemas Zod
  assert.equal(quoteFin.resolveBaseEventId('evt_abc_s2_1710000000'), 'evt_abc');
  assert.equal(quoteFin.asDate('2026-08-15T12:30:00Z'), '2026-08-15');
  const qUsd = quoteFin.normalizeQuoteFinancials({ currency: 'USD', total: 100, exchangeRate: 7.8 });
  assert.equal(qUsd.totalGtq, 780);

  assert.equal(validators.createAdvanceBodySchema.safeParse({ amount: 500, paymentType: 'Transferencia' }).success, true);
  assert.equal(validators.createAdvanceBodySchema.safeParse({ amount: 0 }).success, false);
  assert.equal(validators.updateAdvanceBodySchema.safeParse({ amount: -10 }).success, false);
  assert.equal(validators.deleteAdvanceBodySchema.safeParse(undefined).success, true);

  const routesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'routes', 'advancesRoutes.js'), 'utf8');
  assert.ok(routesCode.includes('advancesRouter.use(authenticate)'), 'advancesRouter debe proteger /api/anticipos/* con authenticate');
  assert.ok(routesCode.includes('eventAdvancesRouter.use(authenticate)'), 'eventAdvancesRouter debe proteger /api/events/:eventId/anticipos* con authenticate');

  const serviceCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'services', 'advancesService.js'), 'utf8');
  assert.ok(serviceCode.includes('conn.beginTransaction()') && serviceCode.includes('conn.rollback()'), 'advancesService debe envolver mutaciones en transacciones SQL');

  const appRoutesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'app_routes.js'), 'utf8');
  assert.ok(appRoutesCode.includes("router.use('/anticipos', advancesRouter)"), 'app_routes.js debe montar advancesRouter');
  assert.ok(appRoutesCode.includes("router.use('/events', eventAdvancesRouter)"), 'app_routes.js debe montar eventAdvancesRouter');

  const serverCode = fs.readFileSync(path.join(projectRoot, 'server.cjs'), 'utf8');
  assert.ok(!serverCode.includes('app.get("/api/anticipos/:id/evidencia"'), 'server.cjs no debe registrar evidencia inline');
  assert.ok(!serverCode.includes('app.get("/api/anticipos/historial/:eventId"'), 'server.cjs no debe registrar historial_anticipos inline');
  assert.ok(!serverCode.includes('app.get("/api/events/:eventId/anticipos"'), 'server.cjs no debe registrar CRUD de anticipos inline');

  const quoteAdvancesCode = fs.readFileSync(path.join(projectRoot, 'src', 'modules', 'calendar', 'components', 'quoteModal', 'QuoteAdvancesPanel.jsx'), 'utf8');
  assert.ok(quoteAdvancesCode.includes('withAuthTokenUrl(previewVoucher.evidenceDataUrl)'), 'QuoteAdvancesPanel debe autenticar URLs de evidencia');

  const contabDir = path.join(projectRoot, 'src', 'modules', 'reports', 'contabilidad');
  const contabCode = fs.readFileSync(path.join(projectRoot, 'src', 'modules', 'reports', 'ReportsContabilidad.jsx'), 'utf8') + '\n' +
    fs.readdirSync(contabDir).map(f => fs.readFileSync(path.join(contabDir, f), 'utf8')).join('\n');
  assert.ok(contabCode.includes('withAuthTokenUrl(previewVoucher.evidenceDataUrl)'), 'ReportsContabilidad debe autenticar URLs de evidencia');
  assert.ok(!contabCode.includes('setPreviewVoucher(adv.evidenceDataUrl)'), 'ReportsContabilidad debe pasar el objeto adv a setPreviewVoucher');
});

test('Dominio 12 (checklistPublic): 4 capas ESM, JWT en admin, público en /:token, transacción con FOR UPDATE y retiro de authenticateChecklistJWT', async () => {
  const validators = await import('../backend/src/validators/checklistPublicValidators.js');
  const service = await import('../backend/src/services/checklistPublicService.js');
  const controller = await import('../backend/src/controllers/checklistPublicController.js');
  const routes = await import('../backend/src/routes/checklistPublicRoutes.js');

  assert.equal(typeof service.createPublicLink, 'function');
  assert.equal(typeof service.listPublicLinksForEvent, 'function');
  assert.equal(typeof service.revokePublicLink, 'function');
  assert.equal(typeof service.getPublicChecklistByToken, 'function');
  assert.equal(typeof service.submitPublicChecklist, 'function');
  assert.equal(typeof service.buildEvaluationSnapshot, 'function');
  assert.equal(typeof service.computeLinkStatus, 'function');
  assert.equal(typeof service.checkPublicSubmitRateLimit, 'function');
  assert.equal(typeof controller.createLink, 'function');
  assert.equal(typeof controller.submitPublicForm, 'function');
  assert.ok(routes.default);
  assert.ok(routes.eventChecklistLinksRouter);
  assert.ok(routes.checklistPublicLinksAdminRouter);

  // Helpers puros
  const snapshot = service.buildEvaluationSnapshot(
    [
      {
        id: 10,
        sections: [
          { id: 1, name: 'Op', type: 'operativa', items: [{ id: 101, text: 'No incluir' }] },
          { id: 2, name: 'Calidad', type: 'evaluacion', items: [{ id: 202, text: 'Servicio', orden: 2 }, { id: 201, text: 'Comida', orden: 1 }] },
        ],
      },
    ],
    [],
    [10]
  );
  assert.equal(snapshot.length, 1);
  assert.equal(snapshot[0].name, 'Calidad');
  assert.deepEqual(snapshot[0].items.map((i) => i.id), [201, 202]);

  assert.equal(service.computeLinkStatus({ revokedAt: '2026-01-01T00:00:00Z' }), 'revoked');
  assert.equal(service.computeLinkStatus({ expiresAt: '2020-01-01T00:00:00Z' }), 'expired');
  assert.equal(service.computeLinkStatus({ submittedAt: '2026-01-01T00:00:00Z' }), 'submitted');
  assert.equal(service.computeLinkStatus({ expiresAt: '2099-01-01T00:00:00Z' }), 'active');

  // Rate limit
  const testToken = 'tok_test_rate_limit_1234567890';
  assert.equal(service.checkPublicSubmitRateLimit(testToken, 2, 60_000), true);
  assert.equal(service.checkPublicSubmitRateLimit(testToken, 2, 60_000), true);
  assert.equal(service.checkPublicSubmitRateLimit(testToken, 2, 60_000), false);

  // Schemas Zod
  assert.equal(validators.publicTokenParamSchema.safeParse({ token: 'short' }).success, false);
  assert.equal(validators.publicTokenParamSchema.safeParse({ token: '0123456789abcdef' }).success, true);
  assert.equal(validators.submitPublicChecklistBodySchema.safeParse({ submitterNombre: 'Ana', items: [{ itemId: 1, rating: 'bueno' }] }).success, true);
  assert.equal(validators.submitPublicChecklistBodySchema.safeParse({ submitterNombre: '', items: [{ itemId: 1 }] }).success, false);

  const routesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'routes', 'checklistPublicRoutes.js'), 'utf8');
  assert.ok(routesCode.includes('eventChecklistLinksRouter.use(authenticate)'), 'eventChecklistLinksRouter debe exigir authenticate');
  assert.ok(routesCode.includes('checklistPublicLinksAdminRouter.use(authenticate)'), 'checklistPublicLinksAdminRouter debe exigir authenticate');
  assert.ok(!routesCode.includes('checklistPublicRouter.use(authenticate)'), 'checklistPublicRouter debe permanecer público');

  const serviceCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'services', 'checklistPublicService.js'), 'utf8');
  assert.ok(serviceCode.includes('FOR UPDATE') && serviceCode.includes('conn.beginTransaction()'), 'submitPublicChecklist debe proteger contra doble envío con transacción y FOR UPDATE');

  const appRoutesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'app_routes.js'), 'utf8');
  assert.ok(appRoutesCode.includes("router.use('/checklist-public', checklistPublicRouter)"), 'app_routes.js debe montar checklistPublicRouter');
  assert.ok(appRoutesCode.includes("router.use('/checklist-public-links', checklistPublicLinksAdminRouter)"), 'app_routes.js debe montar checklistPublicLinksAdminRouter');
  assert.ok(appRoutesCode.includes("router.use('/events', eventChecklistLinksRouter)"), 'app_routes.js debe montar eventChecklistLinksRouter');

  const serverCode = fs.readFileSync(path.join(projectRoot, 'server.cjs'), 'utf8');
  assert.ok(!serverCode.includes('function authenticateChecklistJWT'), 'server.cjs ya no debe duplicar authenticateChecklistJWT');
  assert.ok(!serverCode.includes("app.post('/api/checklist-public/:token'"), 'server.cjs no debe registrar checklist-public inline');
});

test('Dominio 13 (users & auth): unificación scrypt+bcrypt, resolución de sombreado en /api/users, JWT en media y retiro de server.cjs', async () => {
  const bcrypt = (await import('bcryptjs')).default;
  const pwd = await import('../backend/src/helpers/password.js');
  const authValidators = await import('../backend/src/validators/authValidators.js');
  const authService = await import('../backend/src/services/authService.js');
  const authRoutes = await import('../backend/src/routes/authRoutes.js');
  const userValidators = await import('../backend/src/validators/userValidators.js');
  const userService = await import('../backend/src/services/userService.js');
  const userController = await import('../backend/src/controllers/userController.js');
  const userRoutes = await import('../backend/src/routes/userRoutes.js');

  // Hashing unificado: scrypt + legacy bcrypt + legacy plaintext
  const scryptHash = await pwd.ensurePasswordHash('Secreta123!');
  assert.ok(scryptHash.startsWith('scrypt$16384$8$1$'));
  assert.equal(await pwd.verifyPassword('Secreta123!', scryptHash), true);
  assert.equal(await pwd.verifyPassword('Incorrecta', scryptHash), false);

  const legacyBcrypt = await bcrypt.hash('LegacyPass99', 4);
  assert.equal(await pwd.verifyPassword('LegacyPass99', legacyBcrypt), true);
  assert.equal(await pwd.verifyPassword('OtraClave', legacyBcrypt), false);
  assert.equal(await pwd.verifyPassword('PlainPass', 'PlainPass'), true);

  // Normalización de roles y rate limiter
  assert.equal(authService.normalizeRoleForJWT('admin'), 'Admin');
  assert.equal(authService.normalizeRoleForJWT('recepcionista'), 'FrontOffice');
  assert.equal(authService.normalizeRoleForJWT('vendedor'), 'Vendedor');

  // Schemas Zod
  assert.equal(authValidators.loginBodySchema.safeParse({ userId: 'u1', password: 'abc' }).success, true);
  assert.equal(authValidators.loginBodySchema.safeParse({ userId: '', password: 'abc' }).success, false);
  assert.equal(userValidators.createUserBodySchema.safeParse({ fullName: 'Ana Pérez', email: 'ana@x.com' }).success, true);
  assert.equal(userValidators.createUserBodySchema.safeParse({ nombre: 'Luis', email: 'luis@x.com', password: '123' }).success, true);
  assert.equal(userValidators.createUserBodySchema.safeParse({ email: 'sin-nombre@x.com' }).success, false);

  // Exports y rutas
  assert.equal(typeof userService.listUsers, 'function');
  assert.equal(typeof userService.getUserMedia, 'function');
  assert.equal(typeof userService.updateUserEquipo, 'function');
  assert.equal(typeof userController.getUserMedia, 'function');
  assert.ok(authRoutes.default && authRoutes.publicAuthRootRouter);
  assert.ok(userRoutes.default && userRoutes.usuariosMediaRouter);

  const authRoutesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'routes', 'authRoutes.js'), 'utf8');
  assert.ok(!authRoutesCode.includes('publicAuthRootRouter.use(authenticate)'), 'publicAuthRootRouter montado en / no debe usar router.use(authenticate)');

  const userRoutesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'routes', 'userRoutes.js'), 'utf8');
  assert.ok(userRoutesCode.includes("router.put(\n  '/:id/toggle-active'") || userRoutesCode.includes("'/:id/toggle-active'"));
  assert.ok(userRoutesCode.includes("router.patch(\n  '/:id/toggle-active'") || userRoutesCode.includes('router.patch('));
  assert.ok(userRoutesCode.includes("'/:id/media',\n  authenticate"), '/api/usuarios/:id/media debe requerir authenticate');

  const userCtrlCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'controllers', 'userController.js'), 'utf8');
  assert.ok(!userCtrlCode.includes("from 'bcryptjs'"), 'userController ya no debe hashear con bcryptjs directamente');

  const appRoutesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'app_routes.js'), 'utf8');
  assert.ok(appRoutesCode.includes("router.use('/', publicAuthRootRouter)"), 'app_routes.js debe montar publicAuthRootRouter');
  assert.ok(appRoutesCode.includes("router.use('/usuarios', usuariosMediaRouter)"), 'app_routes.js debe montar usuariosMediaRouter');

  const serverCode = fs.readFileSync(path.join(projectRoot, 'server.cjs'), 'utf8');
  assert.ok(!serverCode.includes('app.post("/api/login"'), 'server.cjs no debe registrar /api/login inline');
  assert.ok(!serverCode.includes('app.post("/api/auth/firebase"'), 'server.cjs no debe registrar /api/auth/firebase inline');
  assert.ok(!serverCode.includes('app.get("/api/usuarios/:id/media"'), 'server.cjs no debe registrar /api/usuarios/:id/media inline');
  assert.ok(!serverCode.includes('app.post("/api/users"'), 'server.cjs no debe registrar /api/users inline');
  assert.ok(!serverCode.includes('function hashPasswordScrypt'), 'server.cjs no debe duplicar hashPasswordScrypt');
});

test('Dominio 14 (legacyState & entrypoint): pool único mysql2/promise, /api/state y proxy en 4 capas y server.cjs < 250 líneas', async () => {
  const validators = await import('../backend/src/validators/legacyStateValidators.js');
  const service = await import('../backend/src/services/legacyStateService.js');
  const controller = await import('../backend/src/controllers/legacyStateController.js');
  const stateRoutes = await import('../backend/src/routes/legacyStateRoutes.js');
  const infraRoutes = await import('../backend/src/routes/infraRoutes.js');
  const cronService = await import('../backend/src/services/cronService.js');

  assert.equal(typeof service.readStateFromTables, 'function');
  assert.equal(typeof service.writeStateToTables, 'function');
  assert.equal(typeof service.saveLegacyState, 'function');
  assert.equal(typeof service.cleanupNotificacionesPorSeguimiento, 'function');
  assert.equal(typeof service.calculateQuoteTotals, 'function');
  assert.equal(typeof service.isEventUnchanged, 'function');
  assert.equal(typeof service.sanitizeForLog, 'function');
  assert.equal(typeof controller.getState, 'function');
  assert.equal(typeof controller.putState, 'function');
  assert.equal(typeof cronService.startDailyLeadsSyncCron, 'function');
  assert.ok(stateRoutes.default);
  assert.ok(infraRoutes.default);

  // Helpers puros de legacyStateService
  assert.equal(service.parseQuoteCodeNumber('COT-042'), 42);
  assert.equal(service.formatQuoteCode(7), 'COT-007');
  const totals = service.calculateQuoteTotals({
    items: [{ qty: 10, price: 100 }],
    discountType: 'PERCENT',
    discountValue: 10,
    tipType: 'PERCENT',
    tipValue: 10,
  });
  assert.equal(totals.subtotal, 1000);
  assert.equal(totals.discountAmount, 100);
  assert.equal(totals.tipAmount, 90);
  assert.equal(totals.total, 990);

  // Schema Zod para PUT /api/state
  assert.equal(validators.putLegacyStateSchema.safeParse({ state: { events: [] } }).success, true);
  assert.equal(validators.putLegacyStateSchema.safeParse({ state: [] }).success, false);
  assert.equal(validators.putLegacyStateSchema.safeParse({}).success, false);

  const stateRoutesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'routes', 'legacyStateRoutes.js'), 'utf8');
  assert.ok(stateRoutesCode.includes('router.use(authenticate)'), 'legacyStateRoutes debe proteger /api/state con authenticate');

  const appRoutesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'app_routes.js'), 'utf8');
  assert.ok(appRoutesCode.includes("router.use('/state', legacyStateRouter)"), 'app_routes.js debe montar legacyStateRouter en /state');

  const serverCode = fs.readFileSync(path.join(projectRoot, 'server.cjs'), 'utf8');
  const serverLines = serverCode.split(/\r?\n/).length;
  assert.ok(serverLines < 250, `server.cjs debe ser un entrypoint delgado (<250 líneas), actual: ${serverLines}`);
  assert.ok(!serverCode.includes('require("mariadb")'), 'server.cjs ya no debe crear pool duplicado de mariadb');
  assert.ok(!serverCode.includes('function authenticateJWT'), 'server.cjs ya no debe duplicar authenticateJWT');
  assert.ok(!serverCode.includes('app.get("/api/state"'), 'server.cjs no debe registrar GET /api/state inline');
  assert.ok(!serverCode.includes('app.put("/api/state"'), 'server.cjs no debe registrar PUT /api/state inline');
  assert.ok(serverCode.includes('app.use("/api", apiRouter)'), 'server.cjs debe montar app_routes.js en /api');
  assert.ok(serverCode.includes('app.use("/", infraRouter)'), 'server.cjs debe montar infraRoutes.js en /');
});

test('Ola 4.1 (informes): separación en 4 capas (routes/validators/controller delgado/service transaccional)', async () => {
  const validators = await import('../backend/src/validators/informeValidators.js');
  const service = await import('../backend/src/services/informeService.js');
  const controller = await import('../backend/src/controllers/informeController.js');
  const routes = await import('../backend/src/routes/informeRoutes.js');

  assert.equal(typeof service.toIsoDate, 'function');
  assert.equal(typeof service.canUserViewAllVersions, 'function');
  assert.equal(typeof service.applyInformeResolutionsInternal, 'function');
  assert.equal(controller.applyInformeResolutionsInternal, service.applyInformeResolutionsInternal);
  assert.equal(controller.updateDiaMenuItemNotas, controller.updateDiaMenuItem);
  assert.ok(routes.default);

  // Helpers puros
  assert.equal(service.toIsoDate('2026-09-24T12:00:00Z'), '2026-09-24');
  assert.equal(service.canUserViewAllVersions({ rol: 'Admin' }), true);
  assert.equal(service.canUserViewAllVersions({ rol: 'Cocina' }), false);

  // Schemas Zod
  assert.equal(validators.createInformeSchema.safeParse({ id_ocupacion: 'evt_1' }).success, true);
  assert.equal(validators.createInformeSchema.safeParse({ id_ocupacion: '' }).success, false);
  assert.equal(validators.saveDiaMenuDetalleSchema.safeParse({ items: [] }).success, true);
  assert.equal(validators.saveDiaMenuDetalleSchema.safeParse({ items: 'bad' }).success, false);
  assert.equal(validators.updateDiaMenuItemSchema.safeParse({ notas: 'Sin cebolla' }).success, true);
  assert.equal(validators.updateDiaMenuItemSchema.safeParse({}).success, false);
  assert.equal(validators.reassignSlotSchema.safeParse({ targetSlotId: 'evt_2' }).success, true);
  assert.equal(validators.reassignSlotSchema.safeParse({}).success, false);

  const ctrlCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'controllers', 'informeController.js'), 'utf8');
  assert.ok(!ctrlCode.includes("from '../config/db.js'"), 'informeController ya no debe importar pool directamente');
  assert.ok(ctrlCode.split(/\r?\n/).length < 220, 'informeController debe permanecer delgado (<220 líneas)');
});

test('Ola 4.2 (posiblesVentas): 4 capas ESM, derivación de estado, Zod y cronService desacoplado', async () => {
  const validators = await import('../backend/src/validators/posiblesVentasValidators.js');
  const service = await import('../backend/src/services/posiblesVentasService.js');
  const controller = await import('../backend/src/controllers/posiblesVentasController.js');
  const routes = await import('../backend/src/routes/posiblesVentasRoutes.js');

  assert.equal(typeof service.computeEstado, 'function');
  assert.equal(typeof service.syncAllEstados, 'function');
  assert.equal(controller.syncAllEstados, service.syncAllEstados);
  assert.ok(routes.default);

  // Reglas puras de estado derivado
  assert.equal(service.computeEstado({ evento_id: 'evt_1', fecha_evento: '2099-01-01' }, { linked_estatus: 4 }), 'ganada');
  assert.equal(service.computeEstado({ evento_id: 'evt_1', fecha_evento: '2099-01-01' }, { linked_estatus: 'Confirmado' }), 'ganada');
  assert.equal(service.computeEstado({ evento_id: 'evt_1', fecha_evento: '2099-01-01' }, { linked_estatus: 7 }), 'en_proceso');
  assert.equal(service.computeEstado({ evento_id: 'evt_1', fecha_evento: '2099-01-01' }, { linked_estatus: 'Cancelado' }), 'perdida');
  assert.equal(service.computeEstado({ evento_id: 'evt_1', fecha_evento: '2099-01-01' }, null), 'perdida');
  assert.equal(service.computeEstado({ evento_id: null, fecha_evento: '2099-01-01' }, null), 'pendiente');
  assert.equal(service.computeEstado({ evento_id: null, fecha_evento: '2020-01-01' }, null), 'perdida');

  // Schemas Zod
  assert.equal(validators.createPosibleVentaSchema.safeParse({ nombreCliente: 'Hotel X' }).success, true);
  assert.equal(validators.createPosibleVentaSchema.safeParse({ nombreCliente: '' }).success, false);
  assert.equal(validators.updatePosibleVentaSchema.safeParse({ notas: 'Llamar mañana' }).success, true);
  assert.equal(validators.updatePosibleVentaSchema.safeParse({ estado: 'ganada' }).success, false);
  assert.equal(validators.mensajeVendedorSchema.safeParse({ mensaje: 'Dar seguimiento hoy' }).success, true);
  assert.equal(validators.mensajeVendedorSchema.safeParse({ mensaje: '' }).success, false);
  assert.equal(validators.mensajeVendedorSchema.safeParse({ mensaje: 'x'.repeat(501) }).success, false);

  const ctrlCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'controllers', 'posiblesVentasController.js'), 'utf8');
  assert.ok(!ctrlCode.includes("from '../config/db.js'"), 'posiblesVentasController ya no debe importar pool directamente');
  assert.ok(ctrlCode.split(/\r?\n/).length < 150, 'posiblesVentasController debe permanecer delgado (<150 líneas)');

  const cronCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'services', 'cronService.js'), 'utf8');
  assert.ok(cronCode.includes("from './posiblesVentasService.js'"), 'cronService debe importar syncAllEstados desde posiblesVentasService.js');
});

test('Ola 4.3 (habitaciones): 4 capas ESM, validación Zod, integridad 409 en catálogos y controlador delgado', async () => {
  const validators = await import('../backend/src/validators/habitacionesValidators.js');
  const service = await import('../backend/src/services/habitacionesService.js');
  const controller = await import('../backend/src/controllers/habitacionesController.js');
  const routes = await import('../backend/src/routes/habitacionesRoutes.js');

  assert.equal(typeof service.calculateNoches, 'function');
  assert.equal(typeof service.processPromotionImageUpload, 'function');
  assert.equal(typeof service.deleteCatalogoItem, 'function');
  assert.equal(typeof controller.createHabitacion, 'function');
  assert.ok(routes.default);

  // Helpers puros
  assert.equal(service.calculateNoches('2026-08-10', '2026-08-13'), 3);
  assert.equal(service.calculateNoches('2026-08-10', '2026-08-10'), 1);
  const uploaded = service.processPromotionImageUpload(null, { dataUrl: 'data:image/png;base64,AA==' });
  assert.equal(uploaded.url, 'data:image/png;base64,AA==');

  // Schemas Zod
  assert.equal(
    validators.createHabitacionSchema.safeParse({
      nombre_huesped: 'Carlos Ruiz',
      fecha_check_in: '2026-08-10',
      fecha_check_out: '2026-08-12',
      no_folio: 'F-100',
      vendedor_nombre: 'Ana',
      medio_contacto_nombre: 'WhatsApp',
      tipo_cliente_nombre: 'Corporativo',
      forma_pago_nombre: 'Tarjeta',
      modulo: 'Torre A',
    }).success,
    true
  );
  assert.equal(validators.createHabitacionSchema.safeParse({ nombre_huesped: 'Incompleto' }).success, false);
  assert.equal(validators.createCatalogoItemSchema.safeParse({ nombre: 'Suite' }).success, true);
  assert.equal(validators.createCatalogoItemSchema.safeParse({ nombre: '' }).success, false);
  assert.equal(validators.updateMetasSchema.safeParse({ mes: '2026-08', globalMonto: 50000 }).success, true);
  assert.equal(validators.updateMetasSchema.safeParse({ globalMonto: 50000 }).success, false);

  const svcCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'services', 'habitacionesService.js'), 'utf8');
  assert.ok(svcCode.includes('createHttpError(\n      409,') || svcCode.includes('409,'), 'deleteCatalogoItem debe retornar 409 cuando usageCount > 0');

  const ctrlCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'controllers', 'habitacionesController.js'), 'utf8');
  assert.ok(!ctrlCode.includes("from '../config/db.js'"), 'habitacionesController ya no debe importar pool directamente');
  assert.ok(ctrlCode.split(/\r?\n/).length < 220, 'habitacionesController debe permanecer delgado (<220 líneas)');
});

test('Ola 4.4 (events): 4 capas ESM, validación Zod, cálculo financiero de cotizaciones y controlador delgado', async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret';
  const validators = await import('../backend/src/validators/eventsValidators.js');
  const quoteService = await import('../backend/src/services/eventsQuoteService.js');
  const service = await import('../backend/src/services/eventsService.js');
  const controller = await import('../backend/src/controllers/eventsController.js');
  const routes = await import('../backend/src/routes/events.js');

  assert.equal(typeof quoteService.computeQuoteFinancialTotals, 'function');
  assert.equal(typeof quoteService.saveEventQuote, 'function');
  assert.equal(service.saveEventQuote, quoteService.saveEventQuote);
  assert.equal(typeof service.evaluateSlotsConflictsAgainstDb, 'function');
  assert.equal(typeof service.updateEvent, 'function');
  assert.equal(typeof controller.updateEvent, 'function');
  assert.equal(typeof controller.updateEventQuote, 'function');
  assert.ok(routes.default);

  // Helpers puros de fechas/horarios y finanzas
  assert.equal(service.toIsoDate('2026-11-27T14:00:00Z'), '2026-11-27');
  assert.equal(service.toHHmmStr('8:30:00'), '08:30');
  assert.equal(service.clockRangesOverlap('08:00', '12:00', '11:00', '14:00'), true);
  assert.equal(service.clockRangesOverlap('08:00', '12:00', '12:00', '14:00'), false);
  assert.equal(service.isoDatesOverlap('2026-11-27', '2026-11-28', '2026-11-28', '2026-11-29'), true);
  assert.equal(service.stripSlotSuffix('evt_123_s2_999'), 'evt_123');
  assert.equal(service.isSalonConflictDisabled('Jardín Central', ['jardín central']), true);

  const totals = quoteService.computeQuoteFinancialTotals({
    items: [{ qty: 100, price: 100 }],
    discountType: 'PERCENT',
    discountValue: 10,
    tipType: 'PERCENT',
    tipValue: 10,
    version: 2,
  });
  assert.equal(totals.subtotal, 10000);
  assert.equal(totals.discountAmount, 1000);
  assert.equal(totals.netSubtotal, 9000);
  assert.equal(totals.tipAmount, 900);
  assert.equal(totals.total, 9900);
  assert.equal(totals.currentVersion, 2);

  // Schemas Zod
  assert.equal(validators.updateEventStatusSchema.safeParse({ estatus: 4 }).success, true);
  assert.equal(validators.updateEventStatusSchema.safeParse({ estatus: 99 }).success, false);
  assert.equal(validators.updateEventStatusSchema.safeParse({ status: 'Confirmado' }).success, true);
  assert.equal(validators.updateEventStatusSchema.safeParse({ status: 'EstadoInventado' }).success, false);
  assert.equal(validators.updateEventStatusSchema.safeParse({}).success, false);
  assert.equal(validators.updateEventQuoteSchema.safeParse({ quote: { items: [] } }).success, true);
  assert.equal(validators.updateEventQuoteSchema.safeParse({ quote: null }).success, false);
  assert.equal(validators.createEventHistorySchema.safeParse({ change: 'Actualizó PAX' }).success, true);
  assert.equal(validators.createEventHistorySchema.safeParse({ change: '   ' }).success, false);
  assert.equal(validators.saveEventChecklistSchema.safeParse({ checklist: { ok: true } }).success, true);
  assert.equal(validators.saveEventChecklistSchema.safeParse({}).success, false);

  const svcCode = readEventsBackendBundle();
  assert.ok(/from ['"]\.\.?\/informeService\.js['"]/.test(svcCode), 'eventsService debe importar applyInformeResolutionsInternal desde informeService.js');

  const ctrlCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'controllers', 'eventsController.js'), 'utf8');
  assert.ok(!ctrlCode.includes("from '../config/db.js'"), 'eventsController ya no debe importar pool directamente');
  assert.ok(ctrlCode.split(/\r?\n/).length < 340, 'eventsController debe permanecer delgado (<340 líneas para 20 handlers)');
});

test('Ola 5 (tareasSemanales, catalog, colaboracion, platillo): 4 capas ESM, validación Zod, helpers compartidos y controladores delgados', async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret';
  const tsVal = await import('../backend/src/validators/tareasSemanalesValidators.js');
  const tsSvc = await import('../backend/src/services/tareasSemanalesService.js');
  const tsRoutes = await import('../backend/src/routes/tareasSemanalesRoutes.js');
  const catVal = await import('../backend/src/validators/catalogValidators.js');
  const catSvc = await import('../backend/src/services/catalogService.js');
  const catRoutes = await import('../backend/src/routes/catalogRoutes.js');
  const colVal = await import('../backend/src/validators/colaboracionValidators.js');
  const colSvc = await import('../backend/src/services/colaboracionService.js');
  const colRoutes = await import('../backend/src/routes/colaboracionRoutes.js');
  const plVal = await import('../backend/src/validators/platilloValidators.js');
  const plSvc = await import('../backend/src/services/platilloService.js');
  const plRoutes = await import('../backend/src/routes/platilloRoutes.js');

  assert.ok(tsRoutes.default && catRoutes.default && colRoutes.default && plRoutes.default);
  assert.equal(typeof plSvc.createPlatillo, 'function');

  // Helpers puros de Ola 5
  assert.equal(tsSvc.normalizePrioridad('URGENTE'), 'urgente');
  assert.equal(tsSvc.normalizePrioridad('otra'), 'normal');
  const merged = tsSvc.mergeTareasList(
    [{ id: 2, fecha_tarea: '2026-11-28', contenido: 'A', id_ocupacion: '1' }],
    [
      { id: 1, fecha_tarea: '2026-11-28', contenido: 'A', id_ocupacion: '1', _source: 'evento' },
      { id: 3, fecha_tarea: '2026-11-27', contenido: 'B', id_ocupacion: '2', _source: 'evento' },
    ]
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0].contenido, 'B');

  assert.equal(catSvc.normalizeTipo('Proteínas'), 'proteina');
  assert.equal(catSvc.normalizeTipo('guarniciones'), 'guarnición');
  assert.equal(catSvc.normalizeTipo('desconocido'), 'entradas');

  assert.deepEqual(colSvc.parseMentionIds('1, 2, 3'), ['1', '2', '3']);
  assert.deepEqual(colSvc.parseMentionIds([4, '5']), ['4', '5']);
  const tree = colSvc.buildCommentTree([
    { id: 1, parent_id: null, contenido: 'Raíz' },
    { id: 2, parent_id: 1, contenido: 'Respuesta' },
  ]);
  assert.equal(tree.length, 1);
  assert.equal(tree[0].respuestas.length, 1);

  const reacted = colSvc.toggleReactionMap({}, 'like', 'u1');
  assert.deepEqual(reacted.like, ['u1']);
  const unreacted = colSvc.toggleReactionMap(reacted, 'like', 'u1');
  assert.equal(unreacted.like, undefined);

  // Schemas Zod de Ola 5
  assert.equal(tsVal.createTareaSchema.safeParse({ usuario_id: 'u1', contenido: 'Revisar salón' }).success, true);
  assert.equal(tsVal.createTareaSchema.safeParse({ usuario_id: 'u1', contenido: '' }).success, false);
  assert.equal(catVal.createIngredienteSchema.safeParse({ nombre: 'Pollo' }).success, true);
  assert.equal(catVal.createIngredienteSchema.safeParse({ nombre: '' }).success, false);
  assert.equal(colVal.toggleReaccionSchema.safeParse({ reaccion: 'ok' }).success, true);
  assert.equal(colVal.toggleReaccionSchema.safeParse({ reaccion: '' }).success, false);
  assert.equal(plVal.createPlatilloSchema.safeParse({ nombre_platillo: 'Lomo relleno' }).success, true);
  assert.equal(plVal.createPlatilloSchema.safeParse({ nombre_platillo: '  ' }).success, false);

  // Todos los controladores de Ola 5 son delgados (<230 líneas) y sin pool directo
  for (const ctrlFile of [
    'tareasSemanalesController.js',
    'catalogController.js',
    'colaboracionController.js',
    'platilloController.js',
  ]) {
    const code = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'controllers', ctrlFile), 'utf8');
    assert.ok(!code.includes("from '../config/db.js'"), `${ctrlFile} ya no debe importar pool directamente`);
    assert.ok(code.split(/\r?\n/).length < 230, `${ctrlFile} debe permanecer delgado (<230 líneas)`);
  }

  // platilloService reutiliza normalizeTipo desde catalogService sin duplicarlo
  const plSvcCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'services', 'platilloService.js'), 'utf8');
  assert.ok(plSvcCode.includes("from './catalogService.js'"), 'platilloService debe reutilizar normalizeTipo desde catalogService.js');

  // colaboracionRoutes comparte prefijo /informes con informeRoutes (optionalAuthenticate): debe aplicar authenticate por ruta
  const colRoutesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'routes', 'colaboracionRoutes.js'), 'utf8');
  assert.ok(!/^\s*router\.use\(authenticate\)/m.test(colRoutesCode), 'colaboracionRoutes no debe usar router.use(authenticate) para no bloquear optionalAuthenticate de informeRoutes');

  // catalogService.deleteIngrediente debe borrar menu_items y platillo_componentes ANTES de cat_opciones_ingrediente (FK)
  const catSvcCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'services', 'catalogService.js'), 'utf8');
  const idxMenuItemsDel = catSvcCode.indexOf('DELETE FROM menu_items WHERE ingrediente_id = ?');
  const idxPlatCompDel = catSvcCode.indexOf('DELETE FROM platillo_componentes WHERE ingrediente_id = ?');
  const idxOpcionesDel = catSvcCode.indexOf('DELETE FROM cat_opciones_ingrediente WHERE ingrediente_id = ?');
  assert.ok(idxMenuItemsDel > -1 && idxPlatCompDel > -1 && idxOpcionesDel > -1);
  assert.ok(idxMenuItemsDel < idxOpcionesDel && idxPlatCompDel < idxOpcionesDel, 'deleteIngrediente debe borrar hijas antes de cat_opciones_ingrediente');
});

