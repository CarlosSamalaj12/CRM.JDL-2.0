import api from './api';

/**
 * Consulta el estado actual de mantenimiento del sistema sin propagar errores de red.
 */
export async function getMaintenanceStatusApi() {
  try {
    return await api.get('/api/maintenance-status');
  } catch {
    return { maintenanceMode: false, startsAt: null };
  }
}

/**
 * Desactiva el modo mantenimiento usando el endpoint dedicado y fallback atómico a settings.
 */
export async function disableMaintenanceApi(code) {
  try {
    return await api.post('/api/maintenance/disable', { code });
  } catch (err) {
    if (err?.status === 404) {
      return api.put('/api/settings/maintenanceMode', { value: false });
    }
    throw err;
  }
}

/**
 * Verifica el código de bypass administrativo ante el servidor.
 */
export async function verifyMaintenanceCodeApi(code) {
  try {
    await api.post('/api/maintenance/verify-code', { code });
    return true;
  } catch {
    return false;
  }
}
