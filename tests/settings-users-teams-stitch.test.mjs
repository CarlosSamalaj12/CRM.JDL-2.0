import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function assertBalancedBraces(css, label) {
  let depth = 0;
  for (const ch of css) {
    if (ch === '{') depth += 1;
    else if (ch === '}') depth -= 1;
    assert.ok(depth >= 0, `${label}: llave de cierre inesperada`);
  }
  assert.equal(depth, 0, `${label}: llaves desbalanceadas (depth=${depth})`);
}

test('Usuarios y Equipos usan endpoint atómico GET /api/users sin loadCrmState monolítico y con Socket.IO sin caché', () => {
  const userService = read('backend/src/services/userService.js');
  const userCtrl = read('backend/src/controllers/userController.js');
  const eqCtrl = read('backend/src/controllers/equiposController.js');
  const apiJs = read('src/services/api.js');
  const socketJs = read('src/services/socketService.js');
  const settingsUsers = read('src/modules/settings/SettingsUsers.jsx');
  const userModal = read('src/modules/settings/UserModal.jsx');
  const manager = read('src/modules/settings/SettingsUsuariosManager.jsx');

  assert.match(userService, /export function normalizeUserRow\(/);
  assert.match(userService, /canAuthorizeDiscount/);
  assert.match(userService, /canUseChecklist/);
  assert.match(userService, /goalTiers/);
  assert.match(userCtrl, /Cache-Control', 'no-store/);
  assert.match(eqCtrl, /Cache-Control', 'no-store/);
  assert.match(apiJs, /export async function getUsers\(\)/);
  assert.match(socketJs, /this\.socket\.on\('users-updated'/);

  // Nunca volver a descargar el estado monolítico en Usuarios/Equipos
  assert.doesNotMatch(settingsUsers, /loadCrmState\(/);
  assert.doesNotMatch(userModal, /loadCrmState\(/);
  assert.doesNotMatch(manager, /loadCrmState\(/);
  assert.match(settingsUsers, /getUsers\(/);
  assert.match(userModal, /getUsers\(/);
  assert.match(manager, /getUsers\(/);
  assert.match(userModal, /hydratedUserIdRef\.current === selectedUserId/);
});

test('Todos los modales de Configuraciones bloquean el cierre accidental por clic en el fondo', () => {
  const userModal = read('src/modules/settings/UserModal.jsx');
  const companyModal = read('src/modules/settings/CompanyModal.jsx');
  const salones = read('src/modules/settings/SettingsSalones.jsx');
  const goals = read('src/modules/settings/SettingsGlobalGoals.jsx');
  const citas = read('src/modules/settings/SettingsCitas.jsx');
  const habDelete = read('src/modules/settings/habitaciones/SettingsHabitacionesDeleteModal.jsx');
  const checklistSub = read('src/modules/settings/checklist/ChecklistSubModals.jsx');

  assert.doesNotMatch(userModal, /e\.target === e\.currentTarget/);
  assert.doesNotMatch(companyModal, /id="companyBackdrop"[^>]*onClick=/);
  assert.doesNotMatch(salones, /id="salonesBackdrop"[^>]*onClick=/);
  assert.doesNotMatch(goals, /id="globalGoalsBackdrop"[^>]*onClick=/);
  assert.doesNotMatch(citas, /id="citasBackdrop"[^>]*onClick=/);
  assert.doesNotMatch(habDelete, /className="hab-modal-backdrop"\s+onClick=/);
  assert.doesNotMatch(checklistSub, /const pinDialogContent = showPinDialog \? \(\s*<div\s+onClick=/);
});

test('Rediseño Stitch MCP de Usuarios y Equipos usa CSS modular (@layer modules), KPIs, filtros y cero emojis OS', () => {
  const manager = read('src/modules/settings/SettingsUsuariosManager.jsx');
  const usersJsx = read('src/modules/settings/SettingsUsers.jsx');
  const teamsJsx = read('src/modules/settings/SettingsEquipos.jsx');
  const barrelCss = read('src/modules/settings/settings.css');
  const stitchCss = read('src/modules/settings/settings/users-teams-stitch.css');

  assertBalancedBraces(stitchCss, 'users-teams-stitch.css');
  assert.match(barrelCss, /@import '\.\/settings\/users-teams-stitch\.css';/);
  assert.match(stitchCss, /@layer modules/);
  assert.match(stitchCss, /\.ua-kpi-grid/);
  assert.match(stitchCss, /\.ua-mobile-list/);
  assert.match(stitchCss, /\.ua-switch\s*\{[\s\S]*?position:\s*relative;/);
  assert.doesNotMatch(usersJsx, /className="usr-toggle"/);

  assert.match(manager, /Sincronizado en vivo/);
  assert.match(manager, /ua-kpi-grid/);
  assert.match(usersJsx, /ROLE_FILTER_OPTIONS/);
  assert.match(usersJsx, /ua-mobile-list/);
  assert.match(teamsJsx, /ua-teams-grid/);

  // Cero emojis del SO en el módulo rediseñado
  const osEmojiRe = /[🔍➕✏️💾👥📅🕒⚠️🔒]/;
  assert.equal(osEmojiRe.test(manager), false, 'SettingsUsuariosManager no debe usar emojis OS');
  assert.equal(osEmojiRe.test(usersJsx), false, 'SettingsUsers no debe usar emojis OS');
  assert.equal(osEmojiRe.test(teamsJsx), false, 'SettingsEquipos no debe usar emojis OS');
});
