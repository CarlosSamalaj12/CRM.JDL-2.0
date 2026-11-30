import { readStateFromTables } from './legacyState/legacyStateReader.js';
import { writeStateToTables } from './legacyState/legacyStateWriter.js';
import { cleanupNotificacionesPorSeguimiento } from './legacyState/legacyStateCleanup.js';

export {
  DEFAULT_EMPTY_STATE,
  sanitizeForLog,
  parseQuoteCodeNumber,
  formatQuoteCode,
  calculateQuoteTotals,
  isEventUnchanged,
} from './legacyState/legacyStateHelpers.js';
export {
  readStateFromTables,
} from './legacyState/legacyStateReader.js';
export {
  cleanupNotificacionesPorSeguimiento,
} from './legacyState/legacyStateCleanup.js';
export {
  writeStateToTables,
} from './legacyState/legacyStateWriter.js';

export async function saveLegacyState(nextState, io = null) {
  const mergedState = { ...nextState };
  let currentResult = null;
  try {
    currentResult = await readStateFromTables();
    if (currentResult && currentResult.state) {
      const current = currentResult.state;
      for (const [key, value] of Object.entries(current)) {
        if (!(key in nextState)) {
          mergedState[key] = value;
        }
      }
    }
  } catch (err) {
    console.warn('[LegacyState] No se pudo leer estado actual para merge:', err.message);
  }

  await writeStateToTables(mergedState, currentResult);

  const prevState = currentResult && currentResult.state ? currentResult.state : null;
  if (prevState) {
    try {
      await cleanupNotificacionesPorSeguimiento(prevState, mergedState, io);
    } catch (err) {
      console.warn('[LegacyState] cleanupNotificacionesPorSeguimiento falló:', err.message || err);
    }
  }

  return {
    eventsCount: mergedState.events?.length || nextState.events?.length || 0,
  };
}
