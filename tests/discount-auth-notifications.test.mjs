import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = (rel) => fs.readFileSync(path.resolve(rel), 'utf-8');

test('discountAuthService.js implementa helpers resilientes, admins como autorizadores, campana y Web Push', async () => {
  const svcCode = read('backend/src/services/discountAuthService.js');

  assert.ok(svcCode.includes('export function formatDiscountAmountLabel('), 'Debe exportar formatDiscountAmountLabel');
  assert.ok(svcCode.includes('export async function insertNotificationSafe('), 'Debe exportar insertNotificationSafe');
  assert.ok(svcCode.includes('export async function clearPendingAuthNotificationsSafe('), 'Debe exportar clearPendingAuthNotificationsSafe');
  assert.ok(svcCode.includes('export async function ensureEditadoColumnsSafe('), 'Debe exportar ensureEditadoColumnsSafe');
  assert.ok(svcCode.includes('export function isMissingEditColumnError('), 'Debe exportar isMissingEditColumnError');

  assert.ok(
    svcCode.includes("AND (puede_autorizar_descuento = 1 OR LOWER(TRIM(COALESCE(rol, ''))) = 'admin')"),
    'Debe incluir administradores activos como destinatarios de autorización'
  );
  assert.ok(svcCode.includes("tipo: 'autorizacion_descuento'"), 'solicitarAutorizacion debe registrar notificación autorizacion_descuento');
  assert.ok(svcCode.includes("tipo: 'autorizacion_respuesta'"), 'responderAutorizacion debe registrar notificación autorizacion_respuesta');
  assert.ok(svcCode.includes("url: '/autorizaciones'"), 'Push al solicitar debe apuntar a /autorizaciones');
  assert.ok(svcCode.includes("url: '/reserva/' + encodeURIComponent(responsePayload.eventoId)"), 'Push al responder debe apuntar a /reserva/:id');

  // Asegurar que la importación real en Node funcione (necesita JWT_SECRET solo si toca auth.js; db.js no lo exige al importar)
  const svc = await import('../backend/src/services/discountAuthService.js');
  assert.match(svc.formatDiscountAmountLabel('PERCENT', 10, 200), /10% \(Q\s*200\.00\)/);
  assert.match(svc.formatDiscountAmountLabel('AMOUNT', 150, 150), /Q\s*150\.00/);
  assert.equal(svc.isMissingEditColumnError({ code: 'ER_BAD_FIELD_ERROR' }), true);
  assert.equal(svc.isMissingEditColumnError({ message: "Unknown column 'editado' in 'INSERT INTO'" }), true);

  // Simular fallback ENUM -> VARCHAR(60) en insertNotificationSafe
  const queries = [];
  let attempts = 0;
  const mockExec = {
    async query(sql, params) {
      queries.push({ sql, params });
      if (sql.startsWith('INSERT INTO notificaciones')) {
        attempts += 1;
        if (attempts === 1) {
          const err = new Error("Data truncated for column 'tipo'");
          err.code = 'WARN_DATA_TRUNCATED';
          throw err;
        }
        return [{ insertId: 77 }];
      }
      return [[]];
    },
  };
  const created = await svc.insertNotificationSafe(mockExec, {
    usuarioId: 'u-admin',
    tipo: 'autorizacion_descuento',
    titulo: 'Nueva Solicitud',
    mensaje: 'Detalle',
    idocupacion: 'ev-1',
    comentarioId: '12',
  });
  assert.equal(created?.targetUserId, 'u-admin');
  assert.equal(created?.payload?.id, 77);
  assert.equal(created?.payload?.comentario_id, 12);
  assert.ok(queries.some((q) => q.sql.includes('ALTER TABLE notificaciones MODIFY COLUMN tipo VARCHAR(60)')));

  // Simular clearPendingAuthNotificationsSafe
  const clearedExec = {
    async query(sql) {
      if (sql.startsWith('SELECT DISTINCT usuario_id')) return [[{ usuario_id: 'admin1' }, { usuario_id: 'auth2' }]];
      return [{ affectedRows: 2 }];
    },
  };
  const cleared = await svc.clearPendingAuthNotificationsSafe(clearedExec, 12, 'ev-1');
  assert.deepEqual(cleared, ['admin1', 'auth2']);
});

test('discountAuthController.js emite eventos Socket.IO unificados y notificacion:created / notificacion:updated', () => {
  const ctrlCode = read('backend/src/controllers/discountAuthController.js');

  assert.ok(ctrlCode.includes('autorizadorIds: result.autorizadorIds'), 'solicitar debe emitir autorizadorIds en un solo evento');
  assert.ok(!ctrlCode.includes('for (const auth of result.autorizadores)'), 'solicitar no debe emitir N veces discount-auth-request en un loop');
  assert.ok(ctrlCode.includes("emit('notificacion:created'"), 'Debe emitir notificacion:created a la sala usuario:${id}');
  assert.ok(ctrlCode.includes("emit('notificacion:updated')"), 'cancelar y responder deben emitir notificacion:updated a clearedUserIds');
});

test('socketService.js y authService.js reconectan Socket.IO al cambiar o limpiar sesión JWT', () => {
  const sockCode = read('src/services/socketService.js');
  const authCode = read('src/services/authService.js');

  assert.ok(sockCode.includes('this.currentToken = null;'), 'socketService debe rastrear currentToken');
  assert.ok(sockCode.includes("window.addEventListener('auth:session-updated'"), 'socketService debe reconectar en auth:session-updated');
  assert.ok(sockCode.includes("window.addEventListener('auth:session-cleared'"), 'socketService debe desconectar en auth:session-cleared');
  assert.ok(sockCode.includes('token !== this.currentToken'), 'connect() debe reconectar si cambia el JWT');

  assert.ok(authCode.includes("new CustomEvent('auth:session-updated')"), 'authService.saveSession debe despachar auth:session-updated');
  assert.ok(authCode.includes("new CustomEvent('auth:session-cleared')"), 'authService.clearSession debe despachar auth:session-cleared');
});

test('toast.jsx y GlobalSocketHandler.jsx evitan colisión de toasts y notifican a admins aunque el switch sea 0', () => {
  const toastCode = read('src/utils/toast.jsx');
  const handlerCode = read('src/components/GlobalSocketHandler.jsx');

  assert.ok(toastCode.includes('discount-request-toast-${solicitudId}'), 'toastDiscountRequest debe usar ID dinámico por solicitud');
  assert.ok(toastCode.includes('editado = false') && toastCode.includes('solicitanteName'), 'toastDiscountRequest debe soportar editado y solicitanteName');

  assert.ok(handlerCode.includes("=== 'admin'"), 'GlobalSocketHandler debe incluir administradores además de canAuthorizeDiscount');
  assert.ok(handlerCode.includes('Array.isArray(data.autorizadorIds)'), 'GlobalSocketHandler debe soportar array autorizadorIds');
  assert.ok(handlerCode.includes('String(data.solicitanteId') && handlerCode.includes('solicitudId: data.solicitudId'), 'GlobalSocketHandler debe excluir al solicitante y propagar solicitudId/editado');
});

test('SocketContext, Sidebar, NotificationBell y QuoteModal soportan notificaciones y navegación de autorizaciones', () => {
  const ctxCode = read('src/modules/informes/context/SocketContext.jsx');
  const sidebarCode = read('src/layouts/MainLayout/components/Sidebar.jsx');
  const bellCode = read('src/modules/informes/components/NotificationBell.jsx');
  const quoteCode = read('src/modules/calendar/components/QuoteModal.jsx');

  assert.ok(ctxCode.includes("socket.on('notificacion:updated'"), 'SocketContext debe reemitir notificacion:updated');

  assert.ok(sidebarCode.includes("tipo === 'autorizacion_descuento'") && sidebarCode.includes("tipo === 'autorizacion_respuesta'"), 'Sidebar debe tener íconos y rutas para autorizaciones');
  assert.ok(sidebarCode.includes("onEvent('discount-auth-canceled'"), 'Sidebar debe refrescar conteo en discount-auth-canceled');
  assert.ok(sidebarCode.includes("navigate('/autorizaciones')") && sidebarCode.includes('navigate(n.idocupacion ? `/reserva/${n.idocupacion}`'), 'Sidebar debe navegar a /autorizaciones y /reserva/:id');

  assert.ok(bellCode.includes('autorizacion_descuento:') && bellCode.includes('autorizacion_respuesta:'), 'NotificationBell TYPE_CONFIG debe registrar ambos tipos');
  assert.ok(bellCode.includes("navigate('/autorizaciones')") && bellCode.includes('navigate(n.idocupacion ? `/reserva/${n.idocupacion}`'), 'NotificationBell debe navegar a /autorizaciones y /reserva/:id');

  assert.ok(quoteCode.includes("String(curUser?.role || curUser?.rol || '').trim().toLowerCase() === 'admin'"), 'QuoteModal debe normalizar rol admin para auto-autorización');

  const authCtrlCode = read('src/modules/calendar/components/quoteModal/QuoteDiscountAuthControl.jsx');
  assert.ok(authCtrlCode.includes("String(curUser?.role || curUser?.rol || '').trim().toLowerCase() === 'admin'"), 'QuoteDiscountAuthControl debe normalizar rol admin');
  assert.ok(authCtrlCode.includes('Descuento autorizado automáticamente por tu perfil'), 'QuoteDiscountAuthControl debe indicar visualmente cuando un admin/autorizador aplica descuento directo');

  const gridCode = read('src/modules/calendar/components/quoteModal/QuoteCatalogAndCartGrid.jsx');
  assert.ok(gridCode.includes("overflowX: 'hidden'") && gridCode.includes("flexDirection: 'column', gap: 6"), 'El panel izquierdo de catálogo debe evitar desbordamiento de botones');
  assert.equal((gridCode.match(/<QuoteDiscountAuthControl/g) || []).length, 2, 'QuoteCatalogAndCartGrid debe mostrar el control de autorización tanto en Resumen como junto a Tipo/Valor Descuento');
});
