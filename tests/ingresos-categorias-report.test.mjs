import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  buildIngresosCategoriasReport,
  filterAndGroupServiceItems,
  mapServiceCategoryToBucket,
} from '../src/modules/reports/ingresosCategorias/ingresosCategoriasUtils.js';

const ROOT_DIR = process.cwd();

test('mapServiceCategoryToBucket clasifica correctamente Alimentos, Hospedaje JDL, Terceros y Misceláneos', () => {
  assert.equal(mapServiceCategoryToBucket('Alimentos y Bebidas', 'Almuerzo Ejecutivo'), 'alimentosBebidas');
  assert.equal(mapServiceCategoryToBucket('Habitaciones', 'Habitación Doble Vista al Lago'), 'hospedajeJdl');
  assert.equal(mapServiceCategoryToBucket('Hospedaje de Terceros', 'Hotel Externo'), 'hospedajeTerceros');
  assert.equal(mapServiceCategoryToBucket('Hospedaje', 'Habitación 3ros'), 'hospedajeTerceros');
  assert.equal(mapServiceCategoryToBucket('Equipo Audiovisual', 'Proyector HD'), 'miscelaneos');
  assert.equal(mapServiceCategoryToBucket('', 'Noche de hospedaje estándar'), 'hospedajeJdl');
});

test('buildIngresosCategoriasReport distribuye ítem por ítem (sin absorber habitaciones en alimentos) y prorratea descuentos al centavo', () => {
  const users = [
    { id: 'u1', fullName: 'María López', role: 'vendedor' },
    { id: 'u2', fullName: 'Carlos Méndez', role: 'vendedor' },
  ];

  const events = [
    // Evento multi-día en noviembre con Alimentos + Habitaciones JDL + Audio y 10% de descuento
    {
      id: 'evt_nov_1',
      groupId: 'evt_nov_1',
      name: 'Congreso Médico Nacional',
      salon: 'Salón Atitlán',
      date: '2026-11-12',
      status: 'Confirmado',
      userId: 'u1',
      quote: {
        currency: 'GTQ',
        subtotal: 100000,
        discountAmount: 10000,
        total: 90000,
        items: [
          { name: 'Banquete Almuerzo VIP', category: 'Alimentos & Bebidas', qty: 100, price: 700, serviceDate: '2026-11-12' }, // 70,000 -> neto 63,000
          { name: 'Habitación Estándar Doble', category: 'Habitaciones', qty: 20, price: 1000, serviceDate: '2026-11-12' }, // 20,000 -> neto 18,000
          { name: 'Sonido Profesional', category: 'Misceláneos', qty: 1, price: 10000, serviceDate: '2026-11-13' }, // 10,000 -> neto 9,000
        ],
      },
    },
    // Día 2 del mismo grupo (debe deduplicarse sin duplicar ingresos)
    {
      id: 'evt_nov_1_s1_20261113',
      groupId: 'evt_nov_1',
      name: 'Congreso Médico Nacional',
      salon: 'Salón Atitlán',
      date: '2026-11-13',
      status: 'Confirmado',
      userId: 'u1',
      quote: {
        currency: 'GTQ',
        subtotal: 100000,
        discountAmount: 10000,
        total: 90000,
        items: [
          { name: 'Banquete Almuerzo VIP', category: 'Alimentos & Bebidas', qty: 100, price: 700 },
          { name: 'Habitación Estándar Doble', category: 'Habitaciones', qty: 20, price: 1000 },
          { name: 'Sonido Profesional', category: 'Misceláneos', qty: 1, price: 10000 },
        ],
      },
    },
    // Evento en USD en noviembre con Habitaciones JDL y Terceros
    {
      id: 'evt_nov_2',
      groupId: 'evt_nov_2',
      name: 'Retiro Corporativo Regional',
      salon: 'San Pedro',
      date: '2026-11-20',
      status: 'Confirmado',
      userId: 'u2',
      quote: {
        currency: 'USD',
        exchangeRate: 7.8,
        subtotal: 2000,
        total: 2000,
        items: [
          { name: 'Bungalow Familiar JDL', category: 'Hospedaje JDL', qty: 5, price: 300, serviceDate: '2026-11-20' }, // $1,500 * 7.8 = Q 11,700
          { name: 'Hotel Aliado Externo', category: 'Hospedaje de Terceros', qty: 5, price: 100, serviceDate: '2026-11-20' }, // $500 * 7.8 = Q 3,900
        ],
      },
    },
    // Pre reserva (excluida por defecto, incluida cuando includePreReserva=true)
    {
      id: 'evt_nov_pre',
      groupId: 'evt_nov_pre',
      name: 'Convención Pre-Reservada',
      salon: 'San Pedro',
      date: '2026-11-25',
      status: 'Pre reserva',
      userId: 'u2',
      quote: {
        currency: 'GTQ',
        total: 5000,
        items: [{ name: 'Suite Vista al Lago', category: 'Habitaciones', qty: 2, price: 2500 }],
      },
    },
  ];

  const report = buildIngresosCategoriasReport({
    events,
    users,
    fromDate: '2026-11-01',
    toDate: '2026-11-30',
  });

  // Total exacto: 90,000 + (2000 * 7.8 = 15,600) = 105,600 (Pre reserva SIEMPRE excluida)
  assert.equal(report.grandTotal, 105600);
  assert.equal(report.totalEvents, 2);
  assert.equal(report.totalItems, 5);

  const byCat = new Map(report.categoryData.map((c) => [c.key, c]));
  assert.equal(byCat.get('alimentosBebidas').totalAmount, 63000);
  assert.equal(byCat.get('hospedajeJdl').totalAmount, 29700); // 18,000 + 11,700
  assert.equal(byCat.get('hospedajeJdl').eventCount, 2);
  assert.equal(byCat.get('hospedajeJdl').itemCount, 2);
  assert.equal(byCat.get('hospedajeTerceros').totalAmount, 3900);
  assert.equal(byCat.get('miscelaneos').totalAmount, 9000);

  // Filtrar detalle por Noviembre + Hospedaje JDL (Habitaciones)
  const roomsDetail = filterAndGroupServiceItems(report.lineItems, {
    categoryKey: 'hospedajeJdl',
    monthKey: '2026-11',
  });
  assert.equal(roomsDetail.filteredItemCount, 2);
  assert.equal(roomsDetail.filteredEventCount, 2);
  assert.equal(roomsDetail.filteredTotalGtq, 29700);
  assert.equal(roomsDetail.items[0].serviceName, 'Habitación Estándar Doble');
  assert.equal(roomsDetail.items[0].eventName, 'Congreso Médico Nacional');
  assert.equal(roomsDetail.items[0].netGtq, 18000);
  assert.equal(roomsDetail.items[0].discountGtq, 2000);
  assert.equal(roomsDetail.items[1].serviceName, 'Bungalow Familiar JDL');
  assert.equal(roomsDetail.items[1].isUsd, true);
  assert.equal(roomsDetail.items[1].netGtq, 11700);

  // Vista agrupada por evento ordenada cronológicamente (más antiguo a más reciente por defecto)
  assert.equal(roomsDetail.groupedByEvent.length, 2);
  assert.equal(roomsDetail.groupedByEvent[0].eventDate, '2026-11-12');
  assert.equal(roomsDetail.groupedByEvent[0].totalNetGtq, 18000);
  assert.equal(roomsDetail.groupedByEvent[0].items.length, 1);
  assert.equal(roomsDetail.groupedByEvent[1].eventDate, '2026-11-20');
  assert.equal(roomsDetail.groupedByEvent[1].totalNetGtq, 11700);

  // Filtro de vendedor (sigue excluyendo Pre reserva de u2)
  const onlyU2 = buildIngresosCategoriasReport({
    events,
    users,
    fromDate: '2026-11-01',
    toDate: '2026-11-30',
    sellerId: 'u2',
  });
  assert.equal(onlyU2.grandTotal, 15600);
  assert.equal(onlyU2.totalEvents, 1);
});

test('Rediseño Stitch MCP de Ingresos por Categoría mantiene CSS modular, cero emojis OS y contratos de reportes', () => {
  const mainJsx = fs.readFileSync(
    path.join(ROOT_DIR, 'src/modules/reports/ReportsIngresosCategorias.jsx'),
    'utf8'
  );
  const ledgerJsx = fs.readFileSync(
    path.join(ROOT_DIR, 'src/modules/reports/ingresosCategorias/IngresosCategoriasLedger.jsx'),
    'utf8'
  );
  const cssFile = fs.readFileSync(
    path.join(ROOT_DIR, 'src/modules/reports/styles/ingresos-categorias.css'),
    'utf8'
  );
  const barrelCss = fs.readFileSync(
    path.join(ROOT_DIR, 'src/modules/reports/reports.css'),
    'utf8'
  );

  assert.ok(barrelCss.includes("@import './styles/ingresos-categorias.css';"), 'reports.css debe importar ingresos-categorias.css');
  assert.ok(cssFile.includes('@layer modules'), 'ingresos-categorias.css debe estar dentro de @layer modules');
  assert.ok(cssFile.includes('.ric-mobile-cards'), 'Debe incluir Bento Cards móviles sin scroll horizontal');
  assert.ok(mainJsx.includes('className="reports-btn-back"'), 'Debe conservar botón azul estandarizado Volver a Reportes');
  assert.ok(mainJsx.includes('Volver a Reportes'), 'Debe conservar texto Volver a Reportes');
  assert.ok(ledgerJsx.includes('Por Servicio') && ledgerJsx.includes('Agrupado por Evento'), 'Debe ofrecer selector Por Servicio / Agrupado por Evento');
  assert.ok(mainJsx.includes("useState('date_asc')"), 'Debe ordenar por defecto de más antiguo a más reciente');
  assert.ok(mainJsx.includes("useState('event')"), 'Debe abrir por defecto en vista Agrupado por Evento');
  assert.ok(ledgerJsx.includes('useState(false)'), 'Los eventos deben iniciar colapsados para desplegar sus servicios al hacer clic');
  assert.ok(!mainJsx.includes('+ Pre reserva'), 'No debe ofrecer opción de incluir Pre reserva');
  assert.ok(!mainJsx.includes('<style>') && !ledgerJsx.includes('<style>'), 'No debe usar etiquetas <style> inline en JSX');
});
