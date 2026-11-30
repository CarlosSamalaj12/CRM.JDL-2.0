import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const projectRoot = process.cwd();

test('db/migrations define y registra la migración ensureInformeConflictGuardStructure con tablas y columnas de blindaje', () => {
  const migCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'db', 'migrations', '04_informesAndLeads.js'), 'utf8');
  const indexCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'db', 'migrations', 'index.js'), 'utf8');

  assert.ok(migCode.includes('async function ensureInformeConflictGuardStructure'), 'Debe definir ensureInformeConflictGuardStructure');
  assert.ok(migCode.includes('CREATE TABLE IF NOT EXISTS reserva_salones_fechas'), 'Debe crear tabla reserva_salones_fechas');
  assert.ok(migCode.includes('id_reserva_origen'), 'Debe agregar columna id_reserva_origen en informes_eventos');
  assert.ok(migCode.includes('deleted_at'), 'Debe agregar soporte para deleted_at en informes_eventos');
  assert.ok(migCode.includes('deleted_by'), 'Debe agregar soporte para deleted_by en informes_eventos');
  assert.ok(migCode.includes('slot_detalle_id'), 'Debe agregar slot_detalle_id en informe_dias_detalle');
  assert.ok(migCode.includes('rol_usuario'), 'Debe registrar rol_usuario en informe_historial');

  assert.ok(indexCode.includes("{ name: 'InformeConflictGuardStructure', fn: ensureInformeConflictGuardStructure }"), 'Debe registrarse en MIGRATIONS');
  assert.ok(indexCode.includes("'ensureInformeConflictGuardStructure'"), 'Debe registrarse en CANONICAL_MIGRATIONS');
});

test('informeService.js y informeController.js implementan applyInformeResolutionsInternal y resolveInformeConflicts con reassign, archive y delete', () => {
  const controllerContent = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'controllers', 'informeController.js'), 'utf8');
  const serviceContent = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'services', 'informeService.js'), 'utf8');

  assert.ok(serviceContent.includes('export async function applyInformeResolutionsInternal'), 'Debe exportar applyInformeResolutionsInternal');
  assert.ok(controllerContent.includes('export async function resolveInformeConflicts'), 'Debe exportar resolveInformeConflicts');

  // Acciones
  assert.ok(serviceContent.includes("action === 'reassign'"), 'Debe manejar acción reassign');
  assert.ok(serviceContent.includes("action === 'archive'"), 'Debe manejar acción archive');
  assert.ok(serviceContent.includes("action === 'delete'"), 'Debe manejar acción delete');

  // Archivar: estado = archivado y id_ocupacion = NULL
  assert.ok(serviceContent.includes('estado = "archivado"'), 'Archivar debe marcar estado archivado');
  assert.ok(serviceContent.includes('id_ocupacion = NULL'), 'Archivar debe limpiar id_ocupacion');

  // Eliminar: Soft delete con deleted_at = NOW()
  assert.ok(serviceContent.includes('estado = "eliminado"'), 'Eliminar debe marcar estado eliminado');
  assert.ok(serviceContent.includes('deleted_at = NOW()'), 'Eliminar debe ejecutar soft delete con deleted_at');

  // Auditoría obligatoria
  assert.ok(serviceContent.includes('INSERT INTO informe_historial'), 'Debe registrar cada acción en informe_historial');
  assert.ok(serviceContent.includes('rol_usuario'), 'Debe almacenar el rol del usuario en la auditoría');
});

test('informeRoutes.js registra POST /resolve-conflicts para resolución de conflictos', () => {
  const routesPath = path.join(projectRoot, 'backend', 'src', 'routes', 'informeRoutes.js');
  assert.ok(fs.existsSync(routesPath), 'informeRoutes.js debe existir');
  const content = fs.readFileSync(routesPath, 'utf8');

  assert.ok(content.includes('/resolve-conflicts'), 'Debe registrar ruta /resolve-conflicts');
  assert.ok(content.includes('resolveInformeConflicts'), 'Debe vincular a informeController.resolveInformeConflicts');
});

test('eventsService.js ejecuta blindaje antidesfase retornando HTTP 409 Conflict si hay desfasamiento no resuelto', () => {
  const eventsSvcPath = path.join(projectRoot, 'backend', 'src', 'services', 'eventsService.js');
  const eventsDir = path.join(projectRoot, 'backend', 'src', 'services', 'events');
  assert.ok(fs.existsSync(eventsSvcPath), 'eventsService.js debe existir');
  const content = fs.readFileSync(eventsSvcPath, 'utf8') + '\n' +
    fs.readdirSync(eventsDir).map(f => fs.readFileSync(path.join(eventsDir, f), 'utf8')).join('\n');

  assert.ok(content.includes('applyInformeResolutionsInternal'), 'eventsService debe importar applyInformeResolutionsInternal');
  assert.ok(content.includes('INFORMES_DESYNC_BLOCKED'), 'Debe emitir código INFORMES_DESYNC_BLOCKED ante desfasamiento');
  assert.ok(content.includes('409,'), 'Debe bloquear con HTTP 409 Conflict');
  assert.ok(content.includes('applyInformeResolutionsInternal(conn, baseId, informeResolutions'), 'Debe aplicar resoluciones en la misma transacción atómica');
});

test('eventService.js envía informeResolutions y no silencia errores 409 en el fallback', () => {
  const servicePath = path.join(projectRoot, 'src', 'services', 'eventService.js');
  assert.ok(fs.existsSync(servicePath), 'eventService.js debe existir');
  const content = fs.readFileSync(servicePath, 'utf8');

  assert.ok(content.includes('informeResolutions'), 'eventService debe incluir informeResolutions en el payload de update');
  assert.ok(content.includes('apiErr?.status === 409'), 'eventService debe verificar status 409');
  assert.ok(content.includes('throw apiErr'), 'eventService debe relanzar errores 409 para el guard de la interfaz');
});

test('InformeTransferModal.jsx implementa la UI moderna con Bento cards, SVG minimalistas y Pills Tri-Estado', () => {
  const modalPath = path.join(projectRoot, 'src', 'modules', 'calendar', 'components', 'InformeTransferModal.jsx');
  assert.ok(fs.existsSync(modalPath), 'InformeTransferModal.jsx debe existir');
  const content = fs.readFileSync(modalPath, 'utf8');

  // Pills de acciones tri-estado
  assert.ok(content.includes('Reasignar'), 'Debe incluir opción Reasignar');
  assert.ok(content.includes('Archivar'), 'Debe incluir opción Archivar');
  assert.ok(content.includes('Eliminar'), 'Debe incluir opción Eliminar');

  // Iconos minimalistas SVG (no librerías externas)
  assert.ok(content.includes('IconSwap'), 'Debe incluir IconSwap');
  assert.ok(content.includes('IconArchive'), 'Debe incluir IconArchive');
  assert.ok(content.includes('IconTrash'), 'Debe incluir IconTrash');
  assert.ok(content.includes('IconShieldAlert'), 'Debe incluir IconShieldAlert');

  // Botones y confirmación
  assert.ok(content.includes('Confirmar y Guardar Reserva'), 'Debe incluir botón Confirmar y Guardar Reserva');
  assert.ok(content.includes('Cancelar Modificación'), 'Debe incluir botón Cancelar');
});

test('ReservationForm.jsx ejecuta chequeo granular y maneja tanto pre-validación como respuesta 409 del backend', () => {
  const formPath = path.join(projectRoot, 'src', 'modules', 'calendar', 'components', 'ReservationForm.jsx');
  assert.ok(fs.existsSync(formPath), 'ReservationForm.jsx debe existir');
  const content = fs.readFileSync(formPath, 'utf8');

  assert.ok(content.includes('checkEventInformes'), 'Debe consultar informes activos');
  assert.ok(content.includes('conflicts'), 'Debe identificar conflictos granulares');
  assert.ok(content.includes('informeResolutions'), 'Debe incluir informeResolutions en la llamada de guardado');
  assert.ok(content.includes('err?.status === 409'), 'Debe capturar respuesta 409 y activar el modal');
});

test('Blindaje Antidesfase: Soporte granular para días vacíos, eliminación por diaId y Guardar sin Transferir funcional', () => {
  const informeSvcPath = path.join(projectRoot, 'backend', 'src', 'services', 'informeService.js');
  const informeContent = fs.readFileSync(informeSvcPath, 'utf8');
  assert.ok(informeContent.includes('isEmpty'), 'checkEventInformes debe calcular si el día del informe está vacío');
  assert.ok(informeContent.includes('delete_day'), 'applyInformeResolutionsInternal debe admitir acción delete_day');
  assert.ok(informeContent.includes('DELETE FROM informe_dias_detalle WHERE id = ?'), 'Debe eliminar solo el día específico por diaId sin borrar todo el informe');

  const eventsSvcPath = path.join(projectRoot, 'backend', 'src', 'services', 'eventsService.js');
  const eventsContent = fs.readFileSync(eventsSvcPath, 'utf8');
  assert.ok(eventsContent.includes('emptyDiasToPrune'), 'eventsService debe recolectar días vacíos para podado automático');
  assert.ok(eventsContent.includes('isDayEmpty'), 'eventsService debe evaluar si el día desvinculado está vacío');

  const formPath = path.join(projectRoot, 'src', 'modules', 'calendar', 'components', 'ReservationForm.jsx');
  const formContent = fs.readFileSync(formPath, 'utf8');
  assert.ok(formContent.includes('discardResolutions'), 'handleProceedWithoutInformeTransfer debe enviar resoluciones para descartar solo los días huérfanos');
  assert.ok(formContent.includes('day.isEmpty'), 'ReservationForm debe ignorar días vacíos al validar conflictos');

  const modalPath = path.join(projectRoot, 'src', 'modules', 'calendar', 'components', 'InformeTransferModal.jsx');
  const modalContent = fs.readFileSync(modalPath, 'utf8');
  assert.ok(modalContent.includes('Eliminar solo este día'), 'Modal debe clarificar la eliminación granular');
  assert.ok(modalContent.includes('Atención:'), 'Modal debe advertir al usuario cuando un slot es de otra fecha');
});

