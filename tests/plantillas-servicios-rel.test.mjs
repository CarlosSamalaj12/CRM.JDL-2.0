import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const projectRoot = process.cwd();

test('db/migrations define la migración ensurePlantillasStructure con tablas relacionales y claves foráneas', () => {
  const migCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'db', 'migrations', '02_catalogAndRates.js'), 'utf8');
  const indexCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'db', 'migrations', 'index.js'), 'utf8');

  assert.ok(migCode.includes('function ensurePlantillasStructure'), 'Debe definir ensurePlantillasStructure()');
  assert.ok(migCode.includes('CREATE TABLE IF NOT EXISTS plantillas_cotizacion'), 'Debe crear tabla plantillas_cotizacion');
  assert.ok(migCode.includes('CREATE TABLE IF NOT EXISTS plantillas_cotizacion_items'), 'Debe crear tabla plantillas_cotizacion_items');
  assert.ok(migCode.includes('fk_pci_plantilla'), 'Debe tener clave foránea hacia plantillas_cotizacion');
  assert.ok(migCode.includes('fk_pci_servicio'), 'Debe tener clave foránea hacia servicios');
  assert.ok(indexCode.includes('PlantillasStructure'), 'Debe estar registrado en MIGRATIONS');
  assert.ok(indexCode.includes('ensurePlantillasStructure'), 'Debe estar en CANONICAL_MIGRATIONS');
});

test('serviceCatalogService.js consulta plantillas con JOIN hacia servicios para reflejar nombres y precios actualizados', () => {
  const svcCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'services', 'serviceCatalogService.js'), 'utf8');

  assert.ok(svcCode.includes('function readPlantillasInConn'), 'Debe definir readPlantillasInConn()');
  assert.ok(svcCode.includes('LEFT JOIN servicios s ON s.id = i.id_servicio'), 'Debe hacer JOIN con servicios');
  assert.ok(svcCode.includes('s.nombre AS servicio_nombre'), 'Debe obtener el nombre maestro del servicio');
  assert.ok(svcCode.includes('s.precio AS servicio_precio'), 'Debe obtener el precio maestro del servicio');
});

test('serviceCatalogController.js y serviceCatalogService.js sincronizan plantillas y emiten eventos al actualizar o eliminar un servicio', () => {
  const ctrlCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'controllers', 'serviceCatalogController.js'), 'utf8');
  const svcCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'services', 'serviceCatalogService.js'), 'utf8');

  assert.ok(ctrlCode.includes("'plantilla', 'updated'") || ctrlCode.includes('"plantilla", "updated"'), 'Debe emitir cambio de plantilla al actualizar servicio');
  assert.ok(svcCode.includes('UPDATE plantillas_cotizacion_items'), 'Debe sincronizar plantillas_cotizacion_items');
});

test('serviceCatalogRoutes.js expone endpoints atómicos para plantillas', () => {
  const routesCode = fs.readFileSync(path.join(projectRoot, 'backend', 'src', 'routes', 'serviceCatalogRoutes.js'), 'utf8');

  assert.ok(routesCode.includes("router.get('/plantillas'"), 'Debe tener endpoint GET /api/plantillas');
  assert.ok(routesCode.includes("router.post('/plantillas'"), 'Debe tener endpoint POST /api/plantillas');
  assert.ok(routesCode.includes("router.delete('/plantillas/:id'"), 'Debe tener endpoint DELETE /api/plantillas/:id');
});

test('stateService.js exporta métodos atómicos para plantillas', () => {
  const stateServicePath = path.join(projectRoot, 'src', 'services', 'stateService.js');
  const stateServiceCode = fs.readFileSync(stateServicePath, 'utf8');

  assert.ok(stateServiceCode.includes('export async function getPlantillasApi'), 'Debe exportar getPlantillasApi');
  assert.ok(stateServiceCode.includes('export async function savePlantillaApi'), 'Debe exportar savePlantillaApi');
  assert.ok(stateServiceCode.includes('export async function deletePlantillaApi'), 'Debe exportar deletePlantillaApi');
  assert.ok(stateServiceCode.includes('getPlantillasApi,'), 'Debe incluirse en el default export');
  assert.ok(stateServiceCode.includes('savePlantillaApi,'), 'Debe incluirse en el default export');
  assert.ok(stateServiceCode.includes('deletePlantillaApi,'), 'Debe incluirse en el default export');
});

test('SettingsPlantillas.jsx resuelve ítems dinámicamente contra el catálogo y usa endpoints atómicos', () => {
  const plantillasPath = path.join(projectRoot, 'src', 'modules', 'settings', 'SettingsPlantillas.jsx');
  const plantillasCode = fs.readFileSync(plantillasPath, 'utf8');

  assert.ok(plantillasCode.includes('getResolvedItem'), 'Debe implementar resolución de ítems contra catálogo');
  assert.ok(plantillasCode.includes('savePlantillaApi'), 'Debe usar savePlantillaApi');
  assert.ok(plantillasCode.includes('deletePlantillaApi'), 'Debe usar deletePlantillaApi');
  assert.ok(!plantillasCode.includes('stateService.saveState'), 'No debe serializar todo el estado con saveState');
  assert.ok(plantillasCode.includes('Sincronizado con catálogo'), 'Debe indicar que el ítem está sincronizado con el catálogo');
});

test('QuoteModal.jsx resuelve ítems de plantilla dinámicamente con catalogServices', () => {
  const hookPath = path.join(projectRoot, 'src', 'modules', 'calendar', 'components', 'quoteModal', 'hooks', 'useQuoteCatalogAndBackup.js');
  const quoteModalCode = fs.readFileSync(path.join(projectRoot, 'src', 'modules', 'calendar', 'components', 'QuoteModal.jsx'), 'utf8') + '\n' +
    fs.readFileSync(hookPath, 'utf8');

  assert.ok(quoteModalCode.includes('handleApplyTemplate'), 'Debe contener handleApplyTemplate');
  assert.ok(quoteModalCode.includes('catalogServices.find'), 'Debe resolver dinámicamente contra catalogServices al aplicar');
});
