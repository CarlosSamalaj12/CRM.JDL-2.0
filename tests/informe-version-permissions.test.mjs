import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();

test('auth.js exporta optionalAuthenticate para rutas que admiten token sin bloquear clientes públicos', () => {
  const authPath = path.join(ROOT_DIR, 'backend/src/middlewares/auth.js');
  const authContent = fs.readFileSync(authPath, 'utf8');

  assert.ok(authContent.includes('export function optionalAuthenticate'), 'auth.js debe exportar optionalAuthenticate');
  assert.ok(authContent.includes('req.user = decoded;'), 'optionalAuthenticate debe decodificar y asignar req.user');
});

test('informeRoutes.js protege GET /:id con optionalAuthenticate para permitir lectura de versiones a usuarios autenticados', () => {
  const routesPath = path.join(ROOT_DIR, 'backend/src/routes/informeRoutes.js');
  const routesContent = fs.readFileSync(routesPath, 'utf8');

  assert.ok(routesContent.includes('import { authenticate, optionalAuthenticate, authorizeRoles }'), 'informeRoutes.js debe importar optionalAuthenticate');
  assert.ok(routesContent.includes("router.get('/:id', optionalAuthenticate, informeController.getInformeById);"), 'GET /:id debe usar optionalAuthenticate');
  assert.ok(routesContent.includes("'/por-evento'") && routesContent.includes('optionalAuthenticate') && routesContent.includes('informeController.getInformeByEventFields'), 'GET /por-evento debe usar optionalAuthenticate');
});

test('informeService.js implementa canUserViewAllVersions normalizando roles y permitiendo a Admin, Vendedor, FrontOffice, Eventos y Coordinador', () => {
  const servicePath = path.join(ROOT_DIR, 'backend/src/services/informeService.js');
  const serviceContent = fs.readFileSync(servicePath, 'utf8');

  assert.ok(serviceContent.includes('export function canUserViewAllVersions'), 'informeService.js debe implementar canUserViewAllVersions');
  assert.ok(serviceContent.includes("'admin'") && serviceContent.includes("'vendedor'") && serviceContent.includes("'frontoffice'") && serviceContent.includes("'recepcionista'") && serviceContent.includes("'eventos'") && serviceContent.includes("'coordinador'"), 'canUserViewAllVersions debe permitir todos los roles del CRM');

  assert.ok(serviceContent.includes('export async function getInformeById') && serviceContent.includes('canUserViewAllVersions(user)'), 'getInformeById debe usar canUserViewAllVersions');
  assert.ok(serviceContent.includes('export async function listInformesByOcupacion') && serviceContent.includes('canUserViewAllVersions(user)'), 'listInformesByOcupacion debe usar canUserViewAllVersions');
});

