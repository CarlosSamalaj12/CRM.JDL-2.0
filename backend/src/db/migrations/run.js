import pool from '../../config/db.js';
import { runMigrations } from './index.js';

async function main() {
  try {
    const result = await runMigrations({ force: true });
    console.log('[MIGRATIONS CLI] Finalizado correctamente:', result);
    await pool.end();
    process.exit(0);
  } catch (err) {
    console.error('[MIGRATIONS CLI] Error fatal ejecutando migraciones:', err);
    try {
      await pool.end();
    } catch {
      /* noop */
    }
    process.exit(1);
  }
}

main();
