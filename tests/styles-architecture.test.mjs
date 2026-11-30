import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const projectRoot = process.cwd();

function readCssWithImports(absPath) {
  const code = fs.readFileSync(absPath, 'utf8');
  const dir = path.dirname(absPath);
  const imports = [...code.matchAll(/@import\s+['"]\.\/([^'"]+)['"]\s*;/g)].map((m) =>
    readCssWithImports(path.join(dir, m[1]))
  );
  return imports.length ? `${code}\n${imports.join('\n')}` : code;
}

test('Ola S1 (styles): capas CSS declaradas, tokens unificados, utilities activas y 4 huérfanos eliminados', () => {
  // 1. Verificar archivos eliminados (~15,155 líneas muertas)
  for (const rel of [
    'src/styles/global.css',
    'src/styles/design-system.css',
    'src/App.css',
    'src/index.css',
  ]) {
    assert.equal(
      fs.existsSync(path.join(projectRoot, rel)),
      false,
      `${rel} huérfano debe haber sido eliminado`
    );
  }

  // 2. Verificar layers.css y orden exacto de cascada
  const layersPath = path.join(projectRoot, 'src/styles/layers.css');
  assert.ok(fs.existsSync(layersPath), 'src/styles/layers.css debe existir');
  const layersCode = fs.readFileSync(layersPath, 'utf8');
  assert.ok(
    layersCode.includes('@layer tokens, base, components, modules, utilities;'),
    'layers.css debe declarar el orden @layer tokens, base, components, modules, utilities;'
  );

  // 3. Verificar tokens.css bajo @layer tokens
  const tokensPath = path.join(projectRoot, 'src/styles/tokens.css');
  assert.ok(fs.existsSync(tokensPath), 'src/styles/tokens.css debe existir');
  const tokensCode = fs.readFileSync(tokensPath, 'utf8');
  assert.ok(tokensCode.includes('@layer tokens'), 'tokens.css debe usar @layer tokens');
  assert.ok(tokensCode.includes('--ui-primary:') && tokensCode.includes('--c-confirmado:'), 'tokens.css debe unificar variables UI y estados');

  // 4. Verificar utilities.css bajo @layer utilities con protección de backdrops y Swal2
  const utilsPath = path.join(projectRoot, 'src/styles/utilities.css');
  assert.ok(fs.existsSync(utilsPath), 'src/styles/utilities.css debe existir');
  const utilsCode = fs.readFileSync(utilsPath, 'utf8');
  assert.ok(utilsCode.includes('@layer utilities'), 'utilities.css debe usar @layer utilities');
  assert.ok(utilsCode.includes('#eventChecklistBackdrop[hidden]'), 'utilities.css debe preservar reglas de checklist backdrop');
  assert.ok(utilsCode.includes('.swal2-container'), 'utilities.css debe preservar z-index de SweetAlert2');

  // 5. Verificar orden de imports en src/main.jsx (antes de App.jsx para fijar capas antes de CSS de componentes)
  const mainCode = fs.readFileSync(path.join(projectRoot, 'src/main.jsx'), 'utf8');
  const idxLayers = mainCode.indexOf("import './styles/layers.css'");
  const idxTokens = mainCode.indexOf("import './styles/tokens.css'");
  const idxBase = mainCode.indexOf("import './styles/base/index.css'");
  const idxUtilities = mainCode.indexOf("import './styles/utilities.css'");
  const idxApp = mainCode.indexOf("import App from './App.jsx'");
  assert.ok(
    idxLayers > -1 &&
    idxTokens > idxLayers &&
    idxBase > idxTokens &&
    idxUtilities > idxBase &&
    idxApp > idxUtilities,
    'main.jsx debe importar layers -> tokens -> base/index -> utilities antes de App.jsx'
  );
});

test('Ola S2 (styles): base modular en sub-capas sin !important y 6 JSX <style> extraidos a @layer components', () => {
  // 1. Verificar eliminación de los 3 monolitos base
  for (const rel of [
    'src/styles/global-scoped.css',
    'src/styles/design-system-scoped.css',
    'src/styles/responsive-mobile.css',
  ]) {
    assert.equal(
      fs.existsSync(path.join(projectRoot, rel)),
      false,
      `${rel} monolítico debe haber sido eliminado tras dividirse en src/styles/base/`
    );
  }

  // 2. Verificar sub-capas base en layers.css
  const layersCode = fs.readFileSync(path.join(projectRoot, 'src/styles/layers.css'), 'utf8');
  assert.match(
    layersCode,
    /@layer\s+base\s*\{\s*@layer\s+legacy,\s*theme,\s*responsive;/,
    'layers.css debe declarar sub-capas @layer base { @layer legacy, theme, responsive; }'
  );

  // 3. Verificar orden de barrel en src/styles/base/index.css y sub-capas sin !important
  const baseBarrel = fs.readFileSync(path.join(projectRoot, 'src/styles/base/index.css'), 'utf8');
  const expectedBasePartials = [
    { file: 'legacy-core.css', layer: '@layer base.legacy' },
    { file: 'legacy-quotes-reports.css', layer: '@layer base.legacy' },
    { file: 'legacy-menus-login.css', layer: '@layer base.legacy' },
    { file: 'theme-light.css', layer: '@layer base.theme' },
    { file: 'theme-modals-quote.css', layer: '@layer base.theme' },
    { file: 'responsive-mobile.css', layer: '@layer base.responsive' },
  ];

  let prevIdx = -1;
  for (const entry of expectedBasePartials) {
    const idx = baseBarrel.indexOf(`@import './${entry.file}'`);
    assert.ok(idx > prevIdx, `base/index.css debe importar ./${entry.file} en orden`);
    prevIdx = idx;

    const barrelPath = path.join(projectRoot, 'src/styles/base', entry.file);
    assert.ok(fs.existsSync(barrelPath), `Debe existir src/styles/base/${entry.file}`);
    const barrelCode = fs.readFileSync(barrelPath, 'utf8');
    const subImports = [...barrelCode.matchAll(/@import\s+['"]\.\/([^'"]+)['"]\s*;/g)].map((m) => m[1]);
    assert.ok(subImports.length >= 2, `src/styles/base/${entry.file} debe importar parciales modulares`);

    for (const subRel of subImports) {
      const subPath = path.join(projectRoot, 'src/styles/base', subRel);
      assert.ok(fs.existsSync(subPath), `Debe existir parcial base src/styles/base/${subRel}`);
      const partialCode = fs.readFileSync(subPath, 'utf8');
      assert.ok(partialCode.includes(entry.layer), `src/styles/base/${subRel} debe usar ${entry.layer}`);
      assert.equal(/!important/i.test(partialCode), false, `src/styles/base/${subRel} no debe contener !important`);
    }
  }

  // 4. Verificar reglas [hidden] y reset de buscador migradas a utilities.css
  const utilsCode = fs.readFileSync(path.join(projectRoot, 'src/styles/utilities.css'), 'utf8');
  assert.ok(utilsCode.includes('.loginScreen[hidden]'), 'utilities.css debe proteger .loginScreen[hidden]');
  assert.ok(utilsCode.includes('#historyPanel[hidden]'), 'utilities.css debe proteger #historyPanel[hidden]');
  assert.ok(utilsCode.includes('input.search-input-naked'), 'utilities.css debe consolidar reset .search-input-naked');

  // 5. Verificar los 6 componentes JSX con CSS extraído a @layer components y sin <style> inline
  const extractedComponents = [
    { jsx: 'src/components/ConfirmModal.jsx', css: 'src/components/ConfirmModal.css', importRef: './ConfirmModal.css' },
    { jsx: 'src/layouts/MainLayout/components/DatePickerPopover.jsx', css: 'src/layouts/MainLayout/components/DatePickerPopover.css', importRef: './DatePickerPopover.css' },
    { jsx: 'src/layouts/MainLayout/components/Legend.jsx', css: 'src/layouts/MainLayout/components/Legend.css', importRef: './Legend.css' },
    { jsx: 'src/layouts/MainLayout/components/Sidebar.jsx', css: 'src/layouts/MainLayout/components/Sidebar.css', importRef: './Sidebar.css' },
    { jsx: 'src/layouts/MainLayout/components/Topbar.jsx', css: 'src/layouts/MainLayout/components/Topbar.css', importRef: './Topbar.css' },
    { jsx: 'src/modules/auth/Login.jsx', css: 'src/modules/auth/Login.css', importRef: './Login.css' },
  ];

  for (const item of extractedComponents) {
    const cssPath = path.join(projectRoot, item.css);
    const jsxPath = path.join(projectRoot, item.jsx);
    assert.ok(fs.existsSync(cssPath), `Debe existir ${item.css}`);
    const cssCode = fs.readFileSync(cssPath, 'utf8');
    assert.ok(cssCode.includes('@layer components'), `${item.css} debe encapsular reglas en @layer components`);

    const jsxCode = fs.readFileSync(jsxPath, 'utf8');
    assert.ok(jsxCode.includes(`import '${item.importRef}'`), `${item.jsx} debe importar ${item.importRef}`);
    assert.equal(/<style[\s>]/i.test(jsxCode), false, `${item.jsx} no debe contener <style> inline`);
  }

  // 6. Verificar scoping anti-colisión de .qp-support-modal entre Sidebar (oscuro) y Login (claro)
  const sidebarCss = fs.readFileSync(path.join(projectRoot, 'src/layouts/MainLayout/components/Sidebar.css'), 'utf8');
  const loginCss = fs.readFileSync(path.join(projectRoot, 'src/modules/auth/Login.css'), 'utf8');
  assert.ok(sidebarCss.includes('.lum-sidebar .qp-support-modal'), 'Sidebar.css debe acotar .qp-support-modal bajo .lum-sidebar');
  assert.ok(loginCss.includes('.loginScreen .qp-support-modal'), 'Login.css debe acotar .qp-support-modal bajo .loginScreen');

  // 7. Evitar fuga global de selectores desnudos desde parciales de Informes sobre @layer components (Sidebar, Topbar, etc.)
  const informesTokensBasePath = path.join(projectRoot, 'src/modules/informes/styles/tokens-base.css');
  const informesTokensBase = fs.readFileSync(informesTokensBasePath, 'utf8');
  assert.equal(/^[ \t]*button\s*\{/m.test(informesTokensBase), false, 'informes/styles/tokens-base.css no debe definir button { ... } global sin scope');
  assert.equal(/^[ \t]*body\s*\{/m.test(informesTokensBase), false, 'informes/styles/tokens-base.css no debe definir body { ... } global sin scope');
});

test('Ola S3 (styles): Informes modularizado en @layer modules sin styles.scss duplicado y JSX UI <style> extraidos', () => {
  // 1. Verificar eliminación de duplicados legacy (styles.scss y root mobile-table.css)
  for (const rel of [
    'src/modules/informes/styles.scss',
    'src/modules/informes/mobile-table.css',
  ]) {
    assert.equal(
      fs.existsSync(path.join(projectRoot, rel)),
      false,
      `${rel} debe haber sido eliminado tras consolidarse en src/modules/informes/styles/`
    );
  }

  // 2. Verificar barrel puro src/modules/informes/styles.css
  const barrelCode = fs.readFileSync(path.join(projectRoot, 'src/modules/informes/styles.css'), 'utf8');
  const expectedPartials = [
    'tokens-base.css',
    'dashboard-kanban.css',
    'catalog-creator-colab.css',
    'informe-document.css',
    'pos-constructor.css',
    'settings-responsive.css',
    'mobile-table.css',
  ];

  let prevIdx = -1;
  for (const partial of expectedPartials) {
    const idx = barrelCode.indexOf(`@import './styles/${partial}'`);
    assert.ok(idx > prevIdx, `informes/styles.css debe importar ./styles/${partial} en orden`);
    prevIdx = idx;

    const pPath = path.join(projectRoot, 'src/modules/informes/styles', partial);
    assert.ok(fs.existsSync(pPath), `Debe existir src/modules/informes/styles/${partial}`);
    const pCode = readCssWithImports(pPath);
    assert.ok(pCode.includes('@layer modules'), `src/modules/informes/styles/${partial} debe estar dentro de @layer modules`);
  }

  // 3. Verificar weeklyTasks.css encapsulado en @layer modules
  const weeklyCode = fs.readFileSync(path.join(projectRoot, 'src/modules/informes/components/weeklyTasks.css'), 'utf8');
  assert.ok(weeklyCode.includes('@layer modules'), 'weeklyTasks.css debe usar @layer modules');

  // 4. Verificar extracción de <style> UI de ReportsLayout.jsx y TaskPanel.jsx + scoping anti-colisión
  const rlJsx = fs.readFileSync(path.join(projectRoot, 'src/modules/informes/components/ReportsLayout.jsx'), 'utf8');
  const rlCss = fs.readFileSync(path.join(projectRoot, 'src/modules/informes/components/ReportsLayout.css'), 'utf8');
  assert.ok(rlJsx.includes("import './ReportsLayout.css'"), 'ReportsLayout.jsx debe importar ReportsLayout.css');
  assert.equal(/import\s+['"]\.\.\/styles\.scss['"]/.test(rlJsx), false, 'ReportsLayout.jsx no debe importar styles.scss');
  assert.equal(/<style[\s>]/i.test(rlJsx), false, 'ReportsLayout.jsx no debe contener <style> inline');
  assert.ok(rlCss.includes('@layer modules'), 'ReportsLayout.css debe encapsular reglas en @layer modules');
  assert.ok(rlCss.includes('.reports-root .qp-support-modal'), 'ReportsLayout.css debe acotar .qp-support-modal bajo .reports-root');
  assert.ok(rlCss.includes('.reports-root .drawer-nav-item'), 'ReportsLayout.css debe acotar .drawer-nav-item bajo .reports-root');
});

test('Ola S4 (styles): Calendario y Cotizaciones en @layer modules con 6 JSX <style> extraidos', () => {
  const calendarCssFiles = [
    'src/modules/calendar/Calendar.css',
    'src/modules/calendar/components/AppointmentModal.css',
    'src/modules/calendar/components/DesktopTimelineView.css',
    'src/modules/calendar/components/HistoryPanel.css',
    'src/modules/calendar/components/MobileSalonesCalendar.css',
    'src/modules/calendar/components/QuoteModal.css',
    'src/modules/calendar/components/quoteMobile.css',
    'src/modules/calendar/components/reservationBento.css',
    'src/modules/calendar/components/reservationMobile.css',
    'src/modules/calendar/components/sellerSelector.css',
  ];

  for (const rel of calendarCssFiles) {
    const abs = path.join(projectRoot, rel);
    assert.ok(fs.existsSync(abs), `Debe existir ${rel}`);
    const code = readCssWithImports(abs);
    assert.ok(code.includes('@layer modules'), `${rel} debe encapsular reglas en @layer modules`);
  }

  const extractedPairs = [
    { jsx: 'src/modules/calendar/Calendar.jsx', importRef: './Calendar.css' },
    { jsx: 'src/modules/calendar/components/AppointmentModal.jsx', importRef: './AppointmentModal.css' },
    { jsx: 'src/modules/calendar/components/DesktopTimelineView.jsx', importRef: './DesktopTimelineView.css' },
    { jsx: 'src/modules/calendar/components/HistoryPanel.jsx', importRef: './HistoryPanel.css' },
    { jsx: 'src/modules/calendar/components/MobileSalonesCalendar.jsx', importRef: './MobileSalonesCalendar.css' },
    { jsx: 'src/modules/calendar/components/QuoteModal.jsx', importRef: './QuoteModal.css' },
  ];

  for (const pair of extractedPairs) {
    const jsxCode = fs.readFileSync(path.join(projectRoot, pair.jsx), 'utf8');
    assert.ok(jsxCode.includes(`import '${pair.importRef}'`), `${pair.jsx} debe importar ${pair.importRef}`);
    assert.equal(/<style[\s>]/i.test(jsxCode), false, `${pair.jsx} no debe contener <style> inline`);
  }
});

test('Ola S5 (styles): modulos operativos, settings y componentes compartidos en CSS Layers sin <style> UI inline', () => {
  // 1. Componentes compartidos encapsulados en @layer components
  for (const rel of [
    'src/components/bentoSelect.css',
    'src/components/LoadingSpinner.css',
    'src/components/maintenance.css',
    'src/styles/tooltips.css',
  ]) {
    const css = fs.readFileSync(path.join(projectRoot, rel), 'utf8');
    assert.ok(css.includes('@layer components'), `${rel} debe encapsular reglas en @layer components`);
  }

  // 2. Modulos operativos encapsulados en @layer modules
  for (const rel of [
    'src/modules/checklist/PublicChecklistPage.css',
    'src/modules/customers/customers.css',
    'src/modules/posiblesVentas/posiblesVentas.css',
    'src/modules/habitaciones/habitaciones.css',
    'src/modules/autorizaciones/autorizaciones.css',
    'src/modules/reports/styles/bento-base.css',
    'src/modules/reports/styles/mobile-shell.css',
    'src/modules/reports/styles/eventos-institucion.css',
    'src/modules/reports/styles/contabilidad-estados.css',
    'src/modules/reports/styles/ventas-habitaciones.css',
    'src/modules/reports/styles/metas-buttons.css',
    'src/modules/reports/styles/mobile-unified-subreports.css',
    'src/modules/search/search.css',
    'src/modules/settings/settings.css',
  ]) {
    const css = readCssWithImports(path.join(projectRoot, rel));
    assert.ok(css.includes('@layer modules'), `${rel} debe encapsular reglas en @layer modules`);
  }

  // 3. Reglas extraidas consolidadas en parciales de reports.css y settings.css
  const reportsBarrel = fs.readFileSync(path.join(projectRoot, 'src/modules/reports/reports.css'), 'utf8');
  assert.ok(reportsBarrel.includes("@import './styles/bento-base.css'"), 'reports.css debe actuar como barrel modular');
  const reportsCss = fs
    .readdirSync(path.join(projectRoot, 'src/modules/reports/styles'), { recursive: true })
    .filter((f) => String(f).endsWith('.css'))
    .map((f) => fs.readFileSync(path.join(projectRoot, 'src/modules/reports/styles', String(f)), 'utf8'))
    .join('\n');
  assert.ok(reportsCss.includes('.rd-white-input'), 'reports/styles debe consolidar .rd-white-input');
  assert.ok(reportsCss.includes('.rv-white-input'), 'reports/styles debe consolidar .rv-white-input');
  assert.ok(reportsCss.includes('.comm-card'), 'reports/styles debe consolidar .comm-card');
  assert.ok(reportsCss.includes('.occ-card'), 'reports/styles debe consolidar .occ-card');
  assert.equal((reportsCss.match(/@keyframes\s+tooltipFadeIn/g) || []).length, 1, 'reports/styles debe deduplicar @keyframes tooltipFadeIn');

  const settingsCss = readCssWithImports(path.join(projectRoot, 'src/modules/settings/settings.css'));
  assert.ok(settingsCss.includes('.equipo-card'), 'settings.css debe consolidar .equipo-card');
  assert.ok(settingsCss.includes('.settings-data-section'), 'settings.css debe consolidar .settings-data-section');
  assert.ok(settingsCss.includes('.settings-import-grid'), 'settings.css debe consolidar .settings-import-grid');
  assert.ok(settingsCss.includes('.usr-table'), 'settings.css debe consolidar .usr-table');

  // 4. PublicChecklistPage importa CSS externo y no inyecta <style> inline
  const pcpJsx = fs.readFileSync(path.join(projectRoot, 'src/modules/checklist/PublicChecklistPage.jsx'), 'utf8');
  assert.ok(pcpJsx.includes("import './PublicChecklistPage.css'"), 'PublicChecklistPage.jsx debe importar PublicChecklistPage.css');
  assert.equal(/<style[\s>]/i.test(pcpJsx), false, 'PublicChecklistPage.jsx no debe contener <style> inline');

  // 5. Sin <style>{` UI inline restante en Reports/Settings UI JSX
  for (const rel of [
    'src/modules/reports/ReportsDashboard.jsx',
    'src/modules/reports/ReportsEficenciaEventos.jsx',
    'src/modules/reports/ReportsOcupacionBarras.jsx',
    'src/modules/settings/SettingsEquipos.jsx',
    'src/modules/settings/SettingsExport.jsx',
    'src/modules/settings/SettingsImport.jsx',
    'src/modules/settings/SettingsSalones.jsx',
    'src/modules/settings/SettingsUsers.jsx',
  ]) {
    const jsx = fs.readFileSync(path.join(projectRoot, rel), 'utf8');
    assert.equal(/<style>\{`/i.test(jsx), false, `${rel} no debe contener <style> UI inline` );
  }
});

test('Ola S6 (styles): cobertura total @layer en src/, cero SCSS y cero <style> UI inline en JSX', () => {
  function walkSrc(dir, out = []) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walkSrc(full, out);
      else out.push(full);
    }
    return out;
  }

  const allFiles = walkSrc(path.join(projectRoot, 'src'));

  // 1. Cero archivos .scss restantes en src/
  const scssFiles = allFiles.filter((f) => f.endsWith('.scss'));
  assert.deepEqual(scssFiles, [], 'No deben existir archivos .scss en src/');

  // 2. El 100% de archivos .css declara su @layer o es un barrel @import
  const cssFiles = allFiles.filter((f) => f.endsWith('.css'));
  assert.ok(cssFiles.length >= 45, 'Debe existir la jerarquia completa de parciales y estilos de modulo');

  for (const absCss of cssFiles) {
    const rel = path.relative(projectRoot, absCss).replace(/\\/g, '/');
    const isBarrel =
      rel === 'src/styles/layers.css' ||
      rel === 'src/styles/base/index.css' ||
      rel === 'src/styles/base/legacy-core.css' ||
      rel === 'src/styles/base/legacy-quotes-reports.css' ||
      rel === 'src/styles/base/legacy-menus-login.css' ||
      rel === 'src/styles/base/theme-light.css' ||
      rel === 'src/styles/base/theme-modals-quote.css' ||
      rel === 'src/styles/base/responsive-mobile.css' ||
      rel === 'src/modules/calendar/components/quoteMobile.css' ||
      rel === 'src/modules/calendar/components/QuoteModal.css' ||
      rel === 'src/modules/calendar/components/MobileSalonesCalendar.css' ||
      rel === 'src/modules/search/search.css' ||
      rel === 'src/modules/settings/settings.css' ||
      rel === 'src/modules/habitaciones/habitaciones.css' ||
      rel === 'src/modules/informes/styles.css' ||
      rel === 'src/modules/informes/styles/settings-responsive.css' ||
      rel === 'src/modules/informes/styles/catalog-creator-colab.css' ||
      rel === 'src/modules/informes/styles/pos-constructor.css' ||
      rel === 'src/modules/informes/styles/informe-document.css' ||
      rel === 'src/modules/reports/styles/contabilidad-estados.css' ||
      rel === 'src/modules/reports/styles/mobile-shell.css' ||
      rel === 'src/modules/reports/reports.css';
    if (isBarrel) continue;
    const content = fs.readFileSync(absCss, 'utf8');
    assert.match(
      content,
      /@layer\s+(tokens|base\.(legacy|theme|responsive)|components|modules|utilities)\b/,
      `${rel} debe declarar su capa CSS (@layer)`
    );
  }

  // 3. Cero <style>{...}</style> UI inline restantes en JSX/JS (salvo plantillas print/runtime identificadas)
  const allowedPrintOrRuntimeFiles = new Set([
    'src/modules/informes/pages/InformeView.jsx',
    'src/modules/informes/pages/kanban/kanbanExport.js',
    'src/modules/reports/ReportsComisiones.jsx',
    'src/modules/reports/contabilidad/contabilidadExportPrint.js',
    'src/modules/reports/ReportsProyeccionMetas.jsx',
    'src/modules/reports/ventas/ventasExportPrint.js',
    'src/modules/settings/SettingsChecklist.jsx',
    'src/modules/settings/settingsDataUtils.js',
    'src/utils/print/printMenuMontaje.js',
    'src/utils/print/printQuoteDocument.js',
    'src/utils/print/printQuoteHtmlTemplate.js',
  ]);

  const jsFiles = allFiles.filter((f) => /\.(js|jsx)$/.test(f));
  for (const absJs of jsFiles) {
    const rel = path.relative(projectRoot, absJs).replace(/\\/g, '/');
    if (allowedPrintOrRuntimeFiles.has(rel)) continue;
    const code = fs.readFileSync(absJs, 'utf8');
    assert.equal(/<style[\s>]/i.test(code), false, `${rel} no debe contener <style> inline`);
  }
});
