import { syncAllEstados } from '../controllers/posiblesVentasController.js';

function msHastaMedianoche() {
  const ahora = new Date();
  const manana = new Date(
    ahora.getFullYear(),
    ahora.getMonth(),
    ahora.getDate() + 1,
    0,
    5,
    0,
    0
  );
  return Math.max(60 * 1000, manana.getTime() - ahora.getTime());
}

async function correrSyncEstadosDiario() {
  try {
    const r = await syncAllEstados();
    console.log(
      `[CRON] syncAllEstados: ${r.changed} leads actualizados${r.error ? ` (error: ${r.error})` : ''}`
    );
  } catch (err) {
    console.error('[CRON] syncAllEstados error:', err?.message || err);
  }
}

export function startDailyLeadsSyncCron() {
  // Pasada inicial con pequeño delay para no competir con el arranque de la BD
  const initialTimer = setTimeout(correrSyncEstadosDiario, 30 * 1000);
  if (typeof initialTimer.unref === 'function') initialTimer.unref();

  // Programación diaria a las 00:05 local
  const midnightTimer = setTimeout(() => {
    correrSyncEstadosDiario();
    const dailyInterval = setInterval(correrSyncEstadosDiario, 24 * 60 * 60 * 1000);
    if (typeof dailyInterval.unref === 'function') dailyInterval.unref();
  }, msHastaMedianoche());
  if (typeof midnightTimer.unref === 'function') midnightTimer.unref();
}
