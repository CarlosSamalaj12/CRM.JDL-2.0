import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import pool from '../backend/src/config/db.js';
import {
  saveInformeCompletoSchema,
  saveDiaMenuDetalleSchema,
  diaIdParamSchema,
  createInformeDiaSchema,
} from '../backend/src/validators/informeValidators.js';
import {
  saveInformeCompleto,
  saveDiaMenuDetalle,
  createInformeDia,
  getDiaMenuDetalle,
} from '../backend/src/services/informeService.js';
import { deleteOpcionIngrediente } from '../backend/src/services/catalogService.js';
import { prepareInformeCompletoDias } from '../src/modules/informes/pages/constructor/constructorUtils.js';

const ROOT_DIR = process.cwd();

after(async () => {
  await pool.end();
});

test('Zod validators rechazan campos inválidos que antes fallaban en MariaDB STRICT_TRANS_TABLES', () => {
  // dia_id inválido
  assert.equal(diaIdParamSchema.safeParse({ dia_id: 'abc' }).success, false);
  assert.equal(diaIdParamSchema.safeParse({ dia_id: '0' }).success, false);
  assert.equal(diaIdParamSchema.safeParse({ dia_id: '-5' }).success, false);
  assert.equal(diaIdParamSchema.safeParse({ dia_id: '42' }).success, true);

  // saveDiaMenuDetalleSchema: rechaza ingrediente_id vacío, null, 0, negativo o no numérico
  for (const badIng of [null, undefined, '', 'abc', 0, -1, 1.5]) {
    const res = saveDiaMenuDetalleSchema.safeParse({
      items: [{ ingrediente_id: badIng, cantidad_total: 1 }],
    });
    assert.equal(res.success, false, `ingrediente_id=${JSON.stringify(badIng)} debe fallar`);
  }

  // saveDiaMenuDetalleSchema: rechaza cantidad negativa, no numérica o fuera de DECIMAL(10,2)
  for (const badQty of [-1, -0.5, 'abc', '10,5', 100000000, Infinity]) {
    const res = saveDiaMenuDetalleSchema.safeParse({
      items: [{ ingrediente_id: 1, cantidad_total: badQty }],
    });
    assert.equal(res.success, false, `cantidad_total=${JSON.stringify(badQty)} debe fallar`);
  }

  // saveDiaMenuDetalleSchema: acepta cantidad vacía -> 0 y opcion_id vacío -> null
  const okEmpty = saveDiaMenuDetalleSchema.safeParse({
    items: [{ ingrediente_id: '15', opcion_id: '', cantidad_total: '', metodo_preparacion: '  A la plancha  ' }],
  });
  assert.equal(okEmpty.success, true);
  assert.equal(okEmpty.data.items[0].ingrediente_id, 15);
  assert.equal(okEmpty.data.items[0].opcion_id, null);
  assert.equal(okEmpty.data.items[0].cantidad_total, 0);
  assert.equal(okEmpty.data.items[0].metodo_preparacion, 'A la plancha');

  // metodo_preparacion > 100 chars debe fallar
  const tooLongMetodo = saveDiaMenuDetalleSchema.safeParse({
    items: [{ ingrediente_id: 1, metodo_preparacion: 'x'.repeat(101) }],
  });
  assert.equal(tooLongMetodo.success, false);

  // fecha_evento inválida (calendario real) debe fallar
  assert.equal(
    createInformeDiaSchema.safeParse({ informe_id: 1, fecha_evento: '2026-02-30' }).success,
    false
  );
  assert.equal(
    createInformeDiaSchema.safeParse({ informe_id: 1, fecha_evento: '2026-12-03T06:00:00Z' }).success,
    false
  );
  assert.equal(
    createInformeDiaSchema.safeParse({ informe_id: 1, fecha_evento: '2026-12-03' }).success,
    true
  );

  // saveInformeCompletoSchema exige al menos 1 día
  assert.equal(
    saveInformeCompletoSchema.safeParse({ id_ocupacion: 'evt_1', dias: [] }).success,
    false
  );
});

test('prepareInformeCompletoDias normaliza cantidad vacía a 1 y bloquea fechas/ítems inválidos en UI', () => {
  const emptyRes = prepareInformeCompletoDias([{ fecha: '', selectedItems: [] }], () => ({}));
  assert.equal(emptyRes.ok, false);

  const badDate = prepareInformeCompletoDias([{ fecha: '2026-02-30', selectedItems: [] }], () => ({}));
  assert.equal(badDate.ok, false);

  const badIng = prepareInformeCompletoDias(
    [{ fecha: '2026-12-10', selectedItems: [{ ingrediente_id: null, ingrediente_nombre: 'Pollo', cantidad: 2 }] }],
    () => ({})
  );
  assert.equal(badIng.ok, false);
  assert.match(badIng.error, /Pollo/);

  const okRes = prepareInformeCompletoDias(
    [
      {
        fecha: '2026-12-10',
        selectedItems: [
          {
            ingrediente_id: '7',
            ingrediente_nombre: 'Lomito',
            opcion_id: '12',
            opcion_nombre: 'Término medio',
            metodo_preparacion: '  Parrilla ',
            cantidad: '',
            notas: 'Sin sal',
          },
        ],
      },
    ],
    () => ({ menu_id: null, descripcion_montaje: '{"_v":2}', comentario_menu: null })
  );
  assert.equal(okRes.ok, true);
  assert.equal(okRes.diasPayload[0].items[0].ingrediente_id, 7);
  assert.equal(okRes.diasPayload[0].items[0].opcion_id, 12);
  assert.equal(okRes.diasPayload[0].items[0].cantidad_total, 1);
  assert.equal(okRes.diasPayload[0].items[0].metodo_preparacion, 'Parrilla');
});

test('saveInformeCompleto realiza rollback atómico total si falla un día (0 informes huérfanos), copia imágenes en transacción y blinda deleteOpcionIngrediente', async () => {
  const testTag = `__test_atomic_shield_${Date.now()}`;
  const createdInformeIds = [];
  let ingA = null;
  let ingB = null;
  let opcA = null;
  let opcB = null;

  try {
    // Crear ingredientes y opciones temporales reales
    const [rIngA] = await pool.query('INSERT INTO cat_ingredientes (nombre, tipo) VALUES (?, ?)', [
      `${testTag}_ingA`,
      'proteina',
    ]);
    ingA = rIngA.insertId;
    const [rIngB] = await pool.query('INSERT INTO cat_ingredientes (nombre, tipo) VALUES (?, ?)', [
      `${testTag}_ingB`,
      'guarnicion',
    ]);
    ingB = rIngB.insertId;

    const [rOpcA] = await pool.query(
      'INSERT INTO cat_opciones_ingrediente (ingrediente_id, nombre_opcion) VALUES (?, ?)',
      [ingA, `${testTag}_opcA`]
    );
    opcA = rOpcA.insertId;
    const [rOpcB] = await pool.query(
      'INSERT INTO cat_opciones_ingrediente (ingrediente_id, nombre_opcion) VALUES (?, ?)',
      [ingB, `${testTag}_opcB`]
    );
    opcB = rOpcB.insertId;

    // 1. Intento con ingrediente inexistente en Día 2 -> debe rechazar 409 y NO crear ningún informe ni día
    await assert.rejects(
      () =>
        saveInformeCompleto({
          id_ocupacion: testTag,
          dias: [
            {
              fecha_evento: '2026-12-15',
              items: [{ ingrediente_id: ingA, opcion_id: opcA, cantidad_total: 10 }],
            },
            {
              fecha_evento: '2026-12-16',
              items: [{ ingrediente_id: 99999999, ingrediente_nombre: 'Fantasma', cantidad_total: 5 }],
            },
          ],
        }),
      (err) => {
        assert.equal(err.status, 409);
        assert.equal(err.code, 'CATALOG_REFERENCE_INVALID');
        assert.match(err.message, /Fantasma/);
        return true;
      }
    );

    const [orphansAfterFail] = await pool.query(
      'SELECT id FROM informes_eventos WHERE id_ocupacion = ?',
      [testTag]
    );
    assert.equal(orphansAfterFail.length, 0, 'No debe quedar ningún informe huérfano tras error de catálogo');

    // 2. Intento con opción de otro ingrediente (mismatch ingA + opcB) -> 409 y rollback total
    await assert.rejects(
      () =>
        saveInformeCompleto({
          id_ocupacion: testTag,
          dias: [
            {
              fecha_evento: '2026-12-15',
              items: [{ ingrediente_id: ingA, opcion_id: opcB, cantidad_total: 10 }],
            },
          ],
        }),
      (err) => {
        assert.equal(err.status, 409);
        assert.equal(err.code, 'CATALOG_REFERENCE_INVALID');
        return true;
      }
    );

    // 3. Guardado atómico exitoso v1
    const v1 = await saveInformeCompleto({
      id_ocupacion: testTag,
      dias: [
        {
          fecha_evento: '2026-12-15',
          descripcion_montaje: JSON.stringify({ _v: 2, salon: 'Salón Test' }),
          items: [
            {
              ingrediente_id: ingA,
              opcion_id: opcA,
              metodo_preparacion: 'Parrilla',
              cantidad_total: 25,
              notas: 'Bien cocido',
            },
          ],
        },
      ],
    });
    createdInformeIds.push(v1.id);
    assert.equal(v1.version, 1);
    assert.equal(v1.total_dias, 1);
    assert.equal(v1.total_items, 1);

    // Adjuntar una imagen a v1 para verificar clonado atómico hacia v2
    await pool.query(
      'INSERT INTO informe_imagenes (informe_id, dia_id, url, descripcion) VALUES (?, NULL, ?, ?)',
      [v1.id, 'https://example.com/montaje-test.jpg', 'Montaje v1']
    );

    // 4. deleteOpcionIngrediente debe retornar 409 Conflict mientras opcA esté en uso en informes
    await assert.rejects(
      () => deleteOpcionIngrediente(opcA),
      (err) => {
        assert.equal(err.status, 409);
        assert.match(err.message, /utilizada/i);
        return true;
      }
    );

    // 5. Legacy saveDiaMenuDetalle: si recibe un ingrediente inválido, NO debe borrar los ítems existentes del día
    const diaV1Id = v1.dias[0].id;
    await assert.rejects(
      () => saveDiaMenuDetalle(diaV1Id, [{ ingrediente_id: 99999999, cantidad_total: 1 }]),
      (err) => err.status === 409
    );
    const preservedItems = await getDiaMenuDetalle(diaV1Id);
    assert.equal(preservedItems.length, 1, 'saveDiaMenuDetalle no debe borrar ítems previos si la validación falla');

    // Legacy saveDiaMenuDetalle: diaId inexistente -> 404
    await assert.rejects(
      () => saveDiaMenuDetalle(99999999, []),
      (err) => err.status === 404
    );

    // Legacy createInformeDia: informe_id inexistente -> 404
    await assert.rejects(
      () => createInformeDia({ informe_id: 99999999, fecha_evento: '2026-12-15' }),
      (err) => err.status === 404
    );

    // 6. Guardado atómico v2 copiando imágenes de v1 en la misma transacción
    const v2 = await saveInformeCompleto({
      id_ocupacion: testTag,
      source_informe_id: v1.id,
      dias: [
        {
          fecha_evento: '2026-12-15',
          items: [{ ingrediente_id: ingA, opcion_id: opcA, cantidad_total: 30 }],
        },
        {
          fecha_evento: '2026-12-16',
          items: [{ ingrediente_id: ingB, opcion_id: opcB, cantidad_total: 15 }],
        },
      ],
    });
    createdInformeIds.push(v2.id);
    assert.equal(v2.version, 2);
    assert.equal(v2.total_dias, 2);
    assert.equal(v2.total_items, 2);
    assert.equal(v2.imagenes_copiadas, 1);

    const [v2Imgs] = await pool.query('SELECT url, descripcion FROM informe_imagenes WHERE informe_id = ?', [v2.id]);
    assert.equal(v2Imgs.length, 1);
    assert.equal(v2Imgs[0].url, 'https://example.com/montaje-test.jpg');
  } finally {
    // Limpieza estricta de todos los registros temporales
    if (createdInformeIds.length > 0) {
      const ph = createdInformeIds.map(() => '?').join(',');
      await pool.query(`DELETE FROM informe_historial WHERE informe_id IN (${ph})`, createdInformeIds);
      await pool.query(`DELETE FROM informes_eventos WHERE id IN (${ph})`, createdInformeIds);
    }
    if (opcA) await pool.query('DELETE FROM cat_opciones_ingrediente WHERE id = ?', [opcA]);
    if (opcB) await pool.query('DELETE FROM cat_opciones_ingrediente WHERE id = ?', [opcB]);
    if (ingA) await pool.query('DELETE FROM cat_ingredientes WHERE id = ?', [ingA]);
    if (ingB) await pool.query('DELETE FROM cat_ingredientes WHERE id = ?', [ingB]);
  }
});

test('Contrato frontend y rutas: /completo expuesto, errores reales propagados y editores no destruyen el formulario al fallar', () => {
  const routesSrc = fs.readFileSync(path.join(ROOT_DIR, 'backend/src/routes/informeRoutes.js'), 'utf8');
  assert.ok(routesSrc.includes("'/completo'"), 'informeRoutes debe exponer POST /completo');
  assert.ok(routesSrc.includes("validate(diaIdParamSchema, 'params')"), 'informeRoutes debe validar :dia_id');

  const apiSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/modules/informes/services/informesApi.js'), 'utf8');
  assert.ok(apiSrc.includes('export async function saveInformeCompleto'), 'informesApi debe exportar saveInformeCompleto');
  assert.ok(apiSrc.includes('buildApiError'), 'informesApi debe propagar mensajes reales del backend');

  const constructorSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'src/modules/informes/pages/ConstructorInforme.jsx'),
    'utf8'
  );
  assert.ok(constructorSrc.includes('saveInformeCompleto'), 'ConstructorInforme debe usar saveInformeCompleto');
  assert.ok(!constructorSrc.includes('if (error && !informeId)'), 'ConstructorInforme no debe desmontar el editor al fallar guardado');

  const creatorSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'src/modules/informes/pages/InformeCreator.jsx'),
    'utf8'
  );
  assert.ok(creatorSrc.includes('saveInformeCompleto'), 'InformeCreator debe usar saveInformeCompleto');
  assert.ok(!creatorSrc.includes('if (error) return'), 'InformeCreator no debe desmontar el editor al fallar guardado');
});
