import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const projectRoot = path.resolve(import.meta.dirname, '..');

function readRel(relPath) {
  return fs.readFileSync(path.join(projectRoot, relPath), 'utf8');
}

test('Backend discountAuthService incluye admins + permiso explícito, notificaciones en campana y Web Push', () => {
  const svc = readRel('backend/src/services/discountAuthService.js');

  // 1. Destinatarios incluyen admins activos además de puede_autorizar_descuento = 1
  assert.match(svc, /puede_autorizar_descuento\s*=\s*1\s+OR\s+LOWER\(TRIM\(COALESCE\(rol,\s*''\)\)\)\s*=\s*'admin'/i);

  // 2. Inserta notificación persistente en solicitarAutorizacion y llama enviarNotificacionWebPush al autorizador
  assert.match(svc, /INSERT INTO notificaciones[\s\S]*?'autorizacion_descuento'/);
  assert.match(svc, /enviarNotificacionWebPush\(authId,\s*notifTitulo,\s*notifMensaje,\s*\{[\s\S]*?url:\s*'\/autorizaciones'/);

  // 3. Limpia notificaciones pendientes en responderAutorizacion y cancelarAutorizacion
  const clearMatches = svc.match(/UPDATE notificaciones\s+SET leido = 1\s+WHERE tipo = 'autorizacion_descuento'/g) || [];
  assert.ok(clearMatches.length >= 3, 'Debe limpiar notificaciones pendientes en actualización, cancelación y respuesta');

  // 4. Notificación y Web Push al vendedor apuntan a /reserva/:eventoId
  assert.match(svc, /'autorizacion_respuesta'/);
  assert.match(svc, /url:\s*`\/reserva\/\$\{encodeURIComponent\(responsePayload\.eventoId\)\}`/);
});

test('Backend discountAuthController emite payload consolidado y eventos a sala usuario:<id>', () => {
  const ctrl = readRel('backend/src/controllers/discountAuthController.js');
  assert.match(ctrl, /req\.io\.emit\('discount-auth-request',\s*\{[\s\S]*?autorizadorIds/);
  assert.match(ctrl, /req\.io\.to\(`usuario:\$\{n\.targetUserId\}`\)\.emit\('notificacion:created'/);
  assert.match(ctrl, /req\.io\.to\(`usuario:\$\{uid\}`\)\.emit\('notificacion:updated'\)/);
  assert.match(ctrl, /req\.io\s*\.to\(`usuario:\$\{requesterNotification\.targetUserId\}`\)\s*\.emit\('notificacion:created'/);
});

test('Frontend GlobalSocketHandler, toast, socketService y authService manejan admins, multi-solicitud y reconexión JWT', () => {
  const handler = readRel('src/components/GlobalSocketHandler.jsx');
  assert.match(handler, /const isAuthorizer = curUser\.canAuthorizeDiscount === true \|\| curRole === 'admin'/);
  assert.match(handler, /Array\.isArray\(data\.autorizadorIds\)/);
  assert.match(handler, /solicitudId:\s*data\.solicitudId/);

  const toastCode = readRel('src/utils/toast.jsx');
  assert.match(toastCode, /`discount-request-toast-\$\{solicitudId\}`/);

  const socketSvc = readRel('src/services/socketService.js');
  assert.match(socketSvc, /if\s*\(token !== this\.currentToken\)/);
  assert.match(socketSvc, /auth:session-updated/);
  assert.match(socketSvc, /auth:session-cleared/);

  const authSvc = readRel('src/services/authService.js');
  assert.match(authSvc, /auth:session-updated/);
  assert.match(authSvc, /auth:session-cleared/);
});

test('Sidebar, NotificationBell y SocketContext soportan notificaciones de autorización y cancelación', () => {
  const sidebar = readRel('src/layouts/MainLayout/components/Sidebar.jsx');
  assert.match(sidebar, /tipo === 'autorizacion_descuento'/);
  assert.match(sidebar, /tipo === 'autorizacion_respuesta'/);
  assert.match(sidebar, /navigate\('\/autorizaciones'\)/);
  assert.match(sidebar, /navigate\(n\.idocupacion \? `\/reserva\/\$\{n\.idocupacion\}` : '\/calendar'\)/);
  assert.match(sidebar, /onEvent\('discount-auth-canceled'/);

  const bell = readRel('src/modules/informes/components/NotificationBell.jsx');
  assert.match(bell, /autorizacion_descuento:/);
  assert.match(bell, /autorizacion_respuesta:/);
  assert.match(bell, /navigate\('\/autorizaciones'\)/);

  const sockCtx = readRel('src/modules/informes/context/SocketContext.jsx');
  assert.match(sockCtx, /socket\.on\('notificacion:updated'/);

  const quoteModal = readRel('src/modules/calendar/components/QuoteModal.jsx');
  assert.match(quoteModal, /String\(curUser\?\.role \|\| curUser\?\.rol \|\| ''\)\.trim\(\)\.toLowerCase\(\) === 'admin'/);
});
