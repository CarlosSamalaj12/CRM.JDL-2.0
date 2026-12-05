import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import path from 'path';

describe('Sistema de Mantenimiento y Acceso de Administrador JDL-ADMIN-2026', () => {
  const rootDir = process.cwd();

  it('systemRoutes.js, systemController.js y systemService.js definen /api/maintenance/disable y /api/maintenance/verify-code con JDL-ADMIN-2026', () => {
    const routesCode = fs.readFileSync(path.join(rootDir, 'backend/src/routes/systemRoutes.js'), 'utf-8');
    const ctrlCode = fs.readFileSync(path.join(rootDir, 'backend/src/controllers/systemController.js'), 'utf-8');
    const svcCode = fs.readFileSync(path.join(rootDir, 'backend/src/services/systemService.js'), 'utf-8');

    // Validación del endpoint /api/maintenance/disable
    assert.ok(routesCode.includes("router.post('/maintenance/disable'"), 'systemRoutes debe incluir POST /maintenance/disable');
    assert.ok(svcCode.includes("MAINTENANCE_ADMIN_CODE") && svcCode.includes("'JDL-ADMIN-2026'"), 'systemService debe definir MAINTENANCE_ADMIN_CODE como JDL-ADMIN-2026');
    assert.ok(svcCode.includes('INSERT INTO app_state_kv (clave, valor_json)'), 'Debe actualizar app_state_kv');
    assert.ok(ctrlCode.includes('maintenance-status-changed'), 'Debe emitir maintenance-status-changed vía Socket.IO');

    // Validación del endpoint /api/maintenance/verify-code
    assert.ok(routesCode.includes("router.post('/maintenance/verify-code'"), 'systemRoutes debe incluir POST /maintenance/verify-code');
  });

  it('MaintenancePage.jsx implementa modal interactivo, llamada atómica a /api/maintenance/disable y bypass seguro', () => {
    const pageCode = fs.readFileSync(path.join(rootDir, 'src/components/MaintenancePage.jsx'), 'utf-8');
    const maintSvcCode = fs.readFileSync(path.join(rootDir, 'src/services/maintenanceService.js'), 'utf-8');

    assert.ok(!pageCode.includes('JDL-ADMIN-2026'), 'MaintenancePage no debe hardcodear códigos secretos en el cliente');
    assert.ok(pageCode.includes('verifyMaintenanceCodeApi'), 'MaintenancePage debe verificar códigos mediante el servidor');
    assert.ok(`${pageCode}\n${maintSvcCode}`.includes('/api/maintenance/disable'), 'MaintenancePage/maintenanceService debe invocar /api/maintenance/disable');
    assert.ok(pageCode.includes('handleDisableMaintenance'), 'Debe contar con la función handleDisableMaintenance');
    assert.ok(pageCode.includes('handleBypassOnly'), 'Debe contar con la función handleBypassOnly');
    assert.ok(pageCode.includes('crm_maintenance_bypass'), 'Debe persistir crm_maintenance_bypass en sessionStorage');
    assert.ok(pageCode.includes('Acceso de Administrador'), 'Debe renderizar modal de Acceso de Administrador');
    assert.ok(pageCode.includes('Quitar Modo Mantenimiento'), 'Debe incluir botón de Quitar Modo Mantenimiento');
  });

  it('App.jsx previene bloqueo de administradores y permite bypass cuando mantenimiento está activo', () => {
    const appCode = fs.readFileSync(path.join(rootDir, 'src/App.jsx'), 'utf-8');

    assert.ok(appCode.includes('sessionStorage.getItem(\'crm_maintenance_bypass\')'), 'App.jsx debe leer crm_maintenance_bypass');
    assert.ok(appCode.includes('isBlocked = maintenance && !isAdmin && !bypassActive'), 'App.jsx no debe bloquear administradores ni usuarios con bypass');
    assert.ok(appCode.includes('MODO MANTENIMIENTO ACTIVO'), 'App.jsx debe mostrar banner informativo para administradores');
    assert.ok(appCode.includes('maintenanceStatusChanged'), 'App.jsx debe escuchar evento maintenanceStatusChanged');
  });

  it('stateService.js exporta disableMaintenanceApi', () => {
    const stateServiceCode = fs.readFileSync(path.join(rootDir, 'src/services/stateService.js'), 'utf-8');

    assert.ok(stateServiceCode.includes('export async function disableMaintenanceApi'), 'stateService debe exportar disableMaintenanceApi');
    assert.ok(stateServiceCode.includes('/api/maintenance/disable'), 'disableMaintenanceApi debe llamar a /api/maintenance/disable');
  });

  it('Un código admin erróneo en evento de fecha pasada o mantenimiento NO cierra sesión ni redirige al login', () => {
    const apiCode = fs.readFileSync(path.join(rootDir, 'src/services/api.js'), 'utf-8');
    const maintSvcCode = fs.readFileSync(path.join(rootDir, 'src/services/maintenanceService.js'), 'utf-8');
    const ctrlCode = fs.readFileSync(path.join(rootDir, 'backend/src/controllers/systemController.js'), 'utf-8');
    const formUtilsCode = fs.readFileSync(
      path.join(rootDir, 'src/modules/calendar/components/reservationForm/reservationFormUtils.js'),
      'utf-8'
    );

    assert.ok(
      apiCode.includes("skipUnauthorizedRedirect || errorBody?.code === 'INVALID_ADMIN_CODE'"),
      'api.js debe omitir onUnauthorized() cuando skipUnauthorizedRedirect=true o code=INVALID_ADMIN_CODE'
    );
    assert.ok(
      maintSvcCode.includes("'/api/maintenance/verify-code', { code }, { skipUnauthorizedRedirect: true }"),
      'verifyMaintenanceCodeApi debe pasar skipUnauthorizedRedirect: true'
    );
    assert.ok(
      maintSvcCode.includes("'/api/maintenance/disable', { code }, { skipUnauthorizedRedirect: true }"),
      'disableMaintenanceApi debe pasar skipUnauthorizedRedirect: true'
    );
    assert.ok(
      ctrlCode.includes("code: 'INVALID_ADMIN_CODE'"),
      'systemController debe etiquetar el 401 de código admin con code: INVALID_ADMIN_CODE'
    );
    assert.ok(
      formUtilsCode.includes('Contraseña incorrecta'),
      'reservationFormUtils debe informar que la contraseña/código es incorrecto'
    );
  });
});
