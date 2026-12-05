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

test('Informes button hover sheen does not collide with data-tooltip pseudo-elements', () => {
  const tokensCss = read('src/modules/informes/styles/tokens-base.css');
  assertBalancedBraces(tokensCss, 'tokens-base.css');

  assert.doesNotMatch(
    tokensCss,
    /^\s*body\.informes-theme\s+button(?::hover)?::after\b/m,
    'body.informes-theme button::after no debe sobrescribir [data-tooltip]::after por mayor especificidad'
  );

  assert.match(
    tokensCss,
    /:where\(body\.informes-theme\s+button:not\(\[data-tooltip\]\):not\(\[data-tooltip-bottom\]\)\)::after/,
    'El brillo hover de botones en Informes debe excluir [data-tooltip] y [data-tooltip-bottom] dentro de :where()'
  );

  assert.match(
    tokensCss,
    /:where\(body\.informes-theme\s+button:not\(\[data-tooltip\]\):not\(\[data-tooltip-bottom\]\)\)::after[\s\S]*?pointer-events:\s*none;/,
    'El pseudo-elemento decorativo de botones debe usar pointer-events: none'
  );
});

test('Informes tooltips are scoped to body.informes-theme and never distorted by inset:0', () => {
  const kanbanCss = read('src/modules/informes/styles/dashboard-kanban.css');
  assertBalancedBraces(kanbanCss, 'dashboard-kanban.css');

  assert.match(
    kanbanCss,
    /body\.informes-theme\s+\[data-tooltip\]::after\s*\{[\s\S]*?content:\s*attr\(data-tooltip\);[\s\S]*?inset:\s*auto;[\s\S]*?bottom:\s*calc\(100%\s*\+\s*6px\);[\s\S]*?width:\s*max-content;[\s\S]*?height:\s*auto;/,
    '[data-tooltip]::after debe estar acotado a body.informes-theme con inset: auto y dimensiones automáticas'
  );

  assert.match(
    kanbanCss,
    /body\.informes-theme\s+\[data-tooltip-bottom\]::after\s*\{[\s\S]*?content:\s*attr\(data-tooltip-bottom\);[\s\S]*?inset:\s*auto;[\s\S]*?top:\s*calc\(100%\s*\+\s*6px\);[\s\S]*?width:\s*max-content;[\s\S]*?height:\s*auto;/,
    '[data-tooltip-bottom]::after debe estar acotado a body.informes-theme con top: calc(100% + 6px)'
  );

  assert.doesNotMatch(
    kanbanCss,
    /button\[data-tooltip-bottom\]::after\s*\{[^}]*top:\s*auto;/,
    'button[data-tooltip-bottom]::after no debe anular top con top: auto'
  );

  assert.match(
    kanbanCss,
    /body\.informes-theme\s+\.header-actions-container\s+\.btn-exit\[data-tooltip-bottom\]::after/,
    'El tooltip del botón de salida en el header debe alinearse a la derecha'
  );
});

test('Informes sticky header actions use data-tooltip-bottom to avoid top viewport clipping', () => {
  const layoutJsx = read('src/modules/informes/components/ReportsLayout.jsx');
  const pwaJsx = read('src/modules/informes/components/PwaInstallBanner.jsx');

  assert.match(layoutJsx, /data-tooltip-bottom="Volver al EMS"/);
  assert.match(layoutJsx, /data-tooltip-bottom=\{darkMode \? 'Modo claro' : 'Modo oscuro'\}/);
  assert.match(pwaJsx, /data-tooltip-bottom="Activar notificaciones push"/);
  assert.match(pwaJsx, /data-tooltip-bottom="Notificaciones push activas"/);
});
