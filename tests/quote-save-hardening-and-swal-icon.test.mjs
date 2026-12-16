import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import pool from '../backend/src/config/db.js';
import {
  saveEventQuote,
  sanitizeQuoteForPersistence,
  computeQuoteFinancialTotals,
} from '../backend/src/services/eventsQuoteService.js';
import {
  sanitizeQuoteForStorage,
  sanitizeQuoteVersionSnapshot,
  quoteSnapshot,
  formatQuoteSaveErrorMessage,
} from '../src/modules/calendar/components/quoteModal/quoteModalUtils.js';

const ROOT_DIR = process.cwd();

after(async () => {
  await pool.end();
});

test('CSS SweetAlert2: corrige deformación de icono X globalmente con content-box y escala proporcional en em', () => {
  const quoteMobile3 = fs.readFileSync(
    path.join(ROOT_DIR, 'src/modules/calendar/components/quoteMobile/part-03.css'),
    'utf8'
  );
  assert.equal(
    /\.qav-swal-popup\s+\.swal2-icon\s*\{[^}]*width:\s*52px/i.test(quoteMobile3),
    false,
    'quoteMobile/part-03.css no debe forzar width: 52px fijo que deforma la X de SweetAlert2'
  );
  assert.ok(
    quoteMobile3.includes('box-sizing: content-box !important;') &&
      quoteMobile3.includes('width: 5em !important;') &&
      quoteMobile3.includes('font-size: 11px !important;'),
    'quoteMobile/part-03.css debe escalar .swal2-icon mediante font-size manteniendo 5em y content-box'
  );

  const legacy6 = fs.readFileSync(
    path.join(ROOT_DIR, 'src/styles/base/legacy-menus-login/part-06.css'),
    'utf8'
  );
  assert.equal(
    /\.swal2-icon\s*\{[^}]*transform:\s*scale\(0\.85\)/i.test(legacy6),
    false,
    'legacy-menus-login/part-06.css no debe aplicar transform: scale(0.85) que choca con la animación de SweetAlert2'
  );

  const utilities = fs.readFileSync(path.join(ROOT_DIR, 'src/styles/utilities.css'), 'utf8');
  assert.ok(
    utilities.includes('.swal2-popup:not(.swal2-toast):not(.swal-ios-toast) .swal2-icon') &&
      utilities.includes('box-sizing: content-box !important;'),
    'utilities.css debe proteger box-sizing: content-box y geometría 5em de iconos SweetAlert2'
  );
});

test('Utilidades frontend: eliminan advances/Base64/advanceLogs de versiones y diagnostican Failed to fetch en español', () => {
  const fakeBase64 = 'data:image/jpeg;base64,' + 'A'.repeat(20000);
  const bloatedQuote = {
    code: 'COT-999',
    version: 2,
    items: [{ rowId: 'r1', name: 'Salón', qty: 1, price: 1500 }],
    advances: [{ id: 'adv_1', amount: 500, evidenceDataUrl: fakeBase64 }],
    advanceLogs: Array.from({ length: 50 }, (_, i) => ({ id: `log_${i}`, change: 'abono' })),
    versions: [
      {
        version: 1,
        items: [{ rowId: 'r1', name: 'Salón', qty: 1, price: 1200 }],
        advances: [{ id: 'adv_1', amount: 500, evidenceDataUrl: fakeBase64 }],
        advanceLogs: [{ id: 'log_0', change: 'abono' }],
        versions: [{ version: 0 }],
      },
    ],
  };

  const clean = sanitizeQuoteForStorage(bloatedQuote);
  assert.equal('advances' in clean, false);
  assert.equal('advanceLogs' in clean, false);
  assert.equal('advances' in clean.versions[0], false);
  assert.equal('advanceLogs' in clean.versions[0], false);
  assert.equal('versions' in clean.versions[0], false);
  assert.ok(JSON.stringify(clean).length < 500, 'El JSON limpio debe ser ligero y sin Base64');

  const snap1 = quoteSnapshot(bloatedQuote);
  const snap2 = quoteSnapshot({ ...bloatedQuote, advances: [], advanceLogs: [], versions: [] });
  assert.equal(snap1, snap2, 'quoteSnapshot debe ignorar versions, advances y advanceLogs para no bloquear el hilo UI');

  const verClean = sanitizeQuoteVersionSnapshot(bloatedQuote);
  assert.equal('versions' in verClean, false);
  assert.equal('advances' in verClean, false);

  assert.match(formatQuoteSaveErrorMessage({ message: 'Failed to fetch', status: 0, code: 'NETWORK_ERROR' }), /No se pudo conectar/i);
  assert.match(formatQuoteSaveErrorMessage({ code: 'OFFLINE_ERROR', status: 0 }), /Sin conexión a internet/i);
  assert.match(formatQuoteSaveErrorMessage({ code: 'TIMEOUT_ERROR', status: 0 }), /tiempo de espera agotado/i);
  assert.match(formatQuoteSaveErrorMessage({ status: 413 }), /tamaño permitido/i);
});

test('saveEventQuote en MariaDB: valida existencia 404, sanea tipos/VARCHAR, elimina Base64/advanceLogs y evita reescribir versiones históricas', async () => {
  const testEventId = `tq_${Date.now().toString().slice(-10)}`;

  try {
    // 1. Evento inexistente -> 404 limpio en vez de 500 FK
    await assert.rejects(
      () => saveEventQuote('evt_no_existe_99999', { quote: { items: [] } }),
      (err) => {
        assert.equal(err.status, 404);
        assert.equal(err.code, 'EVENT_NOT_FOUND');
        return true;
      }
    );

    // Crear reserva temporal en eventos
    await pool.query(
      `INSERT INTO eventos (id, id_grupo, nombre, nombre_salon, fecha_evento, hora_inicio, hora_fin, estado)
       VALUES (?, ?, ?, ?, '2026-12-20', '08:00:00', '12:00:00', 'Reserva sin Cotizacion')`,
      [testEventId, testEventId, 'Evento Test Quote Shield', 'Salón Test']
    );

    const fakeBase64 = 'data:image/png;base64,' + 'B'.repeat(25000);
    const longPhone = '5555-1234 / '.repeat(15); // > 80 chars
    const longNit = 'NIT-123456789-'.repeat(10); // > 64 chars
    const longPay = 'Transferencia Bancaria, Depósito, Tarjeta, Cheque, Efectivo, Crédito Corporativo '.repeat(3); // > 120 chars

    // 2. Guardado v1 con campos borde (people texto, NaN en descuento, strings largos y Base64/advanceLogs inflados)
    const v1 = await saveEventQuote(testEventId, {
      status: '1er Cotizacion',
      quote: {
        code: 'COT-TEST-1',
        version: 1,
        companyName: 'Empresa Test S.A.',
        contact: 'Ana López',
        phone: longPhone,
        nit: longNit,
        paymentType: longPay,
        people: '50 pax aprox',
        eventDate: '2026-12-20',
        docDate: '2026-12-16',
        discountType: 'AMOUNT',
        discountValue: 'not-a-number',
        tipType: 'PERCENT',
        tipValue: 10,
        advances: [{ id: 'adv_x', amount: 500, evidenceDataUrl: fakeBase64 }],
        advanceLogs: [{ id: 'log_x', change: 'abono' }],
        items: [
          {
            rowId: 'row_1',
            serviceId: 'srv_very_long_custom_service_identifier_exceeding_30_chars',
            name: 'Desayuno Ejecutivo',
            qty: 50,
            price: 120,
            quantityMode: 'POR_PERSONA_LARGO',
            serviceDate: '2026-12-20',
          },
        ],
        versions: [
          {
            version: 1,
            items: [{ rowId: 'row_1', name: 'Desayuno Ejecutivo', qty: 50, price: 120 }],
            advances: [{ id: 'adv_x', amount: 500, evidenceDataUrl: fakeBase64 }],
            advanceLogs: [{ id: 'log_x', change: 'abono' }],
          },
        ],
      },
    });

    assert.equal(v1.id, testEventId);
    assert.equal('advances' in v1.quote, false);
    assert.equal('advanceLogs' in v1.quote, false);

    // Verificar valores en MariaDB
    const [[cotRow]] = await pool.query(
      'SELECT personas, telefono, nit, tipo_pago, subtotal, propina_monto, total_neto, json_crudo FROM cotizaciones_evento WHERE id_evento = ?',
      [testEventId]
    );
    assert.equal(cotRow.personas, 50, 'Debe extraer entero 50 de "50 pax aprox" sin NaN');
    assert.equal(cotRow.telefono.length, 80, 'Columna espejo telefono recortada a VARCHAR(80)');
    assert.equal(cotRow.nit.length, 64, 'Columna espejo nit recortada a VARCHAR(64)');
    assert.equal(cotRow.tipo_pago.length, 120, 'Columna espejo tipo_pago recortada a VARCHAR(120)');
    assert.equal(Number(cotRow.subtotal), 6000);
    assert.equal(Number(cotRow.propina_monto), 600);
    assert.equal(Number(cotRow.total_neto), 6600);
    assert.equal(cotRow.json_crudo.includes('data:image'), false, 'json_crudo nunca debe contener Base64 de anticipos');
    assert.equal(cotRow.json_crudo.includes('advanceLogs'), false, 'json_crudo nunca debe contener advanceLogs');

    const parsedJson = JSON.parse(cotRow.json_crudo);
    assert.equal(parsedJson.phone, longPhone, 'json_crudo debe preservar el texto completo sin truncar');

    // 3. Guardado v2: verificar que v1 en cotizacion_versiones_evento NO se reescribe si ya existe
    await pool.query(
      "UPDATE cotizacion_versiones_evento SET cotizado_en_iso = 'PRESERVED_V1' WHERE id_evento = ? AND version_num = 1",
      [testEventId]
    );

    await saveEventQuote(testEventId, {
      status: 'Seguimiento',
      quote: {
        ...v1.quote,
        version: 2,
        items: [{ rowId: 'row_1', name: 'Desayuno Ejecutivo', qty: 60, price: 120 }],
        versions: [
          { version: 1, items: [{ rowId: 'row_1', name: 'Desayuno Ejecutivo', qty: 50, price: 120 }], tipType: 'PERCENT', tipValue: 10 },
          { version: 2, items: [{ rowId: 'row_1', name: 'Desayuno Ejecutivo', qty: 60, price: 120 }], tipType: 'PERCENT', tipValue: 10 },
        ],
      },
    });

    const [verRows] = await pool.query(
      'SELECT version_num, cotizado_en_iso, total_neto FROM cotizacion_versiones_evento WHERE id_evento = ? ORDER BY version_num ASC',
      [testEventId]
    );
    assert.equal(verRows.length, 2);
    assert.equal(verRows[0].cotizado_en_iso, 'PRESERVED_V1', 'La versión histórica 1 no debe reescribirse al guardar v2');
    assert.equal(Number(verRows[1].total_neto), 7920);
  } finally {
    await pool.query('DELETE FROM cotizacion_versiones_evento WHERE id_evento = ?', [testEventId]);
    await pool.query('DELETE FROM eventos WHERE id = ?', [testEventId]);
  }
});

test('Contrato red y sockets: timeout AbortController, 2 reintentos con backoff y sin recarga monolítica de /api/state', () => {
  const apiSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/services/api.js'), 'utf8');
  assert.ok(apiSrc.includes('timeoutMs') && apiSrc.includes('AbortController'), 'api.js debe soportar timeout con AbortController');
  assert.ok(apiSrc.includes('TIMEOUT_ERROR') && apiSrc.includes('OFFLINE_ERROR'), 'api.js debe distinguir TIMEOUT_ERROR y OFFLINE_ERROR');

  const eventSvcSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/services/eventService.js'), 'utf8');
  assert.ok(eventSvcSrc.includes('timeoutMs: 20000'), 'eventService.saveQuote debe usar timeout de 20s');
  assert.ok(eventSvcSrc.includes('[800, 2000]'), 'eventService.saveQuote debe reintentar hasta 2 veces con backoff');

  const syncSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'src/modules/calendar/components/quoteModal/hooks/useQuoteSyncAndDrafts.js'),
    'utf8'
  );
  const stateUpdatedIdx = syncSrc.indexOf("socketService.on('state-updated'");
  const stateUpdatedBlock = syncSrc.slice(stateUpdatedIdx, stateUpdatedIdx + 1200);
  assert.equal(
    stateUpdatedBlock.includes('loadCrmState({ cacheBust: true })'),
    false,
    'useQuoteSyncAndDrafts no debe disparar loadCrmState monolítico en cada state-updated'
  );
  assert.ok(stateUpdatedBlock.includes('getCompaniesApi') && stateUpdatedBlock.includes('getEventAdvancesApi'));

  const mainLayoutSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/layouts/MainLayout/MainLayout.jsx'), 'utf8');
  assert.ok(mainLayoutSrc.includes("entityType === 'advances'"), 'MainLayout debe excluir advances de scheduleFullStateReload');

  // Verificar helper puro computeQuoteFinancialTotals con valores NaN/extremos
  const safeTotals = computeQuoteFinancialTotals({
    items: [{ qty: 'abc', price: 100 }, { qty: 2, price: 50 }],
    discountType: 'PERCENT',
    discountValue: 150,
    tipType: 'PERCENT',
    tipValue: 'bad',
  });
  assert.equal(safeTotals.subtotal, 100);
  assert.equal(safeTotals.discountAmount, 100);
  assert.equal(safeTotals.total, 0);
  assert.ok(typeof sanitizeQuoteForPersistence === 'function');
});
