import { loadState } from '../../services/stateService';
import { numberToWords } from '../numberToWords';
import { TIEMPOS_COMIDA } from '../../modules/informes/constants/tiemposComida.js';
import api from '../../services/api';
import { buildMenuMontajeSectionHtmlOnly } from './printMenuMontaje';
import { buildStandardQuoteHtml } from './printQuoteHtmlTemplate';
import {
  escapeHtml,
  buildTemplatePrintContextFromQuoteData,
  fillTemplateHtmlTokens,
  quoteMoney,
  normalizeDocDate,
  formatAdvanceDetail,
  classifyQuoteItem,
  buildQuoteRowsHtml,
} from './printHelpers';

export const generateQuotePrintDocument = async (quote, user, printOption = "standard", event = null) => {
  try {
    // Load CRM state first so contractTemplates are available for template resolution
    let companies = [];
    let users = [];
    let ctplsFromState = [];
    try {
      const crmState = await loadState();
      companies = Array.isArray(crmState?.companies) ? crmState.companies : [];
      users = Array.isArray(crmState?.users) ? crmState.users : [];
      ctplsFromState = Array.isArray(crmState?.contractTemplates) ? crmState.contractTemplates : [];
    } catch (err) {
      console.error("Error loading CRM state for print:", err);
    }
    // Use contractTemplates from state if not already on quote
    if (!Array.isArray(quote.contractTemplates) || !quote.contractTemplates.length) {
      quote.contractTemplates = ctplsFromState;
    }

    let dynamicSignatureUrl = null;
    const sellerId = quote?.userId || event?.userId || user?.id;
    const sellerUser = (users || []).find(u => String(u.id) === String(sellerId))
      || (user?.id ? (users || []).find(u => String(u.id) === String(user.id)) : null)
      || user
      || {};

    if (sellerId) {
      try {
        const res = await api.get(`/api/usuarios/${sellerId}/media`);
        if (res && res.firma_data_url) {
          dynamicSignatureUrl = res.firma_data_url;
        }
      } catch (err) {
        console.warn("Could not fetch seller signature dynamically:", err);
      }
    }

    let htmlContent = "";
    let quoteHeaderImage = '';

    // Collect selected template IDs (support both legacy single and new multi)
    const rawSelectedIds = [];
    if (Array.isArray(quote.templateIds) && quote.templateIds.length > 0) {
      rawSelectedIds.push(...quote.templateIds);
    } else if (quote.templateId) {
      rawSelectedIds.push(quote.templateId);
    }

    // Map legacy IDs to new ones
    const mappedIds = rawSelectedIds.map(id => {
      if (id === "contrato_corp" || id === "contrato_social") return "ctpl_jardines";
      if (id === "contrato_hosp") return "ctpl_servihosp";
      return id;
    });

    // Deduplicate
    const selectedIds = Array.from(new Set(mappedIds));

    if (selectedIds.length > 0 && printOption !== "sin_precios") {
      console.log("=== generateQuotePrintDocument Debug ===");
      console.log("selectedIds:", selectedIds);
      console.log("eventType:", quote.eventType);
      console.log("quote.templateIds:", quote.templateIds);
      console.log("quote.templateId:", quote.templateId);
      const ctpls = Array.isArray(quote.contractTemplates) ? quote.contractTemplates : [];
      const allHtmlParts = [];

      for (const tplId of selectedIds) {
        // Resolve template filename
        let fileName = "";
        let tplHeaderImage = '';
        let tplFooterImage = '';
        const matched = ctpls.find(t => String(t.id) === String(tplId));
        if (matched) {
          fileName = matched.filename;
          tplHeaderImage = matched.headerImage;
          tplFooterImage = matched.footerImage;
        }
        // Legacy fallback for quotes saved before contractTemplates config
        if (!fileName) {
          if (tplId === "contrato_corp") {
            fileName = "Jardines_Corp.html";
            tplHeaderImage = 'Encabezadojdl.png';
          } else if (tplId === "contrato_social") {
            fileName = "Jardines_Soci.html";
            tplHeaderImage = 'Encabezadojdl.png';
          } else if (tplId === "contrato_hosp") {
            fileName = "ServiHosp_Soci.html";
            tplHeaderImage = 'EncabezadoServ.jpg';
            tplFooterImage = 'piedepaginajdl.png';
          }
        }

        if (!fileName) continue;

        let resolvedFileName = fileName;
        const eventType = String(quote.eventType || '').toUpperCase().trim();
        if (fileName === "Jardines.html") {
          if (eventType === "CORPORATIVO") {
            resolvedFileName = "Jardines_Corp.html";
          } else if (eventType === "HABITACIONES" || eventType.includes("HABITACION") || eventType.includes("HOSPED")) {
            resolvedFileName = "Jardines_Hab.html";
          } else {
            resolvedFileName = "Jardines_Soci.html";
          }
        } else if (fileName === "ServiHosp.html") {
          if (eventType === "CORPORATIVO") {
            resolvedFileName = "ServiHosp_Corp.html";
          } else if (eventType === "HABITACIONES" || eventType.includes("HABITACION") || eventType.includes("HOSPED")) {
            resolvedFileName = "ServiHosp_Hab.html";
          } else {
            resolvedFileName = "ServiHosp_Soci.html";
          }
        }

        console.log(`Processing tplId: "${tplId}" -> fileName: "${fileName}" -> resolvedFileName: "${resolvedFileName}"`);
        try {
          const res = await fetch(`/templates/${resolvedFileName}`);
          if (!res.ok) continue;
          let tplHtml = await res.text();
          tplHtml = tplHtml.replace(/src="([a-zA-Z0-9_.-]+)"/g, 'src="/templates/$1"');

          const contextMap = buildTemplatePrintContextFromQuoteData(quote, user);
          tplHtml = fillTemplateHtmlTokens(tplHtml, contextMap);

          const parser = new DOMParser();
          const tplDoc = parser.parseFromString(tplHtml, "text/html");
          const rawTplStyleText = tplDoc.head
            ? Array.from(tplDoc.head.querySelectorAll("style")).map((node) => node.textContent || "").join("\n")
            : "";
          const tplStyleText = rawTplStyleText
            .replace(/@media prints*{[sS]*?}(?=.[a-zA-Z0-9_-]+{|[a-z]+{|$)/g, "")
            .replace(/@pages*{[sS]*?}/g, "")
            .replace(/html,body{[sS]*?}/g, "");

          let tplBody = tplDoc.body ? tplDoc.body.innerHTML : tplHtml;

          if (tplDoc.body) {
            // Use configured header/footer images, or fall back to extracting from DOM
            let headerHtml = '';
            let footerHtml = '';
            if (tplHeaderImage) {
              headerHtml = `<img src="/templates/${tplHeaderImage}" alt="" style="display:block;width:100%;" />`;
            } else if (tplHeaderImage === undefined) {
              const headerImg = tplDoc.body.querySelector(".contract-header img, .contract-header-print img");
              if (headerImg) headerHtml = headerImg.outerHTML;
            }
            if (tplFooterImage) {
              footerHtml = `<img src="/templates/${tplFooterImage}" alt="" style="display:block;width:100%;" />`;
            } else if (tplFooterImage === undefined) {
              const footerImg = tplDoc.body.querySelector(".contract-footer img, .contract-footer-print img");
              if (footerImg) footerHtml = footerImg.outerHTML;
            }

            tplDoc.body
              .querySelectorAll(".contract-header, .contract-header-print, .contract-footer, .contract-footer-print, script")
              .forEach((node) => node.remove());

            function _isTplElEmpty(el) {
              if (el.textContent.trim()) return false;
              if (el.querySelector('img, svg, canvas, video, iframe')) return false;
              return true;
            }
            let lastChild = tplDoc.body.lastElementChild;
            while (lastChild && _isTplElEmpty(lastChild)) {
              const prev = lastChild.previousElementSibling;
              lastChild.remove();
              lastChild = prev;
            }

            // Determine main document header from first template
            if (!quoteHeaderImage) {
              if (tplHeaderImage) {
                quoteHeaderImage = tplHeaderImage;
              } else if (tplHeaderImage === undefined && headerHtml) {
                const srcMatch = headerHtml.match(/src="([^"]+)"/);
                if (srcMatch) quoteHeaderImage = srcMatch[1].replace('/templates/', '');
              }
              if (!quoteHeaderImage) quoteHeaderImage = 'Encabezadojdl.png';
            }

            if (headerHtml || footerHtml) {
              const repeatHead = headerHtml ? `<tr class="contractPrintHead"><td class="contractPrintCell">${headerHtml}</td></tr>` : "";
              const repeatFoot = footerHtml ? `<tr class="contractPrintFoot"><td class="contractPrintCell">${footerHtml}</td></tr>` : "";
              const bodyRows = Array.from(tplDoc.body.children)
                .map((node) => `<tr class="contractPrintRow"><td class="contractPrintContent">${node.outerHTML}</td></tr>`)
                .join("");

              tplBody = `
                <style>
                  .contractPrintFrame{ width:100%; border-collapse:collapse; table-layout:fixed; }
                  .contractPrintHead,.contractPrintFoot{ display:table-row; }
                  .contractPrintCell{ padding:0; }
                  .contractPrintRow{ break-inside:auto; page-break-inside:auto; }
                  .contractPrintContent{ padding:0; }
                  @media print{
                    .contractPrintFrame thead{ display:table-header-group; }
                    .contractPrintFrame tfoot{ display:table-footer-group; }
                    .contractPrintHead .contractPrintCell{ padding:0 0 4mm; }
                    .contractPrintFoot .contractPrintCell{ padding:4mm 0 0; }
                    .contractPrintHead img{ display:block; width:100%; object-position:center top; }
                    .contractPrintFoot img{ display:block; width:100%; object-position:center bottom; }
                  }
                </style>
                <table class="contractPrintFrame"><thead>${repeatHead}</thead><tfoot>${repeatFoot}</tfoot><tbody>${bodyRows}</tbody></table>
              `;
            } else {
              tplBody = tplDoc.body.innerHTML;
            }
          }

          allHtmlParts.push(`
            <style>${tplStyleText}</style>
            <div class="templateAttachBody">
              <div class="templateAttach" style="margin-top:20px; font-family:Arial,sans-serif;">
                ${tplBody}
              </div>
            </div>
          `);
        } catch (e) {
          console.warn("Error loading contract template:", fileName, e);
        }
      }

      htmlContent = allHtmlParts.join('<div class="page-break"></div>');
    }
    let mmContentHtml = "";
    if (printOption === "completa" || printOption === "sin_precios") {
      let quoteWithMm = quote;
      // Forzar reconstrucción desde la API para incluir datos actualizados (notas, etc.)
      const _forceRebuild = true;
      if (_forceRebuild || !quote.menuMontajeEntries?.length) {
        const apiBase = import.meta.env.VITE_API_URL || window.location.origin;
        const token = localStorage.getItem('token');
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        let info = null;
        const tryFetch = async (url) => {
          const res = await fetch(url, { headers });
          if (res.ok) return await res.json();
          return null;
        };
        try {
          const occId = quote.id || event?.id;
          if (occId) {
            info = await tryFetch(`${apiBase}/api/informes/${occId}`);
          }
          if (!info) {
            // Try stripping slot suffix from occId (evt_xxx_s1_20260620 -> evt_xxx)
            if (occId) {
              const baseId = String(occId).replace(/_(s|slot)\d+_\d{6,}$/, '');
              if (baseId !== String(occId)) {
                info = await tryFetch(`${apiBase}/api/informes/${baseId}`);
              }
            }
          }
          if (!info) {
            const nombre = event?.name || quote.companyName;
            const fecha = event?.date || quote.eventDate;
            const salon = event?.salon || quote.venue;
            if (fecha) {
              const params = new URLSearchParams({ fecha });
              if (nombre) params.set('nombre', nombre);
              if (salon) params.set('salon', salon);
              info = await tryFetch(`${apiBase}/api/informes/por-evento?${params}`);
            }
          }
        } catch (e) {
          console.warn("No se pudieron cargar menus del POS:", e);
        }
        if (info?.dias?.length) {
          // Determinar qué días del informe del POS deben aparecer en el PDF.
          // Prioridad de la fuente de verdad:
          //   1. `quote.printValidDates` (fechas que el usuario ve en su
          //      carrito) — si el frontend lo pasó, lo respetamos.
          //   2. `quote.items` serviceDate — si el frontend no pasó nada,
          //      usamos los días que tienen items.
          //   3. Rango [quote.eventDate, quote.endDate] — fallback final.
          const normDate = (s) => {
            if (!s) return '';
            const str = String(s);
            return str.length >= 10 ? str.slice(0, 10) : str;
          };
          const validDays = new Set(
            (Array.isArray(quote.printValidDates) ? quote.printValidDates : [])
              .map(d => normDate(d))
              .filter(Boolean)
          );
          const itemsDays = new Set(
            (Array.isArray(quote.items) ? quote.items : [])
              .map(it => normDate(it?.serviceDate || it?.date || it?.eventDate))
              .filter(Boolean)
          );
          const rangeStart = normDate(quote.eventDate);
          const rangeEnd = normDate(quote.endDate || quote.eventDate);
          const inRange = (dateStr) => {
            if (!dateStr) return true;
            const d = normDate(dateStr);
            if (rangeStart && d < rangeStart) return false;
            if (rangeEnd && d > rangeEnd) return false;
            return true;
          };
          const allowedDays = validDays.size > 0
            ? validDays
            : (itemsDays.size > 0 ? itemsDays : null);
          const diasFiltrados = (info.dias || []).filter(d => {
            const dayKey = normDate(d?.fecha_evento);
            if (!dayKey) return true; // sin fecha → no filtrar
            if (allowedDays) {
              return allowedDays.has(dayKey);
            }
            return inRange(dayKey);
          });
          // Las tarjetas de días extendidos de un evento multi-día ("evt_xxx_s2",
          // "evt_xxx_s3") comparten EL MISMO informe guardado bajo el id base
          // ("evt_xxx"), cuyo día queda registrado con la fecha del primer día.
          // Por eso su fecha no coincide con la del carrito y el filtro los
          // descarta, dejando el contrato sin menú/montaje. Si ninguna fecha del
          // informe coincide con las fechas visibles, mostramos el menú/montaje
          // completo del informe en lugar de omitirlo.
          const diasAUsar = diasFiltrados.length > 0
            ? diasFiltrados
            : (info.dias || []);
          const eventSalon = info.Salon || quote.salon || event?.salon || 'Salón';
          const entries = diasAUsar.map(d => {
            const itemsList = Array.isArray(d.items) ? d.items : [];
            let itemsTiempoComida = [];
            if (d.descripcion_montaje) {
              try {
                const parsed = typeof d.descripcion_montaje === 'string'
                  ? JSON.parse(d.descripcion_montaje)
                  : d.descripcion_montaje;
                if (parsed?._v === 2) {
                  itemsTiempoComida = Array.isArray(parsed.items_tiempo_comida) ? parsed.items_tiempo_comida : [];
                }
              } catch { /* ignore */ }
            }

            // Agrupar items por tiempo de comida
            const grupos = {};
            itemsList.forEach((item, idx) => {
              const tcId = itemsTiempoComida[idx] || '__sin_asignar';
              if (!grupos[tcId]) grupos[tcId] = [];
              grupos[tcId].push(item);
            });

            const formatItemLine = (item) => {
              const parts = [item.ingrediente_nombre];
              const tipoItem = String(item.ingrediente_tipo || '').toLowerCase();
              const esProteina = ['carne', 'proteina', 'proteína', 'proteinas', 'proteínas'].includes(tipoItem);
              if (esProteina && item.cantidad_total) {
                const qty = parseInt(item.cantidad_total, 10);
                if (qty > 0) parts.push(`Cantidad: ${qty}`);
              }
              if (item.metodo_preparacion) {
                parts.push(`Preparación: ${item.metodo_preparacion}`);
              }
              if (item.opcion_nombre) {
                parts.push(item.opcion_nombre);
              }
              if (item.notas) {
                parts.push(`📝 ${item.notas}`);
              }
              return parts.filter(Boolean).join('  ');
            };

            const menuLines = [];
            for (const tc of TIEMPOS_COMIDA) {
              if (grupos[tc.id] && grupos[tc.id].length > 0) {
                menuLines.push(`[${tc.label.toUpperCase()}]`);
                grupos[tc.id].forEach(item => {
                  menuLines.push(`  ${formatItemLine(item)}`);
                });
                menuLines.push('');
                delete grupos[tc.id];
              }
            }
            if (grupos['__sin_asignar'] && grupos['__sin_asignar'].length > 0) {
              menuLines.push('[SIN ASIGNAR]');
              grupos['__sin_asignar'].forEach(item => {
                menuLines.push(`  ${formatItemLine(item)}`);
              });
            }
            const menuText = menuLines.join('\n') || 'Sin platillo asignado';
            let montajeText = '';
            if (d.descripcion_montaje) {
              try {
                const parsed = typeof d.descripcion_montaje === 'string'
                  ? JSON.parse(d.descripcion_montaje)
                  : d.descripcion_montaje;
                if (parsed?._v === 2) {
                  const mjs = Array.isArray(parsed.montajes) ? parsed.montajes : [];
                  const LABEL_MAP = { salon: 'Salón', tipo_montaje: 'Tipo de montaje', num_personas: 'No. Personas', horario: 'Horario', equipo_necesario: 'Equipo necesario', manteleria: 'Mantelería', mesas: 'Mesas', sillas: 'Sillas', observaciones: 'Comentarios del Montaje' };
                  montajeText = mjs.map(m => {
                    const raw = m?.descripcion ?? m ?? '';
                    if (typeof raw === 'string') return raw;
                    if (typeof raw === 'object' && raw !== null) {
                      if (raw.text) return raw.text;
                      if (Array.isArray(raw.partes)) return raw.partes.map(p => typeof p === 'object' ? (p.text || p.nombre || '') : String(p)).filter(Boolean).join(', ');
                      const lines = [];
                      for (const [key, val] of Object.entries(raw)) {
                        if (val === null || val === undefined || val === '') continue;
                        const label = LABEL_MAP[key] || key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, ' ');
                        lines.push(`${label}: ${String(val)}`);
                      }
                      return lines.join('\n');
                    }
                    return String(raw);
                  }).filter(Boolean).join('\n');
                  if (parsed.alertaCustom?.trim()) {
                    montajeText += `\n[Alertas]\n${parsed.alertaCustom}`;
                  }
                  if (Array.isArray(parsed.alertas) && parsed.alertas.length) {
                    montajeText += `\n[Alertas]\n${parsed.alertas.join(', ')}`;
                  }
                }
              } catch { /* ignore */ }
            }
            return {
              date: d.fecha_evento ? d.fecha_evento.slice(0, 10) : '',
              salon: eventSalon,
              menuDescription: menuText,
              montajeDescription: montajeText || 'Sin montaje asignado',
              comentarioMenu: d.comentario_menu || '',
            };
          }).filter(e => e.date);
          if (entries.length) {
            quoteWithMm = { ...quote, menuMontajeEntries: entries };
          }
        }
      }
      // Si el fetch de la API no devolvió datos, usar entradas cacheadas del quote
      if (!quoteWithMm.menuMontajeEntries?.length && Array.isArray(quote.menuMontajeEntries) && quote.menuMontajeEntries.length > 0) {
        quoteWithMm = quote;
      }
      if (quoteWithMm.menuMontajeEntries?.length) {
        mmContentHtml = buildMenuMontajeSectionHtmlOnly(event, quoteWithMm, "full", { companies, users });
      }
    }

    const itemsRaw = Array.isArray(quote.items) ? quote.items : [];
    // Capa extra de seguridad: si el frontend pasó `printValidDates`,
    // filtramos los items que no estén en esas fechas. Así el PDF nunca
    // puede mostrar items "huérfanos" aunque el llamador no haya filtrado.
    let items = itemsRaw;
    if (Array.isArray(quote.printValidDates) && quote.printValidDates.length > 0) {
      const allowed = new Set(
        quote.printValidDates.map(d => String(d || '').slice(0, 10)).filter(Boolean)
      );
      items = itemsRaw.filter(it => {
        const sd = String(it?.serviceDate || it?.date || it?.eventDate || '').slice(0, 10);
        if (sd.length !== 10) return true;
        return allowed.has(sd);
      });
    }
    const subtotalDoc = Number(quote.subtotal || items.reduce((sum, item) => {
      const qty = Number(item?.qty ?? item?.quantity ?? 0);
      const price = Number(item?.price || 0);
      return sum + Number(item?.total ?? qty * price);
    }, 0));
    const isDiscountApproved = quote.isDiscountApproved !== false;
    const discountDoc = isDiscountApproved ? Number(quote.discountAmount || 0) : 0;
    const netSubtotalDoc = Math.max(0, subtotalDoc - discountDoc);

    // Tip sólo se incluye en documento impreso cuando printOption === 'completa' (Cotización + Contrato)
    // En 'standard' (cotización comercial normal) NO se muestra ni suma propina según requerimiento de negociación.
    const rawTipDoc = Number(quote.tipAmount !== undefined && quote.tipAmount !== null ? quote.tipAmount : (quote.tipValue || 0));
    const tipDoc = (printOption === "completa" && rawTipDoc > 0) ? rawTipDoc : 0;

    const totalDoc = (printOption === "completa")
      ? Number(quote.total || (netSubtotalDoc + tipDoc))
      : netSubtotalDoc;

    const docCurrency = quote.currency || 'GTQ';
    const wordsVal = numberToWords(totalDoc);
    const currencyName = docCurrency === 'USD' ? 'DÓLARES' : 'QUETZALES';
    const totalInWords = `${wordsVal} ${currencyName}`;
    const advances = Array.isArray(quote.advances) ? quote.advances : [];
    const totalAnticiposDoc = advances.reduce((sum, advance) => sum + Number(advance?.amount || 0), 0);
    const saldoDoc = Math.max(0, totalDoc - totalAnticiposDoc);
    const saldoAFavorDoc = Math.max(0, totalAnticiposDoc - totalDoc);
    const docDate = normalizeDocDate(quote.docDate || quote.quotedAt?.split("T")[0] || new Date().toISOString().slice(0, 10));
    const docHeaderImage = quoteHeaderImage || 'Encabezadojdl.png';
    let quoteHeaderSrc = `/templates/${docHeaderImage}`;
    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      try {
        const origin = window.location.origin || '';
        const imgResp = await fetch(`${origin}/templates/${docHeaderImage}`);
        if (imgResp.ok) {
          const imgBlob = await imgResp.blob();
          quoteHeaderSrc = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result || `${origin}/templates/${docHeaderImage}`);
            reader.onerror = () => resolve(`${origin}/templates/${docHeaderImage}`);
            reader.readAsDataURL(imgBlob);
          });
        }
      } catch (imgErr) {
        const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
        quoteHeaderSrc = `${origin}/templates/${docHeaderImage}`;
      }
    }
    
    // Determinar el prefijo según el formato de impresión
    let docPrefix = "COTIZACIÓN";
    if (printOption === "completa") {
      docPrefix = "CONTRATO";
    } else if (printOption === "sin_precios") {
      docPrefix = "INFORME";
    }
    
    const quoteDocLabel = `${docPrefix} ${String(quote.companyName || "JARDINES DEL LAGO").toUpperCase()}`;
    const discountLabel = Number(discountDoc) > 0 && quote.discountType === "PERCENT" && Number(quote.discountValue || 0) > 0
      ? `DESCUENTO (${Number(quote.discountValue).toFixed(2)}%)`
      : "DESCUENTO";
    const tipLabel = Number(tipDoc) > 0 && quote.tipType === "PERCENT" && Number(quote.tipValue || 0) > 0
      ? `PROPINA (${Number(quote.tipValue).toFixed(2)}%)`
      : "PROPINA";
    const itemsRowsHtml = buildQuoteRowsHtml(items, docCurrency);
    const sellerSignatureUrl = dynamicSignatureUrl || user?.signatureDataUrl || (user?.id ? users.find(u => String(u.id) === String(user.id))?.signatureDataUrl : null) || (user?.email ? users.find(u => String(u.email || '').toLowerCase() === String(user.email).toLowerCase())?.signatureDataUrl : null);
    const sellerSignatureHtml = sellerSignatureUrl
      ? `<img class="signatureImage" src="${escapeHtml(sellerSignatureUrl)}" alt="Firma vendedor" />`
      : "";
    const groupedSummary = items.reduce((acc, item) => {
      const key = classifyQuoteItem(item);
      const qty = Number(item?.qty ?? item?.quantity ?? 0);
      const price = Number(item?.price || 0);
      const total = Number(item?.total ?? qty * price);
      acc[key] = (acc[key] || 0) + total;
      return acc;
    }, {});
    const summaryRows = [
      { label: "Alimentos y bebidas", amount: groupedSummary["Alimentos y bebidas"] || 0 },
      { label: "Hospedaje jdl", amount: groupedSummary["Hospedaje jdl"] || 0 },
      { label: "Hospedaje terceros", amount: groupedSummary["Hospedaje terceros"] || 0 },
      { label: "Miscelaneos", amount: groupedSummary["Miscelaneos"] || 0 }
    ];

    const printNoPricesStyles = printOption === "sin_precios" ? `
      .quoteItemsTablePrint col.priceCol,
      .quoteItemsTablePrint col.totalCol,
      .quoteItemsTablePrint th:nth-child(3),
      .quoteItemsTablePrint th:nth-child(4),
      .quoteItemsTablePrint td:nth-child(3),
      .quoteItemsTablePrint td:nth-child(4),
      .quoteItemsTablePrint tfoot,
      .daySubtotalRow,
      .cargoSummarySection {
        display: none !important;
      }
      .quoteItemsTablePrint col.qtyCol { width: 15% !important; }
      .quoteItemsTablePrint col.descCol { width: 85% !important; }
    ` : "";

    const mmStyles = mmContentHtml ? `
      .mmReportWrap {
        --ink:#0f172a;
        --line:#d0c8b0;
        --line2:#e5dfd4;
        --soft:#f7f5f0;
        --brand:#1e3a5f;
        --brand2:#2a4b6e;
        --gold:#c9a961;
        --gold-light:#e8dcc4;
        padding: 0;
        margin-top: 20px;
      }
      .mmReportCard {
        width: 100%;
        margin: 0 auto 20px;
        border: 1px solid var(--line);
        border-radius: 10px;
        overflow: hidden;
        background: #ffffff;
        box-shadow: 0 6px 24px rgba(30,58,95,0.10);
      }
      .mmReportCard::before {
        content: "";
        display: block;
        height: 4px;
        background: linear-gradient(90deg, var(--brand), var(--gold), var(--brand));
      }
      .mmReportHead {
        background: linear-gradient(135deg, var(--brand), var(--brand2));
        color: #fff;
        padding: 14px 16px;
        font-size: 18px;
        font-weight: 800;
        letter-spacing: .6px;
        text-transform: uppercase;
        border-bottom: 2px solid var(--gold);
      }
      .mmReportMeta {
        display: grid;
        grid-template-columns: repeat(2, minmax(200px, 1fr));
        gap: 6px 14px;
        padding: 12px 16px;
        background: var(--soft);
        border-bottom: 1px solid var(--line2);
        font-size: 12.5px;
        line-height: 1.5;
      }
      .mmReportMeta b {
        color: var(--brand);
        font-weight: 700;
      }
      .mmReportBlock {
        padding: 14px 16px;
        border-bottom: 1px solid var(--line2);
      }
      .mmReportBlock:last-child { border-bottom: none; }
      .mmReportTitle {
        margin: 0 0 8px;
        font-size: 15px;
        line-height: 1.2;
        font-weight: 800;
        color: var(--brand);
        text-transform: uppercase;
        letter-spacing: .4px;
        border-bottom: 1px solid var(--gold-light);
        padding-bottom: 6px;
      }
      .mmReportText {
        margin: 0;
        white-space: pre-wrap;
        font-size: 12px;
        line-height: 1.4;
        color: var(--ink);
      }
      .mmReportSection {
        margin-top: 8px;
      }
      .mmReportSection:first-child {
        margin-top: 0;
      }
      .mmReportSubtitle {
        margin: 0 0 5px;
        font-size: 13px;
        font-weight: 800;
        letter-spacing: .3px;
        color: var(--brand);
        text-transform: uppercase;
        border-left: 3px solid var(--gold);
        padding-left: 8px;
      }
      .mmReportStack {
        display: grid;
        gap: 5px;
        margin-left: 10px;
      }
      .mmReportInlineFlow {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 14px;
        margin-left: 10px;
        align-items: baseline;
      }
      .mmReportInlinePair {
        display: inline-flex;
        align-items: baseline;
        gap: 3px;
        white-space: nowrap;
      }
      .mmReportInlineLabel {
        font-size: 12px;
        line-height: 1.4;
        font-weight: 800;
        letter-spacing: .15px;
        text-transform: uppercase;
        color: var(--brand);
        white-space: nowrap;
      }
      .mmReportMiniValue {
        font-size: 12px;
        line-height: 1.4;
        color: #0f172a;
        white-space: nowrap;
      }
      .mmReportSectionLine {
        margin: 0 0 6px 12px;
        font-size: 12px;
        line-height: 1.4;
        color: #0f172a;
      }
      .mmReportHr {
        margin: 8px 0;
        border: none;
        border-top: 1px solid var(--gold-light);
      }
      @media print {
        .mmReportGrid {
          grid-template-columns: repeat(2, minmax(260px, 1fr));
        }
        article.mmReportCard {
          box-shadow: none;
          margin: 0 0 10mm 0;
          page-break-after: always;
        }
        article.mmReportCard:last-of-type {
          page-break-after: avoid !important;
          break-after: avoid !important;
        }
      }
    ` : "";

    const finalHtml = buildStandardQuoteHtml({ advances, discountDoc, discountLabel, docCurrency, docDate, docPrefix, htmlContent, itemsRowsHtml, mmContentHtml, mmStyles, printNoPricesStyles, printOption, quote, quoteDocLabel, quoteHeaderSrc, saldoAFavorDoc, saldoDoc, sellerSignatureHtml, sellerUser, subtotalDoc, summaryRows, tipDoc, tipLabel, totalAnticiposDoc, totalDoc, totalInWords, user });

    // 1. En entorno de navegador, generamos un Blob URL autónomo para visualización e impresión instantánea sin depender de red ni del CSP del backend
    if (typeof window !== 'undefined' && typeof Blob !== 'undefined' && window.URL && typeof window.URL.createObjectURL === 'function') {
      const blob = new Blob([finalHtml], { type: 'text/html;charset=utf-8' });
      return URL.createObjectURL(blob);
    }

    // 2. Fallback backend: solo para entornos sin soporte de Blob URL
    try {
      const apiBase = (typeof window !== 'undefined' && window.location?.origin) || '';
      const token = typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null;
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      };
      const res = await fetch(`${apiBase}/api/print/prepare`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ html: finalHtml })
      });
      if (res.ok) {
        const data = await res.json();
        return `${apiBase}/api/print/render/${data.id}`;
      }
    } catch (fallbackErr) {
      console.warn("Fallback de impresión en backend no disponible:", fallbackErr);
    }

    return false;
  } catch (err) {
    console.error("Error generating print document:", err);
    return false;
  }
};
