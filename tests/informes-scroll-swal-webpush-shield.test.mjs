import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';

const ROOT = resolve(process.cwd());
const read = (rel) => readFileSync(resolve(ROOT, rel), 'utf8');

function walkFiles(dir, exts = ['.js', '.jsx']) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      out.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => full.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

describe('Blindaje 1: Cero onclick="Swal..." inline en todo src/', () => {
  it('no debe existir ningún onclick="Swal..." en archivos .js/.jsx de src/', () => {
    const files = walkFiles(resolve(ROOT, 'src'));
    const offenders = [];
    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      if (/onclick\s*=\s*["']\s*Swal\./i.test(content)) {
        offenders.push(file.replace(ROOT + '\\', '').replace(ROOT + '/', ''));
      }
    }
    assert.deepEqual(offenders, [], `Se encontraron handlers inline onclick="Swal..." en: ${offenders.join(', ')}`);
  });

  it('useQuoteCatalogAndBackup.js importa Swal y enlaza botones de cierre vía didOpen', () => {
    const src = read('src/modules/calendar/components/quoteModal/hooks/useQuoteCatalogAndBackup.js');
    assert.match(src, /import\s+Swal\s+from\s+['"]sweetalert2['"]/);
    assert.match(src, /data-swal-close="1"/);
    assert.match(src, /didOpen:\s*bindSwalCloseButtons/);
  });
});

describe('Blindaje 2: Higiene de scroll en Kanban / Informes y modales', () => {
  it('ReportsLayout.jsx limpia clases huérfanas de SweetAlert2/QuoteModal y overflow en cada cambio de ruta sin setInterval', () => {
    const src = read('src/modules/informes/components/ReportsLayout.jsx');
    assert.match(src, /import\s+Swal\s+from\s+['"]sweetalert2['"]/);
    assert.match(src, /'swal2-shown'/);
    assert.match(src, /'quoteModeOpen'/);
    assert.match(src, /Swal\.isVisible\(\)/);
    assert.match(src, /window\.addEventListener\(['"]pageshow['"]/);
    assert.match(src, /window\.addEventListener\(['"]popstate['"]/);
    assert.match(src, /\},\s*\[location\.pathname\]\);/);
    assert.doesNotMatch(src, /setInterval\s*\(/);
  });

  it('ImageLightboxModal.jsx marca data-scroll-lock-modal y nunca restaura "hidden" al cerrar', () => {
    const src = read('src/modules/informes/components/ImageLightboxModal.jsx');
    assert.match(src, /data-scroll-lock-modal="true"/);
    assert.match(src, /prevOverflow\s*&&\s*prevOverflow\s*!==\s*['"]hidden['"]/);
    assert.match(src, /document\.documentElement\.style\.overflow\s*=\s*['"]['"]/);
  });

  it('SettingsChecklist.jsx limpia overflow en body/html y clases swal2-shown huérfanas al cerrar', () => {
    const src = read('src/modules/settings/SettingsChecklist.jsx');
    assert.match(src, /document\.body\.classList\.remove\(['"]swal2-shown['"]/);
    assert.match(src, /document\.documentElement\.style\.overflow\s*=\s*['"]['"]/);
  });
});

describe('Blindaje 3: Deduplicación y cooldown de WebPush (anti-ráfaga)', () => {
  it('AuthContext.jsx evita recrear estado user idéntico en focus/storage y depende de clave primitiva para WebPush', () => {
    const src = read('src/modules/informes/context/AuthContext.jsx');
    assert.match(src, /setToken\(prev\s*=>\s*\(prev\s*===\s*next\.token\s*\?\s*prev\s*:\s*next\.token\)\)/);
    assert.match(src, /JSON\.stringify\(prev\)\s*===\s*JSON\.stringify\(next\.user\)/);
    assert.match(src, /const\s+activeUserKey\s*=/);
    assert.match(src, /\},\s*\[activeUserKey,\s*token\]\);/);
  });

  it('webPushService.js deduplica llamadas concurrentes, aplica cooldown y envía 1 solo POST', async () => {
    const src = read('src/services/webPushService.js');
    assert.match(src, /SYNC_COOLDOWN_MS/);
    assert.match(src, /inFlightSubscribePromise/);
    assert.doesNotMatch(src, /Promise\.allSettled\(\[\s*fetch\([^)]*\/api\/webpush\/save-subscription/s);

    // Prueba de comportamiento real con entorno mockeado
    const fetchCalls = [];
    const origWindow = globalThis.window;
    const origNavigator = globalThis.navigator;
    const origNotification = globalThis.Notification;
    const origLocalStorage = globalThis.localStorage;
    const origFetch = globalThis.fetch;

    const fakeSubscription = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/test-sub-123',
      toJSON: () => ({
        endpoint: 'https://fcm.googleapis.com/fcm/send/test-sub-123',
        keys: { p256dh: 'abc', auth: 'def' },
      }),
    };

    try {
      globalThis.window = {
        PushManager: function PushManager() {},
        Notification: { permission: 'granted' },
        atob: (s) => Buffer.from(s, 'base64').toString('binary'),
      };
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: {
          serviceWorker: {
            ready: Promise.resolve({
              pushManager: {
                getSubscription: async () => fakeSubscription,
              },
            }),
          },
        },
      });
      globalThis.Notification = { permission: 'granted' };
      globalThis.localStorage = {
        getItem: (k) => (k === 'token' ? 'eyJhbGciOiJIUzI1NiJ9.mocktoken1234567890' : null),
      };
      globalThis.fetch = async (url, opts = {}) => {
        fetchCalls.push({ url: String(url), method: opts.method || 'GET' });
        return { ok: true, status: 200, json: async () => ({ ok: true }) };
      };

      const mod = await import(`../src/services/webPushService.js?test=${Date.now()}`);

      // 5 llamadas concurrentes + 3 llamadas secuenciales deben producir EXACTAMENTE 1 POST a /api/push/subscribe
      await Promise.all([
        mod.requestNotificationPermissionAndSubscribe(),
        mod.requestNotificationPermissionAndSubscribe(),
        mod.requestNotificationPermissionAndSubscribe(),
        mod.requestNotificationPermissionAndSubscribe(),
        mod.requestNotificationPermissionAndSubscribe(),
      ]);
      await mod.requestNotificationPermissionAndSubscribe();
      await mod.requestNotificationPermissionAndSubscribe();
      await mod.requestNotificationPermissionAndSubscribe();

      assert.equal(fetchCalls.length, 1, `Esperaba 1 solo fetch, se ejecutaron ${fetchCalls.length}: ${JSON.stringify(fetchCalls)}`);
      assert.equal(fetchCalls[0].method, 'POST');
      assert.match(fetchCalls[0].url, /\/api\/push\/subscribe$/);
    } finally {
      globalThis.window = origWindow;
      if (origNavigator !== undefined) {
        Object.defineProperty(globalThis, 'navigator', { configurable: true, value: origNavigator });
      }
      globalThis.Notification = origNotification;
      globalThis.localStorage = origLocalStorage;
      globalThis.fetch = origFetch;
    }
  });
});

describe('Blindaje 4: Cero GET /api/state desde Informes y SettingsChecklist', () => {
  it('ningún archivo dentro de src/modules/informes/ importa ni invoca loadState', () => {
    const files = walkFiles(resolve(ROOT, 'src/modules/informes'));
    const offenders = [];
    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      if (/\bloadState\b|\bloadCrmState\b/.test(content)) {
        offenders.push(file.replace(ROOT + '\\', '').replace(ROOT + '/', ''));
      }
    }
    assert.deepEqual(offenders, [], `Archivos de Informes aún usan loadState/loadCrmState: ${offenders.join(', ')}`);
  });

  it('SettingsChecklist.jsx usa snapshot síncrono + endpoints atómicos en lugar de loadState()', () => {
    const src = read('src/modules/settings/SettingsChecklist.jsx');
    assert.doesNotMatch(src, /\bloadState\b/);
    assert.doesNotMatch(src, /await\s+loadCrmState\s*\(/);
    assert.match(src, /getCachedStateSnapshot\(\)/);
    assert.match(src, /getSettingApi\(['"]pastEventEditGraceDays['"]/);
    assert.match(src, /\/reservation/);
  });

  it('OrdenTiemposEditor y Configuracion consultan fetchInformeConfig() en lugar de GET /api/state', () => {
    const ordenSrc = read('src/modules/informes/components/OrdenTiemposEditor.jsx');
    const configSrc = read('src/modules/informes/pages/Configuracion.jsx');
    assert.match(ordenSrc, /fetchInformeConfig\(\)/);
    assert.match(configSrc, /fetchInformeConfig\(\)/);
  });

  it('stateService.js exporta getCachedStateSnapshot() de forma síncrona', () => {
    const src = read('src/services/stateService.js');
    assert.match(src, /export\s+function\s+getCachedStateSnapshot\s*\(\)/);
  });
});

describe('Blindaje 5: Tarjetas Kanban en tablets (sin desborde de icono de mensajes)', () => {
  it('EventCard.jsx y dashboard-kanban.css unifican event-action-primary/event-action-icon con calibración tablet 769px-1366px', () => {
    const cardSrc = read('src/modules/informes/components/EventCard.jsx');
    const cssSrc = read('src/modules/informes/styles/dashboard-kanban.css');

    assert.match(cardSrc, /className="event-action-primary"/);
    assert.match(cardSrc, /className=\{`event-action-icon notas-btn/);
    assert.doesNotMatch(cardSrc, /style=\{\{flexShrink:0\}\}/);

    assert.match(cssSrc, /@media \(min-width: 769px\) and \(max-width: 1366px\)/);
    assert.match(cssSrc, /\.event-actions \.event-action-icon/);
    assert.match(cssSrc, /flex:\s*0 0 28px;/);
  });
});
