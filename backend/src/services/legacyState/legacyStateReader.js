import { PERDIDO_AUTO_STATUSES, str, toHHmm, toIsoDate } from './legacyStateHelpers.js';
import { listPlantillas } from '../serviceCatalogService.js';
import { normalizeQuoteFinancials } from '../../helpers/quoteFinancials.js';
import pool from '../../config/db.js';

export async function readStateFromTables() {
  const conn = await pool.getConnection();
  try {
    const [
      [salones],
      [usuarios],
      [empresas],
      [encargados],
      [eventos],
      [historial],
      [recordatorios],
      [appStateRows],
      [dbAnticipos],
    ] = await Promise.all([
      conn.query('SELECT id, nombre FROM salones ORDER BY id'),
      conn.query(
        'SELECT id, nombre, nombre_usuario, nombre_completo, correo, telefono, contrasena, activo, influye_meta_ventas, metas_mensuales_json, tiers_comision_json, rol, equipo_id, NULL AS firma_data_url, NULL AS avatar_data_url, puede_autorizar_descuento, puede_usar_checklist FROM usuarios ORDER BY creado_en, id'
      ),
      conn.query(
        'SELECT id, nombre, encargado_principal, correo, nit, razon_social, tipo_evento, direccion, telefono, notas FROM empresas ORDER BY creado_en, id'
      ),
      conn.query(
        'SELECT id, id_empresa, nombre, telefono, correo, direccion FROM encargados_empresa ORDER BY creado_en, id'
      ),
      conn.query(
        'SELECT id, id_grupo, nombre, nombre_salon, salon_principal, es_principal, fecha_evento, fecha_inicio_reserva, fecha_fin_reserva, hora_inicio, hora_fin, estado, id_usuario, pax, pax_compartido, slot_pax, notas, cotizacion_json FROM eventos ORDER BY fecha_evento, hora_inicio, id'
      ),
      conn.query(
        'SELECT clave_evento, cambiado_en_iso, id_usuario_actor, nombre_actor, cambio_texto FROM historial_evento ORDER BY id DESC'
      ),
      conn.query(
        'SELECT id, clave_evento, fecha_recordatorio, hora_recordatorio, medio, notas, creado_en_iso, id_usuario_creador, finalizado FROM recordatorios_evento ORDER BY id'
      ),
      conn.query(
        "SELECT clave, valor_json FROM app_state_kv WHERE clave IN ('services','serviceCategories','quickTemplates','quoteServiceTemplates','contractTemplates','disabledCompanies','disabledServices','disabledManagers','disabledSalones','globalMonthlyGoals','checklistTemplates','checklistTemplateItems','checklistTemplateSections','menuMontajeSections','menuMontajeBebidas','eventChecklists','occupancyWeeklyOps','salonCapacities','salonOccupancyEnabled','salonConflictDisabled','exchangeRate','appointmentReminderOffset','pastEventEditGraceDays','informe_tiempos_orden','informe_tipos_montaje','maintenanceMode')"
      ),
      conn.query(
        "SELECT id, id_evento, fecha_anticipo, monto, tipo_pago, descripcion, numero_boleta, id_usuario_creador, nombre_usuario_creador, nombre_evidencia, tipo_evidencia, (datos_evidencia IS NOT NULL AND datos_evidencia != '') AS tiene_evidencia, creado_en_iso FROM anticipos_evento ORDER BY fecha_anticipo, id"
      ),
    ]);

    // Auto-transición de eventos expirados a "Perdido"
    const todayStr = new Date().toISOString().slice(0, 10);
    const expiredEvents = eventos.filter((e) => {
      const eventDate = toIsoDate(e.fecha_evento);
      return (
        eventDate &&
        eventDate < todayStr &&
        e.estado &&
        PERDIDO_AUTO_STATUSES.has(String(e.estado).trim())
      );
    });
    if (expiredEvents.length > 0) {
      const expiredIds = expiredEvents.map((e) => e.id);
      await conn.query(
        `UPDATE eventos SET estado = 'Perdido' WHERE id IN (${expiredIds.map(() => '?').join(',')})`,
        expiredIds
      );
      const expiredSet = new Set(expiredIds);
      for (const e of eventos) {
        if (expiredSet.has(e.id)) e.estado = 'Perdido';
      }
      console.log(
        `[${new Date().toLocaleTimeString()}] [LegacyState] ${expiredEvents.length} evento(s) expirado(s) marcado(s) como Perdido.`
      );
    }

    let dbServicesList = [];
    let dbServiceCategories = null;
    try {
      const [svcRows] = await conn.query(
        'SELECT s.id, s.nombre, s.precio, s.descripcion, s.id_categoria, s.id_subcategoria, s.modo_cantidad, s.activo, c.nombre AS cat_nombre, sc.nombre AS sub_nombre FROM servicios s LEFT JOIN categorias_servicio c ON c.id = s.id_categoria LEFT JOIN subcategorias_servicio sc ON sc.id = s.id_subcategoria ORDER BY s.id'
      );
      dbServicesList = svcRows.map((r) => ({
        id: str(r.id),
        name: str(r.nombre).trim(),
        price: Number(r.precio || 0),
        description: str(r.descripcion || '').trim(),
        category: str(r.cat_nombre || '').trim() || 'General',
        subcategory: str(r.sub_nombre || '').trim(),
        quantityMode: String(r.modo_cantidad || 'MANUAL').trim(),
        active: Number(r.activo) !== 0,
      }));
      const [catRows] = await conn.query(
        'SELECT c.id, c.nombre, c.activo, sc.id AS sc_id, sc.nombre AS sc_nombre, sc.activo AS sc_activo FROM categorias_servicio c LEFT JOIN subcategorias_servicio sc ON sc.id_categoria = c.id ORDER BY c.id, sc.id'
      );
      const catMap = {};
      for (const r of catRows) {
        const catId = String(r.id);
        if (!catMap[catId]) {
          catMap[catId] = { id: catId, name: str(r.nombre).trim(), subcategories: [] };
        }
        if (r.sc_id) {
          catMap[catId].subcategories.push({
            id: String(r.sc_id),
            name: str(r.sc_nombre).trim(),
          });
        }
      }
      dbServiceCategories = Object.values(catMap);
    } catch {
      try {
        const servicesRow = appStateRows.find((r) => String(r.clave) === 'services');
        if (servicesRow?.valor_json) {
          const parsed = JSON.parse(servicesRow.valor_json);
          if (Array.isArray(parsed)) {
            dbServicesList = parsed.map((s) => ({
              id: String(s.id),
              name: String(s.name),
              price: Number(s.price || 0),
              description: String(s.description || s.desc || ''),
              category: String(s.category || 'General'),
              subcategory: String(s.subcategory || ''),
              quantityMode: String(s.quantityMode || 'MANUAL'),
              active: s.active !== false,
            }));
          }
        }
      } catch {
        // noop
      }
    }

    let dbPlantillasList = [];
    try {
      dbPlantillasList = await listPlantillas(conn);
    } catch {
      try {
        const tplRow = appStateRows.find(
          (r) => str(r.clave) === 'quickTemplates' || str(r.clave) === 'quoteServiceTemplates'
        );
        if (tplRow?.valor_json) {
          const parsed = JSON.parse(tplRow.valor_json);
          if (Array.isArray(parsed)) dbPlantillasList = parsed;
        }
      } catch {
        // noop
      }
    }

    let dbExchangeRateHistory = [];
    try {
      const [tchRows] = await conn.query(
        'SELECT id, fecha_vigencia, tasa, notas, creado_en FROM tipo_cambio_historial ORDER BY fecha_vigencia ASC, creado_en ASC'
      );
      dbExchangeRateHistory = tchRows.map((r) => ({
        id: str(r.id),
        fechaVigencia: toIsoDate(r.fecha_vigencia) || str(r.fecha_vigencia).slice(0, 10),
        tasa: Number(r.tasa),
        notas: str(r.notas || ''),
      }));
    } catch {
      // noop
    }

    const hasData = salones.length || usuarios.length || empresas.length || eventos.length;
    if (!hasData) return null;

    const managersByCompany = new Map();
    for (const m of encargados) {
      const companyId = str(m.id_empresa);
      if (!companyId) continue;
      if (!managersByCompany.has(companyId)) managersByCompany.set(companyId, []);
      managersByCompany.get(companyId).push({
        id: str(m.id),
        name: str(m.nombre),
        phone: str(m.telefono),
        email: str(m.correo),
        address: str(m.direccion),
      });
    }

    const kvByKey = new Map(appStateRows.map((r) => [str(r.clave), r]));
    const getKvRow = (k) => kvByKey.get(k);

    const state = {
      salones: salones.map((r) => str(r.nombre)).filter(Boolean),
      users: usuarios
        .map((u) => {
          let monthlyGoals = [];
          try {
            const parsed = JSON.parse(str(u.metas_mensuales_json) || '[]');
            if (Array.isArray(parsed)) {
              monthlyGoals = parsed
                .map((g) => ({
                  month: str(g?.month),
                  amount: Number(g?.amount || 0),
                }))
                .filter(
                  (g) => /^\d{4}-\d{2}$/.test(g.month) && Number.isFinite(g.amount) && g.amount > 0
                );
            }
          } catch {
            // noop
          }
          let goalTiers = [];
          try {
            const parsed = JSON.parse(str(u.tiers_comision_json) || '[]');
            if (Array.isArray(parsed)) {
              goalTiers = parsed
                .map((t) => ({
                  name: str(t?.name || ''),
                  amount: Math.max(0, Number(t?.amount || 0)),
                  percentage: Math.max(0, Number(t?.percentage || 0)),
                }))
                .filter((t) => t.amount > 0);
            }
          } catch {
            // noop
          }
          return {
            id: str(u.id),
            name: str(u.nombre || u.nombre_completo),
            username: str(u.nombre_usuario),
            fullName: str(u.nombre_completo || u.nombre),
            email: str(u.correo),
            phone: str(u.telefono),
            password: str(u.contrasena),
            signatureDataUrl: str(u.firma_data_url),
            avatarDataUrl: str(u.avatar_data_url),
            active: Number(u.activo) !== 0,
            salesTargetEnabled: Number(u.influye_meta_ventas) !== 0,
            monthlyGoals,
            goalTiers,
            role: str(u.rol || 'vendedor'),
            teamId: u.equipo_id ? Number(u.equipo_id) : null,
            canAuthorizeDiscount: Number(u.puede_autorizar_descuento) !== 0,
            canUseChecklist: Number(u.puede_usar_checklist) !== 0,
          };
        })
        .filter((u) => u.id && (u.name || u.fullName)),
      companies: empresas.map((c) => ({
        id: str(c.id),
        name: str(c.nombre),
        owner: str(c.encargado_principal),
        email: str(c.correo),
        nit: str(c.nit) || 'CF',
        businessName: str(c.razon_social) || str(c.nombre),
        billTo: str(c.razon_social) || str(c.nombre),
        eventType: str(c.tipo_evento) || 'Social',
        address: str(c.direccion),
        phone: str(c.telefono),
        notes: str(c.notas || c.notes),
        managers: managersByCompany.get(str(c.id)) || [],
      })),
      services: dbServicesList,
      quickTemplates: dbPlantillasList,
      quoteServiceTemplates: dbPlantillasList,
      contractTemplates: [],
      disabledCompanies: [],
      disabledServices: [],
      disabledManagers: [],
      disabledSalones: [],
      globalMonthlyGoals: [],
      checklistTemplates: [],
      checklistTemplateItems: [],
      checklistTemplateSections: ['General'],
      menuMontajeSections: ['General'],
      menuMontajeBebidas: [],
      menuCatalog: [],
      menuSuggestions: [],
      eventChecklists: {},
      occupancyWeeklyOps: {},
      salonCapacities: {},
      changeHistory: {},
      reminders: {},
      events: (() => {
        const advancesByBaseEvent = new Map();
        for (const a of dbAnticipos) {
          const eid = str(a.id_evento);
          if (!eid) continue;
          const baseId = eid.replace(/_(s|slot)\d+_\d{6,}$/, '');
          if (!advancesByBaseEvent.has(baseId)) advancesByBaseEvent.set(baseId, []);
          advancesByBaseEvent.get(baseId).push({
            id: str(a.id),
            amount: Number(a.monto),
            paymentType: str(a.tipo_pago),
            date: toIsoDate(a.fecha_anticipo),
            voucherNumber: str(a.numero_boleta || ''),
            description: str(a.descripcion || ''),
            evidenceDataUrl:
              Number(a.tiene_evidencia) !== 0 ? `/api/anticipos/${a.id}/evidencia` : '',
            evidenceName: str(a.nombre_evidencia || ''),
            evidenceType: str(a.tipo_evidencia || ''),
            createdAt: str(a.creado_en_iso || ''),
            createdByUserId: str(a.id_usuario_creador || ''),
            createdByName: str(a.nombre_usuario_creador || ''),
          });
        }

        const exchangeRateRow = getKvRow('exchangeRate');
        let activeExchangeRate = 7.75;
        try {
          if (exchangeRateRow?.valor_json) {
            const parsedRate = Number(JSON.parse(exchangeRateRow.valor_json));
            if (Number.isFinite(parsedRate) && parsedRate > 0) activeExchangeRate = parsedRate;
          }
        } catch {
          // noop
        }

        function resolveRateForEvent(evDateStr) {
          if (!dbExchangeRateHistory.length) {
            return { rate: activeExchangeRate, effectiveDate: null };
          }
          const d = String(evDateStr || '').trim().slice(0, 10);
          if (!d) {
            const last = dbExchangeRateHistory[dbExchangeRateHistory.length - 1];
            return { rate: last.tasa, effectiveDate: last.fechaVigencia };
          }
          let match = null;
          for (const row of dbExchangeRateHistory) {
            if (row.fechaVigencia <= d) match = row;
            else break;
          }
          if (!match) match = dbExchangeRateHistory[0];
          return { rate: match.tasa, effectiveDate: match.fechaVigencia };
        }

        const quotesByBaseEvent = new Map();
        for (const ev of eventos) {
          if (ev.cotizacion_json) {
            try {
              const parsed = JSON.parse(ev.cotizacion_json);
              if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
                const bId = str(ev.id).replace(/_(s|slot)\d+.*$/, '');
                const gId = str(ev.id_grupo || '').trim();
                if (bId && !quotesByBaseEvent.has(bId)) quotesByBaseEvent.set(bId, parsed);
                if (gId && !quotesByBaseEvent.has(gId)) quotesByBaseEvent.set(gId, parsed);
              }
            } catch {
              // noop
            }
          }
        }

        return eventos.map((e) => {
          let quote = null;
          if (e.cotizacion_json) {
            try {
              quote = JSON.parse(e.cotizacion_json);
            } catch {
              quote = null;
            }
          }
          const baseId = str(e.id).replace(/_(s|slot)\d+.*$/, '');
          const groupId = str(e.id_grupo || '').trim();
          const hasOwnItems = quote && Array.isArray(quote.items) && quote.items.length > 0;
          if (!hasOwnItems) {
            const inherited =
              quotesByBaseEvent.get(baseId) || (groupId ? quotesByBaseEvent.get(groupId) : null);
            if (inherited) {
              quote = JSON.parse(JSON.stringify(inherited));
            }
          }
          const tableAdvances = advancesByBaseEvent.get(baseId);
          if (!quote || typeof quote !== 'object') quote = {};
          const advancesMap = new Map();
          if (Array.isArray(quote.advances)) {
            for (const adv of quote.advances) {
              if (adv && adv.id) advancesMap.set(str(adv.id), adv);
            }
          }
          if (tableAdvances && tableAdvances.length > 0) {
            for (const adv of tableAdvances) {
              if (adv && adv.id) advancesMap.set(str(adv.id), adv);
            }
          }
          quote.advances = Array.from(advancesMap.values());
          const eventDateForRate =
            toIsoDate(e.fecha_inicio_reserva) ||
            toIsoDate(e.fecha_evento) ||
            toIsoDate(e.fecha_fin_reserva) ||
            '';
          const resolvedRate = resolveRateForEvent(eventDateForRate);
          if (quote && typeof quote === 'object') {
            normalizeQuoteFinancials(quote, resolvedRate);
          }
          return {
            id: str(e.id),
            groupId: e.id_grupo ? str(e.id_grupo) : null,
            name: str(e.nombre),
            salon: str(e.nombre_salon),
            mainSalon: str(e.salon_principal || e.nombre_salon || ''),
            isPrincipal: Number(e.es_principal || 0) === 1,
            date: toIsoDate(e.fecha_evento),
            eventDateStart: toIsoDate(e.fecha_inicio_reserva) || toIsoDate(e.fecha_evento),
            eventDateEnd:
              toIsoDate(e.fecha_fin_reserva) ||
              toIsoDate(e.fecha_inicio_reserva) ||
              toIsoDate(e.fecha_evento),
            endDate:
              toIsoDate(e.fecha_fin_reserva) ||
              toIsoDate(e.fecha_inicio_reserva) ||
              toIsoDate(e.fecha_evento),
            status: str(e.estado),
            startTime: toHHmm(e.hora_inicio),
            endTime: toHHmm(e.hora_fin),
            userId: str(e.id_usuario),
            pax: e.pax === null || e.pax === undefined ? null : Number(e.pax),
            paxCompartido:
              Number(e.pax_compartido) === 2 ? 'principal' : Number(e.pax_compartido) === 1,
            paxTipo:
              Number(e.pax_compartido) === 2
                ? 'principal'
                : Number(e.pax_compartido) === 1
                  ? 'compartido'
                  : 'no_compartido',
            pax_compartido: Number(e.pax_compartido),
            slotPax: e.slot_pax === null || e.slot_pax === undefined ? null : Number(e.slot_pax),
            notes: str(e.notas || e.notes),
            quote,
          };
        });
      })(),
    };

    for (const row of historial) {
      const key = str(row.clave_evento);
      if (!key) continue;
      if (!Array.isArray(state.changeHistory[key])) state.changeHistory[key] = [];
      state.changeHistory[key].push({
        at: str(row.cambiado_en_iso) || new Date().toISOString(),
        actorUserId: str(row.id_usuario_actor),
        actorName: str(row.nombre_actor) || 'Sistema',
        change: str(row.cambio_texto),
      });
    }

    if (!state.quickTemplates || state.quickTemplates.length === 0) {
      const row = getKvRow('quickTemplates');
      if (row?.valor_json) {
        try {
          const parsed = JSON.parse(row.valor_json);
          state.quickTemplates = Array.isArray(parsed) ? parsed : [];
        } catch {
          state.quickTemplates = [];
        }
      }
    }
    if (!state.quoteServiceTemplates || state.quoteServiceTemplates.length === 0) {
      const row = getKvRow('quoteServiceTemplates');
      if (row?.valor_json) {
        try {
          const parsed = JSON.parse(row.valor_json);
          state.quoteServiceTemplates = Array.isArray(parsed) ? parsed : [];
        } catch {
          state.quoteServiceTemplates = [];
        }
      }
    }
    if (
      (!state.quoteServiceTemplates || state.quoteServiceTemplates.length === 0) &&
      state.quickTemplates?.length > 0
    ) {
      state.quoteServiceTemplates = state.quickTemplates;
    }
    if (
      (!state.quickTemplates || state.quickTemplates.length === 0) &&
      state.quoteServiceTemplates?.length > 0
    ) {
      state.quickTemplates = state.quoteServiceTemplates;
    }

    const contractTemplatesRow = getKvRow('contractTemplates');
    if (contractTemplatesRow?.valor_json) {
      try {
        const parsed = JSON.parse(contractTemplatesRow.valor_json);
        state.contractTemplates = Array.isArray(parsed) ? parsed : [];
      } catch {
        state.contractTemplates = [];
      }
    }
    if (!state.contractTemplates.length) {
      state.contractTemplates = [
        {
          id: 'ctpl_jardines',
          name: 'Jardines',
          filename: 'Jardines.html',
          headerImage: 'Encabezadojdl.png',
          footerImage: '',
        },
        {
          id: 'ctpl_servihosp',
          name: 'ServiHosp',
          filename: 'ServiHosp.html',
          headerImage: 'EncabezadoServ.jpg',
          footerImage: 'piedepaginajdl.png',
        },
      ];
    }

    const parseStringArray = (row) => {
      if (!row?.valor_json) return [];
      try {
        const parsed = JSON.parse(row.valor_json);
        return Array.isArray(parsed) ? parsed.map((x) => str(x)).filter(Boolean) : [];
      } catch {
        return [];
      }
    };

    state.disabledCompanies = parseStringArray(getKvRow('disabledCompanies'));
    state.disabledServices = parseStringArray(getKvRow('disabledServices'));
    state.disabledManagers = parseStringArray(getKvRow('disabledManagers'));
    state.disabledSalones = parseStringArray(getKvRow('disabledSalones'));

    try {
      const parsed = JSON.parse(str(getKvRow('globalMonthlyGoals')?.valor_json) || '[]');
      state.globalMonthlyGoals = Array.isArray(parsed)
        ? parsed
            .map((g) => ({
              month: str(g?.month),
              amount: Math.max(0, Number(g?.amount || 0)),
              active: g?.active !== false,
            }))
            .filter((g) => /^\d{4}-\d{2}$/.test(g.month))
            .sort((a, b) => a.month.localeCompare(b.month))
        : [];
    } catch {
      state.globalMonthlyGoals = [];
    }

    try {
      const parsed = JSON.parse(str(getKvRow('checklistTemplates')?.valor_json) || '[]');
      state.checklistTemplates = Array.isArray(parsed) ? parsed : [];
    } catch {
      state.checklistTemplates = [];
    }

    try {
      const parsed = JSON.parse(str(getKvRow('checklistTemplateItems')?.valor_json) || '[]');
      state.checklistTemplateItems = Array.isArray(parsed) ? parsed : [];
    } catch {
      state.checklistTemplateItems = [];
    }

    try {
      const parsed = JSON.parse(
        str(getKvRow('checklistTemplateSections')?.valor_json) || '["General"]'
      );
      state.checklistTemplateSections = Array.isArray(parsed)
        ? parsed.map((s) => str(s)).filter(Boolean)
        : ['General'];
      if (!state.checklistTemplateSections.length) state.checklistTemplateSections = ['General'];
    } catch {
      state.checklistTemplateSections = ['General'];
    }

    try {
      const parsed = JSON.parse(
        str(getKvRow('menuMontajeSections')?.valor_json) || '["General"]'
      );
      state.menuMontajeSections = Array.isArray(parsed)
        ? parsed.map((s) => str(s)).filter(Boolean)
        : ['General'];
      if (!state.menuMontajeSections.length) state.menuMontajeSections = ['General'];
    } catch {
      state.menuMontajeSections = ['General'];
    }

    try {
      const parsed = JSON.parse(str(getKvRow('menuMontajeBebidas')?.valor_json) || '[]');
      state.menuMontajeBebidas = Array.isArray(parsed)
        ? parsed
            .map((b) => ({
              id: str(b?.id),
              nombre: str(b?.nombre || b?.name),
              activo: b?.activo !== false,
            }))
            .filter((b) => b.id && b.nombre)
        : [];
    } catch {
      state.menuMontajeBebidas = [];
    }

    try {
      const [chRows] = await conn.query('SELECT id_evento, checklist_json FROM checklists_evento');
      if (chRows && chRows.length > 0) {
        const map = {};
        for (const r of chRows) {
          try {
            map[r.id_evento] =
              typeof r.checklist_json === 'string'
                ? JSON.parse(r.checklist_json)
                : r.checklist_json;
          } catch {
            // noop
          }
        }
        state.eventChecklists = map;
      } else {
        const parsed = JSON.parse(str(getKvRow('eventChecklists')?.valor_json) || '{}');
        state.eventChecklists = parsed && typeof parsed === 'object' ? parsed : {};
      }
    } catch {
      state.eventChecklists = {};
    }

    const parseJsonOrDefault = (key, fallback, validator) => {
      try {
        const raw = getKvRow(key)?.valor_json;
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        return validator ? (validator(parsed) ? parsed : fallback) : parsed;
      } catch {
        return fallback;
      }
    };

    state.occupancyWeeklyOps = parseJsonOrDefault(
      'occupancyWeeklyOps',
      {},
      (p) => p && typeof p === 'object' && !Array.isArray(p)
    );
    state.salonCapacities = parseJsonOrDefault(
      'salonCapacities',
      {},
      (p) => p && typeof p === 'object' && !Array.isArray(p)
    );
    state.salonOccupancyEnabled = parseJsonOrDefault('salonOccupancyEnabled', [], Array.isArray);
    state.salonConflictDisabled = parseJsonOrDefault('salonConflictDisabled', [], Array.isArray);

    if (dbServiceCategories && dbServiceCategories.length > 0) {
      state.serviceCategories = dbServiceCategories;
    } else {
      state.serviceCategories = parseJsonOrDefault('serviceCategories', [], Array.isArray);
    }

    state.exchangeRate = Number(parseJsonOrDefault('exchangeRate', 7.75)) || 7.75;
    state.exchangeRateHistory = dbExchangeRateHistory;
    state.appointmentReminderOffset =
      Number(parseJsonOrDefault('appointmentReminderOffset', 0)) || 0;
    state.pastEventEditGraceDays = Number(parseJsonOrDefault('pastEventEditGraceDays', 0)) || 0;
    state.maintenanceMode = Boolean(parseJsonOrDefault('maintenanceMode', false));
    state.informe_tiempos_orden = parseJsonOrDefault('informe_tiempos_orden', null);
    state.informe_tipos_montaje = parseJsonOrDefault('informe_tipos_montaje', null);

    for (const row of recordatorios) {
      const key = str(row.clave_evento);
      if (!key) continue;
      if (!Array.isArray(state.reminders[key])) state.reminders[key] = [];
      state.reminders[key].push({
        id: str(row.id),
        date: toIsoDate(row.fecha_recordatorio),
        time: toHHmm(row.hora_recordatorio),
        channel: str(row.medio),
        notes: str(row.notas),
        createdAt: str(row.creado_en_iso) || new Date().toISOString(),
        createdByUserId: str(row.id_usuario_creador),
        finalizado: !!row.finalizado,
      });
    }

    try {
      const [solicitudes] = await conn.query(
        'SELECT * FROM solicitudes_autorizacion ORDER BY fecha_solicitud DESC LIMIT 200'
      );
      state.discountAuthRequests = solicitudes.map((r) => ({
        id: Number(r.id),
        eventoId: str(r.evento_id),
        cotizacionId: str(r.cotizacion_id),
        solicitanteId: str(r.solicitante_id),
        autorizadorId: str(r.autorizador_id),
        tipoDescuento: str(r.tipo_descuento),
        valorDescuento: Number(r.valor_descuento),
        montoDescuento: Number(r.monto_descuento),
        estado: str(r.estado),
        eventoNombre: str(r.evento_nombre),
        eventoCliente: str(r.evento_cliente),
        eventoFecha: str(r.evento_fecha),
        eventoSalon: str(r.evento_salon),
        eventoTotal: Number(r.evento_total),
        respuestaMotivo: r.respuesta_motivo || null,
        fechaSolicitud: r.fecha_solicitud,
        fechaRespuesta: r.fecha_respuesta,
      }));
    } catch {
      state.discountAuthRequests = [];
    }

    return { state, updatedAt: new Date().toISOString() };
  } finally {
    conn.release();
  }
}
