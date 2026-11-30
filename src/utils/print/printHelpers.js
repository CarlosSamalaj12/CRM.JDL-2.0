export function escapeHtml(unsafe) {
  return String(unsafe || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function buildTemplatePrintContextFromQuoteData(quote, user) {
  const rawDate = quote.date || quote.docDate || quote.eventDate;
  let d = new Date();
  if (rawDate) {
    let dateStr = String(rawDate);
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      dateStr = `${dateStr}T00:00:00`;
    }
    const parsed = new Date(dateStr);
    if (!isNaN(parsed.getTime())) {
      d = parsed;
    }
  }

  let monthName = "";
  try {
    monthName = d.toLocaleDateString("es-GT", { month: "long" });
  } catch {
    monthName = "";
  }

  let formattedDate = "";
  try {
    formattedDate = d.toLocaleDateString("es-GT");
  } catch {
    formattedDate = "";
  }

  const docCurrency = quote?.currency || 'GTQ';
  const totalDoc = Number(quote?.total || 0);
  const advances = Array.isArray(quote?.advances) ? quote.advances : [];
  const totalAnticipos = advances.reduce((sum, a) => sum + Number(a?.amount || 0), 0);
  const rawSaldo = totalDoc - totalAnticipos;
  const saldoPendiente = Math.max(0, rawSaldo);
  const saldoAFavor = Math.max(0, totalAnticipos - totalDoc);

  return {
    VENDEDOR_NOMBRE: user?.name || "Vendedor",
    CLIENTE_NOMBRE: quote?.contact || "",
    CLIENTE_EMPRESA: quote?.companyName || "",
    VENDEDOR_FIRMA_URL: user?.signatureDataUrl || "",
    NO_DOC: quote?.code || "",
    LUGAR: quote?.venue || "Panajachel, Sololá",
    FECHA: formattedDate,
    DIA: String(d.getDate() || ""),
    MES: monthName,
    ANIO: String(d.getFullYear() || ""),

    // Tokens de anticipos y saldos para contratos
    TOTAL_ANTICIPOS: quoteMoney(totalAnticipos, docCurrency),
    MONTO_ANTICIPADO: quoteMoney(totalAnticipos, docCurrency),
    SALDO_PENDIENTE: quoteMoney(saldoPendiente, docCurrency),
    MONTO_PENDIENTE: quoteMoney(saldoPendiente, docCurrency),
    SALDO_A_FAVOR: quoteMoney(saldoAFavor, docCurrency),
    MONTO_A_FAVOR: quoteMoney(saldoAFavor, docCurrency),
    TOTAL_COTIZACION: quoteMoney(totalDoc, docCurrency),
    VALOR_TOTAL: quoteMoney(totalDoc, docCurrency),
    PROPINA: quoteMoney(Number(quote?.tipAmount || 0), docCurrency),
    MONTO_PROPINA: quoteMoney(Number(quote?.tipAmount || 0), docCurrency),
    SALDO_ESTADO: saldoAFavor > 0 ? `SALDO A FAVOR: ${quoteMoney(saldoAFavor, docCurrency)}` : (saldoPendiente > 0 ? `SALDO PENDIENTE: ${quoteMoney(saldoPendiente, docCurrency)}` : `CANCELADO (${quoteMoney(0, docCurrency)})`)
  };
}

export function fillTemplateHtmlTokens(htmlText, contextMap) {
  let out = String(htmlText || "");
  const pairs = Object.entries(contextMap || {});
  for (const [key, rawValue] of pairs) {
    const token = "{{" + String(key) + "}}";
    const textValue = String(rawValue || "");
    const value = /_URL$/i.test(String(key)) ? textValue : escapeHtml(textValue);
    out = out.split(token).join(value);
  }
  return out;
}

export function quoteMoney(value, currency = 'GTQ') {
  const sym = currency === 'USD' ? '$' : 'Q';
  return `${sym} ${Number(value || 0).toFixed(2)}`;
}

export function normalizeDocDate(value) {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return String(value);
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toISOString().slice(0, 10);
}

export function formatAdvanceDetail(advanceLike) {
  const advance = advanceLike || {};
  const parts = [];
  if (advance.paymentType) parts.push(String(advance.paymentType));
  if (advance.voucherNumber) parts.push(`Ref. ${advance.voucherNumber}`);
  if (advance.description) parts.push(String(advance.description));
  return parts.join(" · ") || "Anticipo";
}

export function classifyQuoteItem(item) {
  const haystack = [
    item?.category,
    item?.subcategory,
    item?.name,
    item?.description
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (haystack.includes("hospedaje terceros")) return "Hospedaje terceros";
  if (haystack.includes("hospedaje")) return "Hospedaje jdl";
  if (
    haystack.includes("alimento") ||
    haystack.includes("bebida") ||
    haystack.includes("menu") ||
    haystack.includes("coffee") ||
    haystack.includes("desayuno") ||
    haystack.includes("almuerzo") ||
    haystack.includes("cena")
  ) {
    return "Alimentos y bebidas";
  }
  return "Miscelaneos";
}

export function buildQuoteRowsHtml(items, docCurrency = 'GTQ') {
  const grouped = new Map();
  items.forEach((item) => {
    const dateKey = normalizeDocDate(item?.serviceDate || item?.date || item?.eventDate || "") || "Servicios";
    if (!grouped.has(dateKey)) grouped.set(dateKey, []);
    grouped.get(dateKey).push(item);
  });

  return Array.from(grouped.keys())
    .sort((a, b) => String(a).localeCompare(String(b)))
    .map((dateKey, index, keys) => {
      const dayItems = grouped.get(dateKey) || [];
      const showDayHeader = keys.length > 1 || dateKey !== "Servicios";
      const rows = [];

      if (showDayHeader) {
        rows.push(`
          <tr class="dayHeaderRow">
            <td colspan="4">${escapeHtml(dateKey)}</td>
          </tr>
        `);
      }

      let daySubtotal = 0;
      dayItems.forEach((item) => {
        const qty = Number(item?.qty ?? item?.quantity ?? 0);
        const price = Number(item?.price || 0);
        const total = Number(item?.total ?? qty * price);
        daySubtotal += total;
        rows.push(`
          <tr>
            <td>${qty.toFixed(0)}</td>
            <td>
              <div style="font-weight:700;">${escapeHtml(item?.name || "")}</div>
              ${item?.description ? `<div style="font-size:10px;color:#577082;margin-top:2px;">${escapeHtml(item.description)}</div>` : ""}
            </td>
            <td>${quoteMoney(price, docCurrency)}</td>
            <td>${quoteMoney(total, docCurrency)}</td>
          </tr>
        `);
      });

      if (showDayHeader && (dayItems.length > 1 || keys.length > 1)) {
        rows.push(`
          <tr class="daySubtotalRow">
            <td colspan="2">Subtotal ${escapeHtml(dateKey)}</td>
            <td colspan="2" style="text-align:right;">${quoteMoney(daySubtotal, docCurrency)}</td>
          </tr>
        `);
      }

      return rows.join("");
    })
    .join("");
}

export function collectCurrentDocumentStyles() {
  try {
    const sheets = Array.from(document.styleSheets || []);
    let cssText = "";
    for (const sheet of sheets) {
      try {
        const rules = Array.from(sheet.cssRules || []);
        cssText += rules.map((r) => r.cssText).join("\n");
      } catch {
        // Ignore stylesheets that are not readable due to browser security rules.
      }
    }
    return cssText.trim();
  } catch {
    return "";
  }
}
