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

  const printUtilsContent = fs.readFileSync(path.resolve('src/utils/printUtils.js'), 'utf-8');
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
