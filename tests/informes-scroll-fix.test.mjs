import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const projectRoot = process.cwd();

test('Verificación de corrección de scroll, portal de checklist y layout de ConstructorInforme', async (t) => {
  await t.test('SettingsChecklist.jsx protege el portal y el ciclo de vida del scroll', () => {
    const filePath = path.join(projectRoot, 'src/modules/settings/SettingsChecklist.jsx');
    const modalPath = path.join(projectRoot, 'src/modules/settings/checklist/ChecklistModalContent.jsx');
    const content = fs.readFileSync(filePath, 'utf8') + '\n' + fs.readFileSync(modalPath, 'utf8');

    // 1. El portal de modalContent solo se monta si isOpen es true
    assert.match(
      content,
      /\{isOpen\s*&&\s*ReactDOM\.createPortal\(modalContent,\s*document\.body\)\}/,
      'SettingsChecklist debe montar modalContent en portal solo cuando isOpen es true'
    );

    // 2. El backdrop tiene atributo hidden={!isOpen}
    assert.match(
      content,
      /id="eventChecklistBackdrop"\s+hidden=\{!isOpen\}/,
      'SettingsChecklist debe tener hidden={!isOpen} en #eventChecklistBackdrop'
    );

    // 3. El hook useEffect limpia styleElRef en unmount y restaura overflow
    assert.match(
      content,
      /document\.body\.style\.overflow\s*=\s*'';\s*document\.documentElement\.style\.overflow\s*=\s*'';/,
      'SettingsChecklist debe resetear overflow del body y documentElement en cleanup'
    );

    // 4. No debe tener el timer arbitrario de 2000ms
    assert.doesNotMatch(
      content,
      /setTimeout\(\(\)\s*=>\s*\{\s*document\.body\.style\.overflow\s*=\s*'';\s*\},\s*2000\)/,
      'SettingsChecklist no debe contener setTimeout de 2000ms para resetear overflow'
    );
  });

  await t.test('utilities.css blinda los backdrops ocultos con display: none !important', () => {
    const filePath = path.join(projectRoot, 'src/styles/utilities.css');
    const content = fs.readFileSync(filePath, 'utf8');

    assert.match(
      content,
      /#checklistTemplateBackdrop\[hidden\],\s*#eventChecklistBackdrop\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/,
      'utilities.css debe forzar display: none !important cuando el backdrop tiene [hidden]'
    );
  });

  await t.test('ReportsLayout.jsx erradica el reseteo periódico por timer y oculta el botón flotante en desktop', () => {
    const filePath = path.join(projectRoot, 'src/modules/informes/components/ReportsLayout.jsx');
    const content = fs.readFileSync(filePath, 'utf8');

    // 1. Detección de vista POS
    assert.match(
      content,
      /const isPosView = location\.pathname\.startsWith\('\/informe\/pos'\) \|\| location\.pathname\.startsWith\('\/informe\/create'\);/,
      'ReportsLayout debe detectar rutas del constructor de informe POS'
    );

    // 2. Inclusión de is-pos-view en la clase del shell
    assert.match(
      content,
      /\$\{isPosView \? ' is-pos-view' : ''\}/,
      'ReportsLayout debe inyectar la clase is-pos-view al shell'
    );

    // 3. Eliminación del setInterval de 2000ms que saboteaba el scroll
    assert.doesNotMatch(
      content,
      /setInterval\(\(\)\s*=>\s*\{\s*document\.body\.style\.overflow\s*=\s*'';/,
      'ReportsLayout no debe contener el setInterval de 2000ms que mutaba el overflow del body'
    );

    // 4. Renderizado condicional del botón de hamburguesa flotante solo en mobile y fuera de la vista POS
    assert.match(
      content,
      /\{isMobile\s*&&\s*!isPosView\s*&&\s*\(\s*<button\s+className=\{`mobile-hamburger-btn/,
      'ReportsLayout solo debe montar el botón flotante en mobile cuando no está en vista POS para no obstruir el botón Guardar'
    );

    // 5. Estilo CSS para ocultar el botón flotante en desktop (>= 768px)
    assert.match(
      content,
      /@media \(min-width: 768px\)\s*\{\s*\.reports-root \.mobile-hamburger-btn,\s*\.informes-shell \.mobile-hamburger-btn\s*\{\s*display:\s*none\s*!important;\s*\}\s*\}/,
      'ReportsLayout debe ocultar con display: none !important el botón flotante en desktop'
    );
  });

  await t.test('ReportsLayout.css contiene CSS perfectamente balanceado en @layer modules y arquitectura de header 2-tier', () => {
    const jsxPath = path.join(projectRoot, 'src/modules/informes/components/ReportsLayout.jsx');
    const cssPath = path.join(projectRoot, 'src/modules/informes/components/ReportsLayout.css');
    const jsx = fs.readFileSync(jsxPath, 'utf8');
    assert.ok(jsx.includes("import './ReportsLayout.css';"), 'ReportsLayout.jsx debe importar ReportsLayout.css');
    assert.equal(/<style[\s>]/i.test(jsx), false, 'ReportsLayout.jsx no debe contener bloques <style> inline');

    const css = fs.readFileSync(cssPath, 'utf8');
    assert.ok(css.includes('@layer modules'), 'ReportsLayout.css debe encapsular estilos en @layer modules');
    let depth = 0;
    let minDepth = 0;
    for (let i = 0; i < css.length; i++) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}') {
        depth--;
        if (depth < minDepth) minDepth = depth;
      }
    }
    assert.strictEqual(depth, 0, 'ReportsLayout.css debe tener balance de llaves perfecto (depth = 0)');
    assert.strictEqual(minDepth, 0, 'ReportsLayout.css nunca debe cerrar más llaves de las abiertas (minDepth = 0)');

    // 2. Arquitectura de cabecera de 2 niveles (2-tier)
    assert.match(
      css,
      /\.informes-shell\s+\.app-header\s*\{[^}]*flex-direction:\s*column\s*!important;/,
      'ReportsLayout.css debe forzar flex-direction: column en .app-header'
    );
  });

  await t.test('ConstructorInforme.jsx no contiene padding-left hardcodeado que distorsione los botones', () => {
    const filePath = path.join(projectRoot, 'src/modules/informes/pages/ConstructorInforme.jsx');
    const content = fs.readFileSync(filePath, 'utf8');

    assert.doesNotMatch(
      content,
      /className="pos-bottom-actions"\s+style=\{\{paddingLeft:\s*'5rem'\}\}/,
      'ConstructorInforme no debe tener el padding-left hardcodeado de 5rem en pos-bottom-actions'
    );
  });

  await t.test('parciales CSS de Informes calibran la vista POS a 100vh en desktop y desbloquean kanban-board sin styles.scss', () => {
    const scssPath = path.join(projectRoot, 'src/modules/informes/styles.scss');
    assert.equal(fs.existsSync(scssPath), false, 'styles.scss redundante debe haber sido eliminado en Ola S3');

    const readCssBarrel = (relPath) => {
      const abs = path.join(projectRoot, relPath);
      const code = fs.readFileSync(abs, 'utf8');
      const dir = path.dirname(abs);
      const parts = [...code.matchAll(/@import\s+['"]\.\/([^'"]+)['"]\s*;/g)].map((m) =>
        fs.readFileSync(path.join(dir, m[1]), 'utf8')
      );
      return parts.length ? `${code}\n${parts.join('\n')}` : code;
    };
    const tokensCss = readCssBarrel('src/modules/informes/styles/tokens-base.css');
    const posCss = readCssBarrel('src/modules/informes/styles/pos-constructor.css');
    const kanbanCss = readCssBarrel('src/modules/informes/styles/dashboard-kanban.css');
    const settingsCss = readCssBarrel('src/modules/informes/styles/settings-responsive.css');
    const layoutCss = fs.readFileSync(path.join(projectRoot, 'src/modules/informes/components/ReportsLayout.css'), 'utf8');

    // 1. .pos-ticket-body permite scroll interno y no expande el viewport
    assert.match(
      posCss,
      /\.pos-ticket-body\s*\{[^}]*overflow-y:\s*auto;/,
      'pos-constructor.css debe definir overflow-y: auto en pos-ticket-body'
    );
    assert.match(
      posCss,
      /\.pos-ticket-body\s*\{[^}]*min-height:\s*0;/,
      'pos-constructor.css debe definir min-height: 0 en pos-ticket-body'
    );

    // 2. .kanban-board no debe tener overflow-y: hidden que atrape el scroll de la rueda
    assert.doesNotMatch(
      kanbanCss,
      /\.kanban-board\s*\{[^}]*overflow-y:\s*hidden;/,
      'dashboard-kanban.css no debe contener overflow-y: hidden en kanban-board'
    );

    // 3. .informes-shell.is-pos-view calibra el viewport desktop
    assert.match(
      settingsCss,
      /\.informes-shell\.is-pos-view\s*\{[^}]*height:\s*100vh\s*!important;/,
      'settings-responsive.css debe fijar 100vh en desktop para is-pos-view'
    );
    assert.match(
      settingsCss,
      /\.informes-shell\.is-pos-view\s*\{[^}]*overflow:\s*hidden\s*!important;/,
      'settings-responsive.css debe evitar scroll de ventana en desktop para is-pos-view'
    );

    // 4. Arquitectura 2-tier en styles/tokens-base.css y ReportsLayout.css
    assert.match(
      tokensCss,
      /\.informes-shell\s+\.app-header\s*\{[^}]*flex-direction:\s*column\s*!important;/,
      'tokens-base.css debe blindar flex-direction: column en .app-header'
    );
    assert.match(
      layoutCss,
      /\.informes-shell\s+\.app-header\s*\{[^}]*flex-direction:\s*column\s*!important;/,
      'ReportsLayout.css debe blindar flex-direction: column en .app-header'
    );
  });
});
