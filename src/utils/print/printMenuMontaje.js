import { TIEMPOS_COMIDA } from '../../modules/informes/constants/tiemposComida.js';
import { escapeHtml, collectCurrentDocumentStyles } from './printHelpers';

export function renderMenuMontajeRichText(rawText) {
  const value = String(rawText || "").trim();
  if (!value) return `<p class="mmReportText">-</p>`;
  const lines = String(rawText || "").split(/\r?\n/);
  const htmlParts = [];
  let paragraphBuffer = [];
  let sectionTitle = "";
  let sectionItems = [];
  const flushParagraph = () => {
    if (!paragraphBuffer.length) return;
    const chunk = paragraphBuffer.join("\n");
    htmlParts.push(`<p class="mmReportText">${escapeHtml(chunk)}</p>`);
    paragraphBuffer = [];
  };
  const flushSection = () => {
    if (!sectionTitle) return;
    if (/^PLATO\s+\d+$/i.test(sectionTitle) && sectionItems.length) {
      const compactSegments = sectionItems
        .flatMap((item) => String(item || "").split(/\s+\|\s+/))
        .map((item) => String(item || "").trim())
        .filter(Boolean);
      const rows = compactSegments.map((segment) => {
        const match = segment.match(/^([^()]+?)\s*\((.*)\)$/);
        if (match) {
          return {
            label: String(match[1] || "").trim().toUpperCase(),
            value: String(match[2] || "").trim() || "-",
          };
        }
        return { label: "DETALLE", value: segment };
      });
      htmlParts.push(`
        <section class="mmReportSection">
          <div class="mmReportSubtitle">${escapeHtml(sectionTitle)}</div>
          <div class="mmReportInlineFlow">
            ${rows.map((row) => `
              <span class="mmReportInlinePair"><span class="mmReportInlineLabel">[${escapeHtml(row.label)}]</span> <span class="mmReportMiniValue">${escapeHtml(row.value)}</span></span>
            `).join("")}
          </div>
        </section>
      `);
      sectionTitle = "";
      sectionItems = [];
      return;
    }
    if (/^MONTAJE$/i.test(sectionTitle) && sectionItems.length) {
      const compactSegments = sectionItems
        .flatMap((item) => String(item || "").split(/\s+\|\s+/))
        .map((item) => String(item || "").trim())
        .filter(Boolean);
      const rows = compactSegments.map((segment) => {
        const match = segment.match(/^([^()]+?)\s*\((.*)\)$/);
        if (match) {
          return {
            label: String(match[1] || "").trim().toUpperCase(),
            value: String(match[2] || "").trim() || "-",
          };
        }
        const pair = segment.match(/^([^:]+):\s*(.*)$/);
        if (pair) {
          return {
            label: String(pair[1] || "").trim().toUpperCase(),
            value: String(pair[2] || "").trim() || "-",
          };
        }
        return { label: "DETALLE", value: segment };
      });
      htmlParts.push(`
        <section class="mmReportSection">
          <div class="mmReportSubtitle">${escapeHtml(sectionTitle)}</div>
          <div class="mmReportInlineFlow">
            ${rows.map((row) => `
              <span class="mmReportInlinePair"><span class="mmReportInlineLabel">[${escapeHtml(row.label)}]</span> <span class="mmReportMiniValue">${escapeHtml(row.value)}</span></span>
            `).join("")}
          </div>
        </section>
      `);
      sectionTitle = "";
      sectionItems = [];
      return;
    }
    const tiempoDef = TIEMPOS_COMIDA.find((t) => t.id === sectionTitle || t.label.toUpperCase() === sectionTitle.toUpperCase());
    if (tiempoDef && sectionItems.length) {
      const itemsHtml = sectionItems
        .flatMap((item) => String(item || "").split(/\s+\|\s+/))
        .map((item) => String(item || "").trim())
        .filter(Boolean)
        .map((item) => `<p class="mmReportSectionLine">${escapeHtml(item)}</p>`)
        .join("");
      htmlParts.push(`
        <section class="mmReportSection">
          <div class="mmReportSubtitle">${escapeHtml(tiempoDef.label.toUpperCase())}</div>
          ${itemsHtml}
        </section>
      `);
      sectionTitle = "";
      sectionItems = [];
      return;
    }
    const textValue = sectionItems.length ? sectionItems.join(" | ") : "-";
    const itemsHtml = `<p class="mmReportSectionLine">${escapeHtml(textValue)}</p>`;
    htmlParts.push(`
      <section class="mmReportSection">
        <div class="mmReportSubtitle">${escapeHtml(sectionTitle)}</div>
        ${itemsHtml}
      </section>
    `);
    sectionTitle = "";
    sectionItems = [];
  };
  for (const line of lines) {
    const normalized = String(line || "").trim();
    if (/^<hr\s*\/?>$/i.test(normalized) || /^[-_]{6,}$/.test(normalized) || /^\[\[HR\]\]$/i.test(normalized)) {
      flushParagraph();
      flushSection();
      htmlParts.push(`<hr class="mmReportHr" />`);
      continue;
    }
    const sectionMatch = normalized.match(/^\[(.+)\]$/);
    if (sectionMatch) {
      flushParagraph();
      flushSection();
      sectionTitle = String(sectionMatch[1] || "").trim();
      continue;
    }
    if (!normalized) {
      flushParagraph();
      flushSection();
      continue;
    }
    if (sectionTitle) {
      const content = normalized.replace(/^-+\s*/, "");
      if (content) sectionItems.push(content);
      continue;
    }
    paragraphBuffer.push(line);
  }
  flushParagraph();
  flushSection();
  return htmlParts.join("") || `<p class="mmReportText">-</p>`;
}

export function buildMenuMontajeSectionHtmlOnly(ev, quoteLike, reportMode = "full", { companies = [], users = [] } = {}) {
  const quote = quoteLike || {};
  const entries = (Array.isArray(quote?.menuMontajeEntries) ? quote.menuMontajeEntries : [])
    .filter((x) => String(x?.date || "").trim() && String(x?.salon || "").trim());
  if (!entries.length) return "";

  const explicitName = String(quote.companyName || ev?.name || "").trim();
  let company = (companies || []).find((c) => String(c.id || "").trim() === String(quote.companyId || "").trim());
  if (company && explicitName) {
    const compNameNorm = String(company.name || "").trim().toLowerCase();
    const expNameNorm = explicitName.toLowerCase();
    if (compNameNorm !== expNameNorm) {
      const byName = (companies || []).find((c) => String(c.name || "").trim().toLowerCase() === expNameNorm);
      company = byName || null;
    }
  }
  const institutionName = explicitName || String(company?.name || "-").trim() || "-";
  const manager = company?.managers?.find((m) => String(m.id || "") === String(quote.managerId || ""));
  const seller = (users || []).find((u) => String(u.id || "") === String(ev?.userId || ""));

  const byDate = new Map();
  for (const row of entries) {
    if (!byDate.has(row.date)) byDate.set(row.date, []);
    byDate.get(row.date).push(row);
  }
  const orderedDates = Array.from(byDate.keys()).sort((a, b) => a.localeCompare(b));

  return orderedDates.map((date, idx) => {
    const rows = byDate.get(date) || [];
    rows.sort((a, b) => String(a.salon || "").localeCompare(String(b.salon || "")));
    const blocks = rows.map((r) => `
      <div class="mmReportBlock">
        <h2 class="mmReportTitle">MENU - ${escapeHtml(String(r.salon || "").toUpperCase())} - ${escapeHtml(date)}</h2>
        ${renderMenuMontajeRichText(String(r.menuDescription || ""))}
      </div>
      ${r.comentarioMenu ? `
      <div class="mmReportBlock mmReportBlock--comentarioMenu">
        <h2 class="mmReportTitle">COMENTARIOS DEL MENÚ - ${escapeHtml(date)}</h2>
        ${renderMenuMontajeRichText(String(r.comentarioMenu || ""))}
      </div>` : ""}
      ${reportMode === "menu_only" ? "" : `
      <div class="mmReportBlock">
        <h2 class="mmReportTitle">MONTAJE - ${escapeHtml(String(r.salon || "").toUpperCase())} - ${escapeHtml(date)}</h2>
        ${renderMenuMontajeRichText(String(r.montajeDescription || ""))}
      </div>`}
    `).join("");

    const isLast = idx === orderedDates.length - 1;
    const pageBreakStyle = isLast ? "" : "page-break-after: always;";

    return `
      <article class="mmReportCard" style="${pageBreakStyle}">
        <div class="mmReportHead">${escapeHtml(institutionName)} - MENU & MONTAJE - ${escapeHtml(date)}</div>
        <div class="mmReportMeta">
          <div><b>Encargado evento:</b> ${escapeHtml(String(manager?.name || quote.contact || "-"))}</div>
          <div><b>No cotizacion:</b> ${escapeHtml(String(quote.code || "-"))}</div>
          <div><b>Tipo evento:</b> ${escapeHtml(String(quote.eventType || ev?.name || "-"))}</div>
          <div><b>Fecha cotizacion:</b> ${escapeHtml(String(quote.docDate || "-"))}</div>
          <div><b>Horario:</b> ${escapeHtml(String(quote.schedule || `${ev?.startTime || ""} a ${ev?.endTime || ""}`.trim() || "-"))}</div>
          <div><b>Telefono:</b> ${escapeHtml(String(quote.phone || manager?.phone || "-"))}</div>
          <div><b>Fecha evento:</b> ${escapeHtml(date)}</div>
          <div><b>No Pax:</b> ${escapeHtml(String(quote.people || ev?.pax || "-"))}</div>
          <div><b>No Folio:</b> ${escapeHtml(String(quote.folio || "0"))}</div>
          <div><b>Vendedor:</b> ${escapeHtml(String(seller?.fullName || seller?.name || "-"))}</div>
        </div>
        ${blocks}
      </article>
    `;
  }).join("");
}

export function buildMenuMontajeReportHtml(ev, quoteLike, reportMode = "full", { companies = [], users = [] } = {}) {
  const quote = quoteLike || {};
  const explicitName = String(quote.companyName || ev?.name || "").trim();
  let company = (companies || []).find((c) => String(c.id || "").trim() === String(quote.companyId || "").trim());
  if (company && explicitName) {
    const compNameNorm = String(company.name || "").trim().toLowerCase();
    const expNameNorm = explicitName.toLowerCase();
    if (compNameNorm !== expNameNorm) {
      const byName = (companies || []).find((c) => String(c.name || "").trim().toLowerCase() === expNameNorm);
      company = byName || null;
    }
  }
  const institutionName = explicitName || String(company?.name || "-").trim() || "-";

  const sectionHtml = buildMenuMontajeSectionHtmlOnly(ev, quoteLike, reportMode, { companies, users });

  const liveStyles = collectCurrentDocumentStyles();
  const docTitle = reportMode === "menu_only"
    ? `${institutionName} - INFORME MENU`
    : `${institutionName} - MENU & MONTAJE`;
  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(docTitle)}</title>
  ${liveStyles ? `<style data-mm-live-styles>${liveStyles}</style>` : ""}
  <style>
    :root{
      --ink:#0f172a;
      --line:#d0c8b0;
      --line2:#e5dfd4;
      --soft:#f7f5f0;
      --brand:#1e3a5f;
      --brand2:#2a4b6e;
      --gold:#c9a961;
      --gold-light:#e8dcc4;
    }
    *{ box-sizing:border-box; }
    html,body{ margin:0; padding:0; }
    body{
      font-family:"Segoe UI", Arial, sans-serif;
      background:#f1f3f6;
      color:var(--ink);
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .mmReportWrap{
      padding:18px;
    }
    .mmReportCard{
      max-width:1100px;
      margin:0 auto 16px;
      border:1px solid var(--line);
      border-radius:10px;
      overflow:hidden;
      background:#ffffff;
      box-shadow:0 6px 24px rgba(30,58,95,0.10);
    }
    .mmReportCard::before{
      content:"";
      display:block;
      height:4px;
      background:linear-gradient(90deg, var(--brand), var(--gold), var(--brand));
    }
    .mmReportHead{
      background:linear-gradient(135deg, var(--brand), var(--brand2));
      color:#fff;
      padding:14px 16px;
      font-size:18px;
      font-weight:800;
      letter-spacing:.6px;
      text-transform:uppercase;
      border-bottom:2px solid var(--gold);
    }
    .mmReportMeta{
      display:grid;
      grid-template-columns:repeat(2, minmax(200px, 1fr));
      gap:6px 14px;
      padding:12px 16px;
      background:var(--soft);
      border-bottom:1px solid var(--line2);
      font-size:12.5px;
      line-height:1.5;
    }
    .mmReportMeta b{
      color:var(--brand);
      font-weight:700;
    }
    .mmReportBlock{
      padding:14px 16px;
      border-bottom:1px solid var(--line2);
    }
    .mmReportBlock:last-child{ border-bottom:none; }
    .mmReportTitle{
      margin:0 0 8px;
      font-size:15px;
      line-height:1.2;
      font-weight:800;
      color:var(--brand);
      text-transform:uppercase;
      letter-spacing:.4px;
      border-bottom:1px solid var(--gold-light);
      padding-bottom:6px;
    }
    .mmReportText{
      margin:0;
      white-space:pre-wrap;
      font-size:12px;
      line-height:1.4;
      color:var(--ink);
    }
    .mmReportSection{
      margin-top:8px;
    }
    .mmReportSection:first-child{
      margin-top:0;
    }
    .mmReportSubtitle{
      margin:0 0 5px;
      font-size:13px;
      font-weight:800;
      letter-spacing:.3px;
      color:var(--brand);
      text-transform:uppercase;
      border-left:3px solid var(--gold);
      padding-left:8px;
    }
    .mmReportStack{
      display:grid;
      gap:5px;
      margin-left:10px;
    }
    .mmReportInlineFlow{
      display:flex;
      flex-wrap:wrap;
      gap:6px 14px;
      margin-left:10px;
      align-items:baseline;
    }
    .mmReportInlinePair{
      display:inline-flex;
      align-items:baseline;
      gap:3px;
      white-space:nowrap;
    }
    .mmReportInlineLabel{
      font-size:12px;
      line-height:1.4;
      font-weight:800;
      letter-spacing:.15px;
      text-transform:uppercase;
      color:var(--brand);
      white-space:nowrap;
    }
    .mmReportMiniValue{
      font-size:12px;
      line-height:1.4;
      color:#0f172a;
      white-space:nowrap;
    }
    @media print {
      .mmReportGrid{
        grid-template-columns: repeat(2, minmax(260px, 1fr));
      }
    }
    .mmReportSectionLine{
      margin:0 0 6px 12px;
      font-size:12px;
      line-height:1.4;
      color:#0f172a;
    }
    .mmReportHr{
      margin:8px 0;
      border:none;
      border-top:1px solid var(--gold-light);
    }
    @page { size: auto; margin: 10mm; }
    @media print {
      body{ background:#ffffff; }
      .mmReportWrap{ padding:0; }
      article.mmReportCard{
        box-shadow:none;
        margin:0 0 10mm 0;
        page-break-after:always;
      }
    }
  </style>
</head>
<body>
  <div class="mmReportWrap">
    ${sectionHtml}
  </div>
</body>
</html>`;
}
