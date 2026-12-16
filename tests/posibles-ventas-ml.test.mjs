import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import pool from '../backend/src/config/db.js';
import {
  assertCanAnalyzeLeads,
  buildHistoricalStats,
  detectCommercialSignals,
  extractLeadFeatures,
  findSimilarWonEvents,
  trainLogisticRegression,
  scoreLeadWithModel,
} from '../backend/src/services/posiblesVentasMlService.js';

after(async () => {
  try {
    await pool.end();
  } catch {
    // ignorar si no se estableció conexión
  }
});

const ROOT_DIR = process.cwd();

test('ML local: regresión logística diferencia leads de alta probabilidad vs leads en riesgo', () => {
  const now = new Date('2026-12-16T12:00:00Z').getTime();
  const futureDate = '2027-01-20';

  const historyLeads = [];
  for (let i = 0; i < 12; i++) {
    historyLeads.push({
      id: `won_${i}`,
      nombreCliente: `Empresa Ganadora ${i}`,
      telefono: `5550001${i}`,
      correo: `win${i}@empresa.com`,
      fechaEvento: futureDate,
      salones: ['Jardín Buganvilias'],
      pax: 120,
      servicios: ['Banquete', 'Montaje'],
      notas: 'Cliente interesado en confirmar esta semana',
      vendedorId: 'v1',
      eventoId: `ev_won_${i}`,
      estado: 'ganada',
      asignadoEn: new Date(now - 20 * 86400000).toISOString(),
      primerSeguimientoEn: new Date(now - 20 * 86400000 + 3600000).toISOString(),
      ultimoSeguimientoEn: new Date(now - 1 * 86400000).toISOString(),
    });
    historyLeads.push({
      id: `lost_${i}`,
      nombreCliente: `Prospecto Perdido ${i}`,
      telefono: '',
      correo: '',
      fechaEvento: '2026-12-18',
      salones: ['Salón Pequeño'],
      pax: 15,
      servicios: [],
      notas: '',
      vendedorId: 'v2',
      eventoId: null,
      estado: 'perdida',
      asignadoEn: new Date(now - 30 * 86400000).toISOString(),
      primerSeguimientoEn: null,
      ultimoSeguimientoEn: null,
    });
  }

  const hotLead = {
    id: 'active_hot',
    nombreCliente: 'Empresa Ganadora 1',
    telefono: '55500011',
    correo: 'win1@empresa.com',
    fechaEvento: futureDate,
    salones: ['Jardín Buganvilias'],
    pax: 150,
    servicios: ['Banquete', 'Audiovisual'],
    notas: 'Pidió cotización formal para confirmar',
    vendedorId: 'v1',
    eventoId: 'ev_hot_1',
    estado: 'en_proceso',
    _linkedEstatus: 'Pre reserva',
    asignadoEn: new Date(now - 2 * 86400000).toISOString(),
    primerSeguimientoEn: new Date(now - 2 * 86400000 + 1800000).toISOString(),
    ultimoSeguimientoEn: new Date(now - 6 * 3600000).toISOString(),
  };

  const coldLead = {
    id: 'active_cold',
    nombreCliente: 'Cliente Frío Nuevo',
    telefono: '55599999',
    correo: '',
    fechaEvento: '2026-12-19',
    salones: ['Salón Pequeño'],
    pax: 0,
    servicios: [],
    notas: '',
    vendedorId: 'v2',
    eventoId: null,
    estado: 'pendiente',
    asignadoEn: new Date(now - 10 * 86400000).toISOString(),
    primerSeguimientoEn: null,
    ultimoSeguimientoEn: null,
  };

  const allLeads = [...historyLeads, hotLead, coldLead];
  const histStats = buildHistoricalStats(allLeads, []);
  const samples = historyLeads.map((l) => ({
    vector: extractLeadFeatures(l, histStats, now).vector,
    label: l.estado === 'ganada' ? 1 : 0,
  }));

  const model = trainLogisticRegression(samples, histStats.globalWinRate);
  assert.equal(model.mode, 'logistic_regression');
  assert.equal(model.trainedSamples, 24);

  const hotRes = scoreLeadWithModel(hotLead, model, histStats, now, { deepAnalyzed: true });
  const coldRes = scoreLeadWithModel(coldLead, model, histStats, now, { deepAnalyzed: false });

  assert.ok(hotRes.winProbability > coldRes.winProbability + 25, `Hot (${hotRes.winProbability}%) debe superar ampliamente a Cold (${coldRes.winProbability}%)`);
  assert.equal(hotRes.priority, 'alta');
  assert.equal(coldRes.priority, 'riesgo');
  assert.equal(hotRes.deepAnalyzed, true);
  assert.equal(coldRes.deepAnalyzed, false);
  assert.ok(Array.isArray(hotRes.actionPlan) && hotRes.actionPlan.length === 3, 'Debe generar plan paso a paso de 3 pasos');
  assert.deepEqual(hotRes.actionPlan.map((s) => s.step), [1, 2, 3]);
  assert.ok(hotRes.actionPlan.every((s) => s.title && s.timeframe && s.detail), 'Cada paso debe tener título, tiempo y detalle');
  assert.ok(hotRes.tactics.length === 3, 'Debe generar 3 tácticas comerciales');
  assert.ok(hotRes.whatsappDraft.includes('Empresa Ganadora 1'), 'Borrador WhatsApp debe incluir nombre del cliente');
  assert.ok(hotRes.whatsappDraft.includes('Jardín Buganvilias'), 'Borrador WhatsApp debe incluir salón');
  assert.ok(coldRes.nextBestAction.title.length > 5, 'Debe sugerir un siguiente paso concreto');
});

test('ML local: detecta objeciones en notas, calcula benchmark similar y genera playbook contextual', () => {
  const lead = {
    id: 'lead_obj_1',
    nombreCliente: 'Corporación Sol',
    telefono: '55511223',
    correo: 'compras@sol.com',
    fechaEvento: '2027-02-10',
    salones: ['Jardín Buganvilias'],
    pax: 110,
    servicios: ['Banquete', 'Habitaciones'],
    notas: 'Cliente indica que el presupuesto está ajustado, pide descuento y debe aprobarlo gerencia. Interesado en visitar el salón.',
    vendedorId: 'v1',
    eventoId: 'ev_10',
    estado: 'en_proceso',
  };

  const signals = detectCommercialSignals(lead);
  const keys = signals.map((s) => s.key);
  assert.ok(keys.includes('precio_descuento'), 'Debe detectar objeción de precio/presupuesto');
  assert.ok(keys.includes('aprobacion'), 'Debe detectar dependencia de aprobación');
  assert.ok(keys.includes('visita_degustacion'), 'Debe detectar intención de visita');
  assert.ok(keys.includes('hospedaje'), 'Debe detectar interés en hospedaje');

  const closedEvents = [
    {
      nombre: 'Boda Lago Azul',
      nombre_salon: 'Jardín Buganvilias',
      estado: 'Confirmado',
      pax: 120,
      fecha_evento: '2026-10-15',
      creado_en: '2026-09-01',
      cotizacion_json: JSON.stringify({ total: 42000, currency: 'GTQ' }),
    },
    {
      nombre: 'Convención Norte',
      nombre_salon: 'Jardín Buganvilias',
      estado: 'Confirmado',
      pax: 100,
      fecha_evento: '2026-11-20',
      creado_en: '2026-10-10',
      cotizacion_json: JSON.stringify({ total: 38000, currency: 'GTQ' }),
    },
    {
      nombre: 'Evento Cancelado',
      nombre_salon: 'Jardín Buganvilias',
      estado: 'Perdido',
      pax: 115,
      fecha_evento: '2026-08-05',
      creado_en: '2026-07-01',
      cotizacion_json: JSON.stringify({ total: 35000, currency: 'GTQ' }),
    },
  ];

  const benchmark = findSimilarWonEvents(lead, closedEvents);
  assert.equal(benchmark.similarWonCount, 2);
  assert.equal(benchmark.similarTotalCount, 3);
  assert.equal(benchmark.similarWinRatePct, 67);
  assert.equal(benchmark.avgTicketGtq, 40000);
  assert.equal(benchmark.examples.length, 2);
});

test('ML local: respaldo híbrido con pocos datos y validación de permisos Admin/Vendedor', () => {
  const smallModel = trainLogisticRegression([], 0.5);
  assert.equal(smallModel.mode, 'hybrid_bayesian');

  assert.doesNotThrow(() => assertCanAnalyzeLeads({ rol: 'Admin' }));
  assert.doesNotThrow(() => assertCanAnalyzeLeads({ rol: 'Vendedor' }));
  assert.throws(
    () => assertCanAnalyzeLeads({ rol: 'FrontOffice' }),
    (err) => err?.status === 403
  );
});

test('UI de Eventos Asignados ejecuta análisis ML únicamente bajo demanda y usa el rediseño Stitch', () => {
  const mod = fs.readFileSync(path.join(ROOT_DIR, 'src/modules/posiblesVentas/PosiblesVentasModule.jsx'), 'utf8');
  const card = fs.readFileSync(path.join(ROOT_DIR, 'src/modules/posiblesVentas/components/LeadCard.jsx'), 'utf8');
  const modal = fs.readFileSync(path.join(ROOT_DIR, 'src/modules/posiblesVentas/components/LeadMlAnalysisModal.jsx'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT_DIR, 'src/modules/posiblesVentas/posiblesVentas.css'), 'utf8');

  assert.ok(mod.includes('/api/posibles-ventas/ml-analyze-batch'), 'Debe integrar botón de análisis de lista');
  assert.ok(mod.includes('/ml-analyze'), 'Debe integrar endpoint de análisis individual');
  assert.ok(mod.includes('Analizar lista'), 'Debe mostrar botón Analizar lista');
  assert.ok(mod.includes('deepAnalyzed'), 'Debe enriquecer con contexto profundo al abrir modal tras análisis batch');
  assert.ok(card.includes('onAnalyzeMl'), 'LeadCard debe tener botón Analizar bajo demanda');
  assert.ok(card.includes('pv-ml-inline-strip'), 'LeadCard debe mostrar plan paso a paso directo tras analizar');
  assert.ok(modal.includes('Plan Paso a Paso para Ganar la Venta'), 'Modal debe mostrar playbook numerado paso a paso');
  assert.ok(modal.includes('Benchmark: Eventos Similares Ganados'), 'Modal debe mostrar benchmark de eventos similares ganados');
  assert.ok(modal.includes('pv-ml-close-btn'), 'Modal debe usar botón de cerrar aislado del CSS global');
  assert.ok(css.includes('button.pv-ml-close-btn'), 'CSS debe proteger el diseño circular del botón de cerrar');
});
