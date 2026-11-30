import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('Seguridad: Rutas de imágenes prohíben archivos SVG para evitar Stored XSS', () => {
  const fileContent = fs.readFileSync(path.resolve('backend/src/routes/imagenesRoutes.js'), 'utf-8');
  assert.ok(!fileContent.includes('svg|') && !fileContent.includes('.svg'), 'imagenesRoutes.js no debe permitir extensiones .svg en el regex de subida');
  assert.ok(fileContent.includes('jpg|jpeg|png|gif|webp|bmp'), 'imagenesRoutes.js debe permitir formatos de imagen seguros');
});

test('Seguridad: Routers backend (events, catalogs, platillos, tareas) aplican autenticación obligatoria', () => {
  const routesToTest = [
    'backend/src/routes/events.js',
    'backend/src/routes/catalogRoutes.js',
    'backend/src/routes/platilloRoutes.js',
    'backend/src/routes/tareasRoutes.js',
    'backend/src/routes/tareasSemanalesRoutes.js'
  ];

  for (const relPath of routesToTest) {
    const content = fs.readFileSync(path.resolve(relPath), 'utf-8');
    assert.ok(
      content.includes('router.use(authenticate)'),
      `${relPath} debe montar router.use(authenticate) como middleware global`
    );
  }
});

test('Seguridad: Rutas de administración de usuarios exigen rol Admin', () => {
  const userRoutesContent = fs.readFileSync(path.resolve('backend/src/routes/userRoutes.js'), 'utf-8');
  assert.ok(userRoutesContent.includes("authorizeRoles('Admin')"), 'userRoutes.js debe proteger rutas sensibles con authorizeRoles(Admin)');
  assert.ok(userRoutesContent.includes("router.post(") && userRoutesContent.includes("router.delete("), 'userRoutes.js debe proteger POST y DELETE de usuarios');
  assert.ok(userRoutesContent.includes("'/:id/toggle-active'"), 'userRoutes.js debe exponer toggle-active protegido');
});

test('Seguridad: Endpoints críticos de estado y empresas están protegidos con JWT', () => {
  const stateRoutesContent = fs.readFileSync(path.resolve('backend/src/routes/legacyStateRoutes.js'), 'utf-8');
  const companiesRoutesContent = fs.readFileSync(path.resolve('backend/src/routes/companiesRoutes.js'), 'utf-8');
  const advancesRoutesContent = fs.readFileSync(path.resolve('backend/src/routes/advancesRoutes.js'), 'utf-8');

  assert.ok(stateRoutesContent.includes('router.use(authenticate)'), 'legacyStateRoutes.js debe proteger /api/state con authenticate');
  assert.ok(companiesRoutesContent.includes('router.use(authenticate)') && companiesRoutesContent.includes("authorizeRoles('admin')"), 'companiesRoutes.js debe proteger empresas con JWT y DELETE con admin');
  assert.ok(advancesRoutesContent.includes('advancesRouter.use(authenticate)') && advancesRoutesContent.includes("'/:id/evidencia'"), 'advancesRoutes.js debe proteger evidencia con authenticate');
});

test('Seguridad: Renderizado de impresión aplica Content Security Policy estricto y permite impresión', () => {
  const sysRoutesContent = fs.readFileSync(path.resolve('backend/src/routes/systemRoutes.js'), 'utf-8');
  const sysCtrlContent = fs.readFileSync(path.resolve('backend/src/controllers/systemController.js'), 'utf-8');
  assert.ok(sysRoutesContent.includes("router.post('/print/prepare', authenticate"), 'systemRoutes.js debe proteger POST /api/print/prepare');
  assert.ok(sysCtrlContent.includes('Content-Security-Policy'), 'systemController.js debe emitir Content-Security-Policy en render/:id');
  assert.ok(sysCtrlContent.includes("default-src 'none'"), 'CSP debe bloquear default-src con none');
  assert.ok(sysCtrlContent.includes("script-src 'unsafe-inline'"), 'CSP debe permitir scripts para ejecutar window.print()');

  const printDir = path.resolve('src/utils/print');
  const printUtilsContent = fs.readFileSync(path.resolve('src/utils/printUtils.js'), 'utf-8') + '\n' +
    fs.readdirSync(printDir).map(f => fs.readFileSync(path.join(printDir, f), 'utf-8')).join('\n');
  assert.ok(printUtilsContent.includes('class="print-toolbar-sticky"'), 'printUtils.js debe incluir la barra superior sticky de impresión');
  assert.ok(printUtilsContent.includes('id="btnPrintTop"'), 'printUtils.js debe incluir el botón superior de imprimir');
  assert.ok(printUtilsContent.includes('id="btnPrintBottom"'), 'printUtils.js debe incluir el botón inferior de imprimir');
  assert.ok(printUtilsContent.includes('window.print()'), 'printUtils.js debe invocar window.print');
  assert.ok(printUtilsContent.includes('.print-toolbar-sticky, .actions{ display:none !important; }'), 'printUtils.js debe ocultar controles al imprimir');
  assert.ok(printUtilsContent.includes('URL.createObjectURL(blob)'), 'printUtils.js debe generar Blob URL autónomo en el navegador');
  assert.ok(printUtilsContent.includes('reader.readAsDataURL'), 'printUtils.js debe incrustar encabezado como Data URL');
  assert.ok(printUtilsContent.includes('<base href='), 'printUtils.js debe definir base href para resolución segura de recursos');
});

test('Seguridad: Autenticación Firebase en backend valida idToken criptográficamente', () => {
  const authSvcContent = fs.readFileSync(path.resolve('backend/src/services/authService.js'), 'utf-8');
  assert.ok(authSvcContent.includes('verifyFirebaseIdToken'), 'authService.js debe llamar a verifyFirebaseIdToken en authenticateFirebaseUser');
  assert.ok(authSvcContent.includes('const uid = decodedFirebase?.sub;'), 'authService.js debe extraer el uid desde el token firmado y verificado');
});

test('Seguridad: Login local cuenta con protección de rate limiting contra fuerza bruta', () => {
  const authSvcContent = fs.readFileSync(path.resolve('backend/src/services/authService.js'), 'utf-8');
  assert.ok(authSvcContent.includes('checkLoginRateLimit'), 'authService.js debe invocar checkLoginRateLimit en login');
  assert.ok(authSvcContent.includes('resetLoginRateLimit'), 'authService.js debe invocar resetLoginRateLimit tras éxito');
});

test('Seguridad Fase S1: No hay secretos hardcodeados en frontend, CORS restringe orígenes, createUser no devuelve password y detalle de menú requiere auth', () => {
  const appCode = fs.readFileSync(path.resolve('src/App.jsx'), 'utf-8');
  const maintPageCode = fs.readFileSync(path.resolve('src/components/MaintenancePage.jsx'), 'utf-8');
  const resUtilsCode = fs.readFileSync(path.resolve('src/modules/calendar/components/reservationForm/reservationFormUtils.js'), 'utf-8');

  for (const [label, code] of [['App.jsx', appCode], ['MaintenancePage.jsx', maintPageCode], ['reservationFormUtils.js', resUtilsCode]]) {
    assert.ok(!code.includes('JDL-ADMIN-2026'), `${label} no debe contener el código administrador en el bundle`);
  }

  const serverCode = fs.readFileSync(path.resolve('server.cjs'), 'utf-8');
  assert.ok(serverCode.includes('function isAllowedOrigin('), 'server.cjs debe definir allowlist CORS con isAllowedOrigin');
  assert.ok(!serverCode.includes('res.setHeader("Access-Control-Allow-Origin", "*")'), 'server.cjs no debe responder Access-Control-Allow-Origin: *');

  const userSvcCode = fs.readFileSync(path.resolve('backend/src/services/userService.js'), 'utf-8');
  assert.ok(userSvcCode.includes('delete safeUserPayload.password') && !userSvcCode.includes('user: { ...u, id }'), 'createUser no debe devolver password en la respuesta');

  const informeRoutesCode = fs.readFileSync(path.resolve('backend/src/routes/informeRoutes.js'), 'utf-8');
  assert.ok(
    informeRoutesCode.includes("router.get('/dias/:dia_id/detalle', authenticate, informeController.getDiaMenuDetalle)"),
    'GET /api/informes/dias/:dia_id/detalle debe exigir authenticate'
  );

  const errHandlerCode = fs.readFileSync(path.resolve('backend/src/middlewares/errorHandler.js'), 'utf-8');
  assert.ok(errHandlerCode.includes('export function devErrorDetail'), 'errorHandler.js debe exportar devErrorDetail para ocultar detail en producción');
});

test('Seguridad Fase S2: Helmet, rate limiters y validación MIME + magic bytes en imágenes', async () => {
  const serverCode = fs.readFileSync(path.resolve('server.cjs'), 'utf-8');
  assert.ok(serverCode.includes('require("helmet")') && serverCode.includes('app.use(') && serverCode.includes('helmet('), 'server.cjs debe montar helmet con política compatible');

  const sysRoutesCode = fs.readFileSync(path.resolve('backend/src/routes/systemRoutes.js'), 'utf-8');
  assert.ok(sysRoutesCode.includes('maintenanceRateLimiter'), 'systemRoutes.js debe proteger endpoints de mantenimiento con rate limit');

  const authRoutesCode = fs.readFileSync(path.resolve('backend/src/routes/authRoutes.js'), 'utf-8');
  assert.ok(authRoutesCode.includes('authRateLimiter'), 'authRoutes.js debe proteger login y firebase con authRateLimiter');

  const checklistRoutesCode = fs.readFileSync(path.resolve('backend/src/routes/checklistPublicRoutes.js'), 'utf-8');
  assert.ok(checklistRoutesCode.includes('publicChecklistRateLimiter'), 'checklistPublicRoutes.js debe aplicar publicChecklistRateLimiter');

  const imgRoutesCode = fs.readFileSync(path.resolve('backend/src/routes/imagenesRoutes.js'), 'utf-8');
  const habRoutesCode = fs.readFileSync(path.resolve('backend/src/routes/habitacionesRoutes.js'), 'utf-8');
  assert.ok(imgRoutesCode.includes('isAllowedImageMime') && imgRoutesCode.includes('validateUploadedRasterImage'), 'imagenesRoutes.js debe validar MIME y magic bytes');
  assert.ok(habRoutesCode.includes('isAllowedImageMime') && habRoutesCode.includes('validateUploadedRasterImage'), 'habitacionesRoutes.js debe validar MIME y magic bytes');

  const { detectRasterImageMime } = await import('../backend/src/helpers/imageUpload.js');
  assert.equal(detectRasterImageMime(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'image/png');
  assert.equal(detectRasterImageMime(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg');
  assert.equal(detectRasterImageMime(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), null);
});

test('Seguridad Fase S3: Sanitización y escape HTML en frontend contra XSS', async () => {
  const { escapeHtml, sanitizeHtml } = await import('../src/utils/htmlSanitizer.js');
  assert.equal(
    escapeHtml('<script>alert("xss")</script>'),
    '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'
  );
  assert.ok(!sanitizeHtml('<img src=x onerror=alert(1)>').includes('<img'));

  const toastCode = fs.readFileSync(path.resolve('src/utils/toast.jsx'), 'utf-8');
  assert.ok(toastCode.includes('sanitizeHtml(html)'), 'toast.jsx debe sanitizar html antes de dangerouslySetInnerHTML');

  const quoteModalCode = fs.readFileSync(path.resolve('src/modules/calendar/components/QuoteModal.jsx'), 'utf-8');
  assert.ok(quoteModalCode.includes('sanitizeHtml(html)') && !quoteModalCode.includes('onclick="this.parentElement'), 'QuoteModal.jsx debe sanitizar showOverlayAlert y evitar onclick inline');

  const kanbanExportCode = fs.readFileSync(path.resolve('src/modules/informes/pages/kanban/kanbanExport.js'), 'utf-8');
  assert.ok(kanbanExportCode.includes('escapeHtml(ev.Institucion') && kanbanExportCode.includes('escapeHtml(userName)'), 'kanbanExport.js debe escapar campos interpolados antes de renderizar HTML');

  const settingsImportCode = fs.readFileSync(path.resolve('src/modules/settings/SettingsImport.jsx'), 'utf-8');
  assert.ok(settingsImportCode.includes('escHtml(e.row)'), 'SettingsImport.jsx debe escapar e.row además de field y message');
});

test('Seguridad Fase S4: Cero dependencia xlsx en el proyecto y helper ExcelJS normaliza fechas/fórmulas', async () => {
  const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf-8'));
  assert.equal(pkg.dependencies?.xlsx, undefined, 'xlsx debe estar desinstalado de package.json');

  const { extractExcelCellText, readExcelSheetsAsMatrices } = await import('../src/utils/excelUtils.js');
  assert.equal(extractExcelCellText(new Date('2026-05-10T00:00:00.000Z')), '2026-05-10');
  assert.equal(extractExcelCellText({ richText: [{ text: 'Hotel ' }, { text: 'JDL' }] }), 'Hotel JDL');
  assert.equal(extractExcelCellText({ formula: '1+1', result: 2 }), '2');
  assert.equal(extractExcelCellText({ text: 'ver', hyperlink: 'https://ejemplo.com' }), 'ver');

  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Eventos');
  ws.addRow(['nombre_cliente', 'fecha_evento']);
  ws.addRow(['Empresa Prueba', new Date('2026-06-15T00:00:00.000Z')]);
  const buf = await wb.xlsx.writeBuffer();
  const matrices = await readExcelSheetsAsMatrices(buf);
  assert.equal(matrices.length, 1);
  assert.deepEqual(matrices[0].rows[0], ['nombre_cliente', 'fecha_evento']);
  assert.deepEqual(matrices[0].rows[1], ['Empresa Prueba', '2026-06-15']);
});
