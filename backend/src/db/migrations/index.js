import pool from '../../config/db.js';
import {
  ensureMigrationLogTable,
  ensureAppStateExtraStructure,
  ensureDocumentSequenceStructure,
  ensureUsersExtendedStructure,
  ensureEquiposTrabajoStructure,
  ensureRequiredTables,
  ensureDefaultUserCarlos,
} from './01_core.js';
import {
  ensureServiceCatalogStructure,
  ensureExchangeRateHistoryStructure,
  ensurePlantillasStructure,
  ensureMenuMontajeCatalogStructure,
} from './02_catalogAndRates.js';
import {
  ensureQuoteVersionStructure,
  ensureQuotePropinasStructure,
  ensureEventDateRangeStructure,
  ensurePaxCompartidoStructure,
  ensureSlotPaxStructure,
  ensureMainSalonStructure,
  ensureEventSlotIsPrincipalStructure,
  ensureDiscountAuthStructure,
  ensureAdvancesStructure,
  ensureCleanPhantomAndContaminatedQuotes,
  ensureQuoteItemPrimaryKeyColumnSize,
  ensureQuoteItemNombreColumnSize,
  ensureEncargadosEmpresaColumnSize,
  ensureEmpresasColumnSize,
  ensureCotizacionesEventoColumnSize,
  ensureManagersFromOwnerMigration,
} from './03_eventsAndQuotes.js';
import {
  ensureRepairDesyncedInformes,
  ensureInformeConflictGuardStructure,
  ensurePosiblesVentasStructure,
  ensurePosiblesVentasSoftDelete,
  ensureHistorialPosiblesVentas,
  ensurePosiblesVentasSeguimiento,
  ensurePosiblesVentasEventoId,
  ensurePosiblesVentasPrimerSeguimiento,
  ensurePosiblesVentasAsignadoEn,
  ensurePosiblesVentasNotificacionesRenombradas,
} from './04_informesAndLeads.js';
import { ensureHabitacionesStructure } from './05_habitaciones.js';
import {
  ensurePushSubscriptionsTable,
  ensureUnifyPushSubscriptions,
  ensureChecklistsEventoTableAndMigration,
  ensureNotificacionesIndexes,
  ensureNotificacionesComentarioId,
  ensurePerformanceIndexes,
  ensureOcupacionPerformanceIndexes,
} from './06_notificationsPushChecklistsAndIndexes.js';
import {
  ensureInformeImagenesUrlMediumText,
  ensureRecordatoriosFinalizadoColumn,
  ensureHabitacionCatalogosMediaColumns,
  ensureSeguimientoCotizacionesView,
} from './07_startupSchemaAlignments.js';

/**
 * Registro centralizado de migraciones en orden de ejecución.
 * NOTA: Conservar los `name` existentes garantiza compatibilidad 100% con `migration_log`
 * en bases de datos ya desplegadas (no se re-ejecutan migraciones previas).
 */
export const MIGRATIONS = [
  { name: 'MigrationLog', fn: ensureMigrationLogTable },
  { name: 'AppStateExtra', fn: ensureAppStateExtraStructure },
  { name: 'ServiceCatalog', fn: ensureServiceCatalogStructure },
  { name: 'ExchangeRateHistoryStructure', fn: ensureExchangeRateHistoryStructure },
  { name: 'PlantillasStructure', fn: ensurePlantillasStructure },
  { name: 'QuoteVersion', fn: ensureQuoteVersionStructure },
  { name: 'EventDateRange', fn: ensureEventDateRangeStructure },
  { name: 'Advances', fn: ensureAdvancesStructure },
  { name: 'MenuMontajeCatalog', fn: ensureMenuMontajeCatalogStructure },
  { name: 'DocumentSequence', fn: ensureDocumentSequenceStructure },
  { name: 'UsersExtended', fn: ensureUsersExtendedStructure },
  { name: 'EquiposTrabajo', fn: ensureEquiposTrabajoStructure },
  { name: 'QuoteItemPKColSize', fn: ensureQuoteItemPrimaryKeyColumnSize },
  { name: 'QuoteItemNombreColSize', fn: ensureQuoteItemNombreColumnSize },
  { name: 'EncargadosEmpresaColSize', fn: ensureEncargadosEmpresaColumnSize },
  { name: 'EmpresasColSize', fn: ensureEmpresasColumnSize },
  { name: 'CotizacionesEventoColSize', fn: ensureCotizacionesEventoColumnSize },
  { name: 'RequiredTables', fn: ensureRequiredTables },
  { name: 'DefaultUserCarlos', fn: ensureDefaultUserCarlos },
  { name: 'DiscountAuth', fn: ensureDiscountAuthStructure },
  { name: 'NotificacionesIndexes', fn: ensureNotificacionesIndexes },
  { name: 'NotificacionesComentarioId', fn: ensureNotificacionesComentarioId },
  { name: 'WebPushSubscriptionsTable', fn: ensurePushSubscriptionsTable },
  { name: 'PaxCompartido', fn: ensurePaxCompartidoStructure },
  { name: 'SlotPax', fn: ensureSlotPaxStructure },
  { name: 'MainSalon', fn: ensureMainSalonStructure },
  { name: 'ManagersFromOwner', fn: ensureManagersFromOwnerMigration },
  { name: 'PosiblesVentas', fn: ensurePosiblesVentasStructure },
  { name: 'PosiblesVentasSeguimiento', fn: ensurePosiblesVentasSeguimiento },
  { name: 'PosiblesVentasEventoId', fn: ensurePosiblesVentasEventoId },
  { name: 'PosiblesVentasSoftDelete', fn: ensurePosiblesVentasSoftDelete },
  { name: 'PosiblesVentasPrimerSeguimiento', fn: ensurePosiblesVentasPrimerSeguimiento },
  { name: 'PosiblesVentasAsignadoEn', fn: ensurePosiblesVentasAsignadoEn },
  { name: 'PosiblesVentasNotificacionesRenombradas', fn: ensurePosiblesVentasNotificacionesRenombradas },
  { name: 'HistorialPosiblesVentas', fn: ensureHistorialPosiblesVentas },
  { name: 'PerformanceIndexes', fn: ensurePerformanceIndexes },
  { name: 'ChecklistsEventoTableAndMigration', fn: ensureChecklistsEventoTableAndMigration },
  { name: 'OcupacionPerformanceIndexes', fn: ensureOcupacionPerformanceIndexes },
  { name: 'UnifyPushSubscriptions', fn: ensureUnifyPushSubscriptions },
  { name: 'RepairDesyncedInformes', fn: ensureRepairDesyncedInformes },
  { name: 'InformeConflictGuardStructure', fn: ensureInformeConflictGuardStructure },
  { name: 'HabitacionesStructure', fn: ensureHabitacionesStructure },
  { name: 'QuotePropinasStructure', fn: ensureQuotePropinasStructure },
  { name: 'CleanPhantomAndContaminatedQuotes', fn: ensureCleanPhantomAndContaminatedQuotes },
  // 4 alineaciones DDL extraídas desde start()
  { name: 'InformeImagenesUrlMediumText', fn: ensureInformeImagenesUrlMediumText },
  { name: 'RecordatoriosFinalizadoColumn', fn: ensureRecordatoriosFinalizadoColumn },
  { name: 'HabitacionCatalogosMediaColumns', fn: ensureHabitacionCatalogosMediaColumns },
  { name: 'SeguimientoCotizacionesView', fn: ensureSeguimientoCotizacionesView },
  { name: 'EventSlotIsPrincipal', fn: ensureEventSlotIsPrincipalStructure },
];

export const CANONICAL_MIGRATIONS = new Set([
  'ensureMigrationLogTable',
  'ensureAppStateExtraStructure',
  'ensureServiceCatalogStructure',
  'ensureExchangeRateHistoryStructure',
  'ensurePlantillasStructure',
  'ensureQuoteVersionStructure',
  'ensureQuotePropinasStructure',
  'ensureEventDateRangeStructure',
  'ensureAdvancesStructure',
  'ensureMenuMontajeCatalogStructure',
  'ensureHabitacionesStructure',
  'ensureDocumentSequenceStructure',
  'ensureUsersExtendedStructure',
  'ensureEquiposTrabajoStructure',
  'ensureQuoteItemPrimaryKeyColumnSize',
  'ensureQuoteItemNombreColumnSize',
  'ensureEncargadosEmpresaColumnSize',
  'ensureEmpresasColumnSize',
  'ensureCotizacionesEventoColumnSize',
  'ensureRequiredTables',
  'ensureDefaultUserCarlos',
  'ensureDiscountAuthStructure',
  'ensureNotificacionesIndexes',
  'ensureNotificacionesComentarioId',
  'ensurePushSubscriptionsTable',
  'ensurePaxCompartidoStructure',
  'ensureSlotPaxStructure',
  'ensureMainSalonStructure',
  'ensureRepairDesyncedInformes',
  'ensureInformeConflictGuardStructure',
  'ensureManagersFromOwnerMigration',
  'ensurePosiblesVentasStructure',
  'ensurePosiblesVentasSeguimiento',
  'ensurePosiblesVentasEventoId',
  'ensurePosiblesVentasSoftDelete',
  'ensurePosiblesVentasPrimerSeguimiento',
  'ensurePosiblesVentasAsignadoEn',
  'ensurePosiblesVentasNotificacionesRenombradas',
  'ensureHistorialPosiblesVentas',
  'ensurePerformanceIndexes',
  'ensureChecklistsEventoTableAndMigration',
  'ensureOcupacionPerformanceIndexes',
  'ensureUnifyPushSubscriptions',
  'ensureCleanPhantomAndContaminatedQuotes',
  'ensureInformeImagenesUrlMediumText',
  'ensureRecordatoriosFinalizadoColumn',
  'ensureHabitacionCatalogosMediaColumns',
  'ensureSeguimientoCotizacionesView',
  'ensureEventSlotIsPrincipalStructure',
]);

/**
 * Ejecuta todas las migraciones pendientes registradas en `MIGRATIONS` en orden.
 * Respeta `SKIP_AUTO_MIGRATIONS=1` en arranque automático (ignorado si `force: true`).
 */
export async function runMigrations({ force = false } = {}) {
  const skipFlag = String(process.env.SKIP_AUTO_MIGRATIONS || '').trim().toLowerCase();
  if (!force && (skipFlag === '1' || skipFlag === 'true')) {
    console.log('[MIGRATIONS] Omitidas en arranque por SKIP_AUTO_MIGRATIONS=1');
    return { skippedByEnv: true, appliedCount: 0, skippedCount: MIGRATIONS.length };
  }

  const registered = new Set(MIGRATIONS.map((m) => m.fn.name));
  const missing = [...CANONICAL_MIGRATIONS].filter((n) => !registered.has(n));
  const extra = [...registered].filter((n) => !CANONICAL_MIGRATIONS.has(n));
  if (missing.length) {
    console.warn('[MIGRATIONS] Faltan migraciones: ' + missing.join(', '));
  }
  if (extra.length) {
    console.warn('[MIGRATIONS] Migraciones extra: ' + extra.join(', '));
  }

  let applied = new Set();
  try {
    const [rows] = await pool.query('SELECT name FROM migration_log');
    applied = new Set((rows || []).map((r) => String(r.name || '')));
  } catch {
    /* migration_log aún no existe (primera ejecución) */
  }

  let appliedCount = 0;
  let skippedCount = 0;
  for (const m of MIGRATIONS) {
    if (applied.has(m.name)) {
      skippedCount++;
      continue;
    }
    try {
      console.log('[MIGRATIONS] Ejecutando ' + m.name + '...');
      await m.fn();
      try {
        await pool.query('INSERT IGNORE INTO migration_log (name) VALUES (?)', [m.name]);
      } catch {
        /* no crítico si falla el log */
      }
      appliedCount++;
    } catch (err) {
      console.error('[MIGRATIONS] Error en ' + m.name + ': ' + (err.message || err));
      throw err;
    }
  }

  if (skippedCount > 0) {
    console.log(`[MIGRATIONS] ${skippedCount} migraciones ya aplicadas, omitidas`);
  }
  if (appliedCount === 0) {
    console.log(`[MIGRATIONS] Todas las ${MIGRATIONS.length} migraciones ya estaban aplicadas`);
  } else {
    console.log(`[MIGRATIONS] ${appliedCount}/${MIGRATIONS.length} migraciones ejecutadas`);
  }

  return { skippedByEnv: false, appliedCount, skippedCount, total: MIGRATIONS.length };
}
