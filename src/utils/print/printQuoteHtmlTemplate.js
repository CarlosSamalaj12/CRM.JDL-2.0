import { escapeHtml, formatAdvanceDetail, normalizeDocDate, quoteMoney } from './printHelpers';

export function buildStandardQuoteHtml({ advances, discountDoc, discountLabel, docCurrency, docDate, docPrefix, htmlContent, itemsRowsHtml, mmContentHtml, mmStyles, printNoPricesStyles, printOption, quote, quoteDocLabel, quoteHeaderSrc, saldoAFavorDoc, saldoDoc, sellerSignatureHtml, sellerUser, subtotalDoc, summaryRows, tipDoc, tipLabel, totalAnticiposDoc, totalDoc, totalInWords, user }) {
  return `
      <!doctype html>
      <html lang="es">
        <head>
          <meta charset="utf-8" />
          <base href="${typeof window !== 'undefined' && window.location?.origin ? window.location.origin : ''}/" />
          <title>${docPrefix} ${escapeHtml(quote.code || "")}</title>
          <style>
            :root{
              --paper:#ffffff;
              --surface:#fafbfc;
              --line:#d5dce3;
              --line-light:#e8edf2;
              --zebra:#f8fafc;
              --brand:#118895;
              --brand-deep:#0d6b76;
              --brand-muted:#e6f4f6;
              --title:#0a5a63;
              --accent:#c9a961;
              --success:#10b981;
            }
            *{ box-sizing:border-box; margin:0; padding:0; }
            html,body{ margin:0; padding:0; }
            body{
              font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
              background:#f1f3f6;
              color:#1f3b4d;
              -webkit-print-color-adjust:exact;
              print-color-adjust:exact;
              line-height:1.4;
            }
            .doc{
              width:min(1080px,100%);
              margin:0 auto;
              background:var(--paper);
              box-shadow:0 10px 28px rgba(15,23,42,.12);
            }
            .quoteContractHeader img{
              display:block;
              width:100%;
              height:auto;
              max-height:92px;
              object-fit:contain;
              object-position:center top;
            }
            .head{
              background:linear-gradient(135deg, var(--brand) 0%, var(--brand-deep) 100%);
              color:#fff;
              padding:14px 20px;
              font-weight:800;
              font-size:14px;
              letter-spacing:.5px;
              text-transform:uppercase;
              border-bottom:3px solid var(--accent);
              display:flex;
              align-items:center;
              justify-content:space-between;
            }
            .head::after{
              content:"";
              display:inline-block;
              width:40px;
              height:3px;
              background:var(--accent);
              margin-left:10px;
            }
            .quoteMetaTable{
              width:100%;
              border-collapse:collapse;
              table-layout:fixed;
              margin:0 0 12px;
              border:1px solid var(--line);
              background:var(--surface);
            }
            .quoteMetaTable col.metaLabel{ width:13%; }
            .quoteMetaTable col.metaValue{ width:20.333%; }
            .quoteMetaTable td{
              border-bottom:1px solid var(--line-light);
              border-right:1px solid var(--line-light);
              padding:8px 10px;
              font-size:12.5px;
              color:#274152;
              vertical-align:middle;
              background:var(--surface);
            }
            .quoteMetaTable tr:last-child td{ border-bottom:none; }
            .quoteMetaTable tr td:last-child{ border-right:none; }
            .quoteMetaTable td.metaLabel{ 
              background:var(--brand-muted); 
              color:var(--title); 
              font-weight:700;
              font-size:11.5px;
              text-transform:uppercase;
              letter-spacing:0.3px;
            }
            .quoteMetaTable td.metaValue{ font-weight:600; }
            .quoteMetaTable tr.metaDivider td{ 
              border-top:2px solid var(--brand);
              background:var(--brand-muted);
            }
            .quoteMetaTable tr.metaGap td{ padding:0; height:8px; border:none; background:var(--surface); }
            table{ width:100%; border-collapse:collapse; }
            .quoteItemsTablePrint{ table-layout:fixed; margin-bottom:16px; }
            .quoteItemsTablePrint col.qtyCol{ width:11%; }
            .quoteItemsTablePrint col.descCol{ width:57%; }
            .quoteItemsTablePrint col.priceCol{ width:16%; }
            .quoteItemsTablePrint col.totalCol{ width:16%; }
            thead { display: table-row-group; }
            thead th{
              background:linear-gradient(180deg, var(--brand) 0%, var(--brand-deep) 100%);
              border:1px solid var(--brand-deep);
              padding:10px 12px;
              text-align:center;
              font-size:12px;
              font-weight:800;
              color:#fff;
              text-transform:uppercase;
              letter-spacing:0.5px;
            }
            tbody td{
              border:1px solid var(--line);
              padding:9px 12px;
              font-size:12.5px;
              background:var(--surface);
              color:#1f3b4d;
            }
            .quoteItemsTablePrint tbody td:nth-child(1){ 
              text-align:center; 
              border-right:2px solid var(--line);
              font-weight:700;
            }
            .quoteItemsTablePrint tbody td:nth-child(3),
            .quoteItemsTablePrint tbody td:nth-child(4){ 
              text-align:right; 
              font-variant-numeric:tabular-nums;
              font-weight:600;
            }
            tbody tr:nth-child(even):not(.dayHeaderRow):not(.daySubtotalRow) td{ background:var(--zebra); }
            tbody tr:hover:not(.dayHeaderRow):not(.daySubtotalRow) td{ background:#f0f4f8; }
            .dayHeaderRow td{
              background:linear-gradient(135deg, var(--brand) 0%, var(--brand-deep) 100%);
              color:#fff !important;
              font-weight:800;
              text-transform:uppercase;
              text-align:center;
              padding:8px 12px;
              letter-spacing:0.5px;
            }
            .daySubtotalRow td{
              background:var(--brand-muted) !important;
              color:var(--title);
              font-weight:700;
              border-top:2px solid var(--brand);
            }
            tfoot td{ 
              border:1px solid var(--line); 
              padding:8px 12px; 
              font-size:12px; 
              background:var(--brand-muted); 
              color:var(--title);
              font-weight:600;
            }
            .sumLabel{ text-align:right; font-weight:700; color:var(--title); background:#edf0f4; }
            .sumValue{ text-align:right; font-weight:800; color:var(--title); background:#edf0f4; font-size:13px; }
            .sumTotal .sumLabel,.sumTotal .sumValue{ 
              background:linear-gradient(135deg, var(--brand-deep) 0%, var(--brand) 100%) !important; 
              color:#fff !important; 
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              font-size:13px;
              font-weight:800;
              letter-spacing:0.3px;
            }
            .sumTotalWords td{
              background:var(--accent) !important;
              color:var(--brand-deep) !important;
              font-weight:700;
              font-size:11.5px;
              padding:10px 12px !important;
              border-top:2px solid var(--brand-deep) !important;
            }
            .policyTitle{
              margin-top:12px;
              background:linear-gradient(135deg, var(--brand) 0%, var(--brand-deep) 100%);
              color:#fff;
              font-weight:800;
              text-align:center;
              padding:6px 12px;
              text-transform:uppercase;
              letter-spacing:0.5px;
              font-size:12px;
            }
            .policyBox{
              border:1px solid var(--line);
              border-top:none;
              padding:10px 14px;
              font-size:11px;
              line-height:1.5;
              background:var(--surface);
            }
            .policyBox p{ 
              margin:0 0 8px;
              padding-left:16px;
              position:relative;
            }
            .policyBox p::before{
              content:"•";
              position:absolute;
              left:0;
              color:var(--accent);
              font-weight:bold;
            }
            .policyBox p:last-child{ margin-bottom:0; }
            .cargoSummaryWrap{
              margin:0 0 14px;
              border:1px solid var(--line);
              border-top:none;
              border-radius:0 0 12px 12px;
              overflow:hidden;
              background:var(--surface);
            }
            .cargoTable{ width:100%; border-collapse:collapse; table-layout:fixed; font-size:12.5px; }
            .cargoTable col:first-child{ width:72%; }
            .cargoTable col:last-child{ width:28%; }
            .cargoTable th,.cargoTable td{ padding:10px 14px; border-bottom:1px solid var(--line-light); }
            .cargoTable thead th{ 
              background: var(--brand) !important;
              background:linear-gradient(180deg, var(--brand) 0%, var(--brand-deep) 100%) !important;
              color:#fff;
              font-size:11.5px;
              font-weight:800;
              text-transform:uppercase;
              letter-spacing:0.5px;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .cargoTable thead th:first-child{ text-align:left; border-right:1px solid rgba(255,255,255,0.2); }
            .cargoTable thead th:last-child,.cargoAmount{ text-align:right; }
            .cargoTable tbody td:first-child{ border-right:1px solid var(--line-light); }
            .cargoLabel{ font-weight:700; color:#1f3b4d; }
            .cargoAmount{ white-space:nowrap; font-weight:800; color:var(--title); }
            .cargoEm td{ font-weight:800; background:#edf0f4 !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            .cargoEmFinal td{ 
              background: var(--brand-deep) !important;
              background:linear-gradient(135deg, var(--brand-deep) 0%, var(--brand) 100%) !important;
              color:#fff !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .cargoEmFinal .cargoLabel,.cargoEmFinal .cargoAmount{ color:#fff !important; font-size:13px; }
            .signatureSection{
              margin:14px 16px 0;
              padding:16px 14px 10px;
              border:1px solid var(--line);
              border-radius:12px;
              background:#fff;
              box-shadow:0 2px 8px rgba(0,0,0,0.04);
            }
            .signatureGrid{ display:grid; grid-template-columns:1fr 1fr; gap:28px; }
            .signatureCard{ 
              padding:8px 12px; 
              min-height:130px; 
              display:flex; 
              flex-direction:column; 
              align-items:center; 
              text-align:center;
            }
            .signatureSignArea{
              width:100%;
              min-height:80px;
              display:flex;
              align-items:flex-end;
              justify-content:center;
              margin-bottom:10px;
              background:#fff;
              border:2px dashed var(--line);
              border-radius:8px;
              padding:8px;
            }
            .signatureImage{ max-height:72px; width:auto; max-width:320px; object-fit:contain; display:block; padding:2px 6px; }
            .signatureLine{ width:80%; max-width:320px; border-top:2px solid var(--brand); margin:0 auto; }
            .signatureRole{ 
              font-weight:800; 
              color:var(--brand);
              text-transform:uppercase; 
              font-size:11.5px;
              margin:8px 0 4px;
              letter-spacing:0.5px;
            }
            .signatureData{ 
              margin:2px 0; 
              font-size:11.5px; 
              color:#1f3b4d; 
              line-height:1.4;
              width:100%;
            }
            .templateAttach{ border-top:1px solid var(--line); background:#f5f7fa; padding:14px 14px 0; }
            .templateAttachBody{ background:var(--surface); border:1px solid var(--line); border-radius:12px; overflow:visible; font-size:10.5px; line-height:1.2; }
            .print-toolbar-sticky {
              position: sticky;
              top: 0;
              left: 0;
              right: 0;
              z-index: 99999;
              display: flex;
              align-items: center;
              justify-content: space-between;
              padding: 12px 24px;
              background: #0f172a;
              color: #ffffff;
              box-shadow: 0 4px 14px rgba(15, 23, 42, 0.25);
              box-sizing: border-box;
            }
            .print-toolbar-info {
              display: flex;
              align-items: center;
              gap: 12px;
              font-size: 13.5px;
              font-weight: 700;
              color: #f8fafc;
              letter-spacing: -0.01em;
            }
            .print-toolbar-badge {
              background: rgba(16, 185, 129, 0.2);
              border: 1px solid rgba(16, 185, 129, 0.45);
              color: #34d399;
              padding: 3px 10px;
              border-radius: 999px;
              font-size: 11px;
              font-weight: 800;
              letter-spacing: 0.04em;
              text-transform: uppercase;
            }
            .print-toolbar-actions {
              display: flex;
              align-items: center;
              gap: 10px;
            }
            .print-btn-primary {
              background: linear-gradient(135deg, #059669 0%, #047857 100%);
              border: 1px solid #047857;
              color: #ffffff;
              border-radius: 8px;
              padding: 9px 18px;
              font-weight: 700;
              font-size: 13px;
              cursor: pointer;
              display: inline-flex;
              align-items: center;
              gap: 8px;
              box-shadow: 0 2px 6px rgba(5, 150, 105, 0.35);
              transition: all 0.15s ease;
            }
            .print-btn-primary:hover {
              background: linear-gradient(135deg, #047857 0%, #065f46 100%);
              transform: translateY(-1px);
              box-shadow: 0 4px 10px rgba(5, 150, 105, 0.45);
            }
            .print-btn-close {
              background: #334155;
              border: 1px solid #475569;
              color: #e2e8f0;
              border-radius: 8px;
              padding: 9px 15px;
              font-weight: 600;
              font-size: 13px;
              cursor: pointer;
              display: inline-flex;
              align-items: center;
              gap: 6px;
              transition: all 0.15s ease;
            }
            .print-btn-close:hover {
              background: #475569;
              color: #ffffff;
            }
            .actions{
              padding:14px;
              display:flex;
              justify-content:flex-end;
              gap:10px;
              border-top:1px solid var(--line);
              background:var(--surface);
            }
            .actions button{
              border:1px solid var(--brand);
              background:var(--brand);
              color:#fff;
              border-radius:8px;
              padding:8px 16px;
              font-weight:700;
              cursor:pointer;
              font-size:12px;
              transition:all 0.2s;
            }
            .actions button:hover{
              background:var(--brand-deep);
              transform:translateY(-1px);
              box-shadow:0 4px 8px rgba(30,58,95,0.2);
            }
            @page {
              size: letter;
              margin: 12mm;
            }
            @media print{
              html,body{ -webkit-print-color-adjust:exact; print-color-adjust:exact; background:#fff; margin:0; padding:0; }
              .print-toolbar-sticky, .actions{ display:none !important; }
              .page-break{ break-before:page; page-break-before:always; }
              .doc{ box-shadow:none; margin:0; padding:0; background:transparent; }
              
              /* Salvaguarda de impresión para el Total si el navegador bloquea los gráficos de fondo */
              .sumTotal .sumLabel, .sumTotal .sumValue {
                color: #0f172a !important;
                background: #f1f5f9 !important;
                border-top: 2.5px double #0f172a !important;
                border-bottom: 2.5px double #0f172a !important;
              }
              
              .quoteContractHeader img {
                max-height: 75px !important;
              }
              .head {
                padding: 10px 16px !important;
                font-size: 12.5px !important;
              }
              .quoteMetaTable {
                margin: 0 0 8px !important;
              }
              .quoteMetaTable td {
                padding: 5px 8px !important;
                font-size: 11px !important;
              }
              .quoteMetaTable tr.metaGap td {
                height: 6px !important;
              }
              thead th {
                padding: 6px 10px !important;
                font-size: 11px !important;
              }
              tbody td {
                padding: 6px 10px !important;
                font-size: 11px !important;
              }
              tfoot td {
                padding: 5px 10px !important;
                font-size: 10.5px !important;
              }
              .policyTitle {
                margin-top: 8px !important;
                padding: 5px 10px !important;
                font-size: 11px !important;
              }
              .policyBox {
                padding: 6px 10px !important;
                font-size: 10px !important;
                line-height: 1.35 !important;
              }
              .policyBox p {
                margin: 0 0 4px !important;
              }
              .cargoTable th, .cargoTable td {
                padding: 6px 10px !important;
              }
              .cargoSummaryWrap {
                margin: 0 0 8px !important;
              }
              .signatureSection {
                margin: 8px 0 0 !important;
                padding: 10px 12px 6px !important;
              }
              .signatureCard {
                min-height: 100px !important;
                padding: 4px 8px !important;
              }
              .signatureSignArea {
                min-height: 55px !important;
                margin-bottom: 6px !important;
              }
              .signatureImage {
                max-height: 50px !important;
              }
              
              .policyBox,
              .cargoSummarySection,
              .signatureSection {
                page-break-inside: avoid !important;
                break-inside: avoid !important;
              }
              
              .templateAttachBody{ border:none !important; background:transparent !important; }
              .templateAttach{ border:none !important; background:transparent !important; padding:0 !important; margin:0 !important; }
            }
            ${printNoPricesStyles}
            ${mmStyles}
          </style>
        </head>
        <body>
          <div class="print-toolbar-sticky">
            <div class="print-toolbar-info">
              <span class="print-toolbar-badge">Vista Previa</span>
              <span>Jardines del Lago — Cotización ${escapeHtml(quote.code || "")}</span>
            </div>
            <div class="print-toolbar-actions">
              <button type="button" id="btnPrintTop" class="print-btn-primary" onclick="window.print()">
                🖨️ Imprimir / Guardar como PDF
              </button>
              <button type="button" id="btnCloseTop" class="print-btn-close" onclick="window.close()">
                ✕ Cerrar
              </button>
            </div>
          </div>
          <div class="doc">
            <div class="quoteContractHeader">
              <img src="${escapeHtml(quoteHeaderSrc)}" alt="Encabezado cotización" />
            </div>
            <div class="head">${escapeHtml(quoteDocLabel)}</div>

            <table class="quoteMetaTable">
              <colgroup>
                <col class="metaLabel" />
                <col class="metaValue" />
                <col class="metaValue" />
                <col class="metaLabel" />
                <col class="metaValue" />
                <col class="metaValue" />
              </colgroup>
              <tbody>
                <tr>
                  <td class="metaLabel">Codigo</td>
                  <td class="metaValue" colspan="2">${escapeHtml(quote.code || "")}</td>
                  <td class="metaLabel">Fecha Doc</td>
                  <td class="metaValue" colspan="2">${escapeHtml(docDate)}</td>
                </tr>
                <tr>
                  <td class="metaLabel">Encargado</td>
                  <td class="metaValue" colspan="2">${escapeHtml(quote.contact || "")}</td>
                  <td class="metaLabel">Contacto</td>
                  <td class="metaValue" colspan="2">${escapeHtml(quote.contact || "")}</td>
                </tr>
                <tr>
                  <td class="metaLabel">Email</td>
                  <td class="metaValue" colspan="2">${escapeHtml(quote.email || "")}</td>
                  <td class="metaLabel">Telefono</td>
                  <td class="metaValue" colspan="2">${escapeHtml(quote.phone || "")}</td>
                </tr>
                <tr>
                  <td class="metaLabel">Institucion</td>
                  <td class="metaValue" colspan="2">${escapeHtml(quote.companyName || "")}</td>
                  <td class="metaLabel">Facturar A</td>
                  <td class="metaValue" colspan="2">${escapeHtml(quote.billTo || quote.companyName || "")}</td>
                </tr>
                <tr>
                  <td class="metaLabel">Nit</td>
                  <td class="metaValue" colspan="2">${escapeHtml(quote.nit || "")}</td>
                  <td class="metaLabel">Direccion</td>
                  <td class="metaValue" colspan="2">${escapeHtml(quote.address || "")}</td>
                </tr>
                <tr class="metaDivider">
                  <td class="metaLabel">Forma de Pago</td>
                  <td class="metaValue" colspan="2">${escapeHtml(quote.paymentType || "")}</td>
                  <td class="metaLabel">Fecha maximo Pago</td>
                  <td class="metaValue" colspan="2">${escapeHtml(normalizeDocDate(quote.dueDate || ""))}</td>
                </tr>
                <tr class="metaGap"><td colspan="6"></td></tr>
                <tr>
                  <td class="metaLabel">Salon</td>
                  <td class="metaValue">${escapeHtml(quote.venue || "")}</td>
                  <td class="metaLabel">Horario</td>
                  <td class="metaValue">${escapeHtml(quote.schedule || "")}</td>
                  <td class="metaLabel">No Personas</td>
                  <td class="metaValue">${escapeHtml(String(quote.people || ""))}</td>
                </tr>
                <tr>
                  <td class="metaLabel">Tipo de Evento</td>
                  <td class="metaValue" colspan="2">${escapeHtml(quote.eventType || "")}</td>
                  <td class="metaLabel">Folio No</td>
                  <td class="metaValue" colspan="2">${escapeHtml(quote.folio || "")}</td>
                </tr>
                <tr>
                  <td class="metaLabel">Fecha Inicio</td>
                  <td class="metaValue" colspan="2">${escapeHtml(normalizeDocDate(quote.eventDate || ""))}</td>
                  <td class="metaLabel">Fecha Fin</td>
                  <td class="metaValue" colspan="2">${escapeHtml(normalizeDocDate(quote.endDate || quote.eventDate || ""))}</td>
                </tr>
              </tbody>
            </table>

            <table class="quoteItemsTablePrint">
              <colgroup>
                <col class="qtyCol" />
                <col class="descCol" />
                <col class="priceCol" />
                <col class="totalCol" />
              </colgroup>
              <thead>
                <tr>
                  <th>Cantidad</th>
                  <th>Descripcion</th>
                  <th>Precio</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                ${itemsRowsHtml}
                ${(discountDoc > 0 || tipDoc > 0) ? `
                <tr>
                  <td colspan="2"></td>
                  <td class="sumLabel">SUBTOTAL EVENTO</td>
                  <td class="sumValue">${quoteMoney(subtotalDoc, docCurrency)}</td>
                </tr>` : ''}
                ${discountDoc > 0 ? `
                <tr>
                  <td colspan="2"></td>
                  <td class="sumLabel">${escapeHtml(discountLabel)}</td>
                  <td class="sumValue">- ${quoteMoney(discountDoc, docCurrency)}</td>
                </tr>` : ''}
                ${tipDoc > 0 ? `
                <tr>
                  <td colspan="2"></td>
                  <td class="sumLabel">${escapeHtml(tipLabel)}</td>
                  <td class="sumValue">+ ${quoteMoney(tipDoc, docCurrency)}</td>
                </tr>` : ''}
                <tr class="sumTotal">
                  <td colspan="2"></td>
                  <td class="sumLabel">${printOption === "completa" ? "TOTAL A PAGAR" : "TOTAL EVENTO"}</td>
                  <td class="sumValue">${quoteMoney(totalDoc, docCurrency)}</td>
                </tr>
                <tr class="sumTotalWords">
                  <td colspan="4" style="text-align: left;">
                    CANTIDAD EN LETRAS: ${totalInWords}
                  </td>
                </tr>
              </tbody>
            </table>

            ${quote.discountPendingNotice ? `
            <div style="margin: 12px 0 8px; padding: 8px 12px; background: #fffbeb; border: 1px solid #fde68a; border-left: 4px solid #f59e0b; border-radius: 4px; font-size: 11px; color: #92400e; line-height: 1.4;">
              <strong>NOTA ADMINISTRATIVA DE DESCUENTO:</strong> ${escapeHtml(quote.discountPendingNotice)}
            </div>
            ` : ''}

            <div class="policyTitle">NOTAS</div>
            <div class="policyBox">
              <p>Incrementos en menos de 24 horas de servicios y/o productos tendran cargo adicional del 10% en relacion con el excedente.</p>
              <p>El monto de anticipo para asegurar el evento depende de las clausulas de formalizacion.</p>
              <p>Estamos sujetos a pagos trimestrales. Aplicamos Clausula de No Show.</p>
              <p>Esta propuesta se formaliza al tener la firma del asesor de ventas y del cliente, junto a comprobante de anticipo y/o orden de compra.</p>
              <p>No se reembolsa el anticipo si no realiza su evento por cualquier causa.</p>
              <p>Cotización valida por 15 dias a partir de la fecha de emision. Precios sujetos a cambios sin previo aviso.</p>
            </div>

            <div class="cargoSummarySection">
              <div class="policyTitle">RESUMEN DE CARGOS</div>
              <div class="cargoSummaryWrap">
                <table class="cargoTable">
                  <colgroup><col /><col /></colgroup>
                  <thead>
                    <tr>
                      <th>Descripcion</th>
                      <th>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${summaryRows.map((row) => `
                      <tr>
                        <td class="cargoLabel">${escapeHtml(row.label)}</td>
                        <td class="cargoAmount">${row.amount > 0 ? escapeHtml(quoteMoney(row.amount, docCurrency)) : "-"}</td>
                      </tr>
                    `).join("")}
                    <tr class="cargoEm">
                      <td class="cargoLabel">Total contratado</td>
                      <td class="cargoAmount">${totalDoc > 0 ? escapeHtml(quoteMoney(totalDoc, docCurrency)) : "-"}</td>
                    </tr>
                    ${advances.length ? advances.map((advance) => `
                      <tr>
                        <td class="cargoLabel">${escapeHtml(`${normalizeDocDate(advance?.date || "")} - ${formatAdvanceDetail(advance)}`)}</td>
                        <td class="cargoAmount">${Number(advance?.amount || 0) > 0 ? escapeHtml(quoteMoney(advance.amount, docCurrency)) : "-"}</td>
                      </tr>
                    `).join("") : `
                      <tr>
                        <td class="cargoLabel">Anticipos: sin registros</td>
                        <td class="cargoAmount">-</td>
                      </tr>
                    `}
                    <tr class="cargoEm">
                      <td class="cargoLabel">Total anticipos</td>
                      <td class="cargoAmount">${totalAnticiposDoc > 0 ? escapeHtml(quoteMoney(totalAnticiposDoc, docCurrency)) : quoteMoney(0, docCurrency)}</td>
                    </tr>
                    <tr class="cargoEm ${saldoAFavorDoc <= 0 ? 'cargoEmFinal' : ''}">
                      <td class="cargoLabel">Saldo pendiente</td>
                      <td class="cargoAmount">${escapeHtml(quoteMoney(saldoDoc, docCurrency))}</td>
                    </tr>
                    ${saldoAFavorDoc > 0 ? `
                    <tr class="cargoEm cargoEmFinal" style="color:#15803d;background:#f0fdf4;">
                      <td class="cargoLabel" style="color:#15803d;font-weight:bold;">Saldo a favor</td>
                      <td class="cargoAmount" style="color:#15803d;font-weight:bold;">${escapeHtml(quoteMoney(saldoAFavorDoc, docCurrency))}</td>
                    </tr>
                    ` : ""}
                  </tbody>
                </table>
              </div>
            </div>

            <section class="signatureSection">
              <div class="signatureGrid">
                <div class="signatureCard">
                  <div class="signatureSignArea">${sellerSignatureHtml}</div>
                  <div class="signatureLine"></div>
                  <div class="signatureRole">Firma Vendedor</div>
                  <div class="signatureData">${escapeHtml(sellerUser?.name || sellerUser?.nombre_completo || sellerUser?.nombre || user?.name || "Vendedor")}</div>
                  <div class="signatureData">${escapeHtml(sellerUser?.email || sellerUser?.correo || user?.email || "")}</div>
                  <div class="signatureData">${escapeHtml(sellerUser?.phone || sellerUser?.telefono || user?.phone || "")}</div>
                </div>
                <div class="signatureCard">
                  <div class="signatureSignArea"></div>
                  <div class="signatureLine"></div>
                  <div class="signatureRole">Firma Encargado Evento</div>
                  <div class="signatureData">${escapeHtml(quote.contact || "")}</div>
                  <div class="signatureData">${escapeHtml(quote.email || "")}</div>
                  <div class="signatureData">${escapeHtml(quote.phone || "")}</div>
                </div>
              </div>
            </section>

            ${mmContentHtml ? `<div class="page-break mmReportWrap">${mmContentHtml}</div>` : ""}

            ${htmlContent ? `<div class="page-break templateAttachWrap">${htmlContent}</div>` : ""}

            ${(mmContentHtml || htmlContent) ? `
            <section class="signatureSection">
              <div class="signatureGrid">
                <div class="signatureCard">
                  <div class="signatureSignArea">${sellerSignatureHtml}</div>
                  <div class="signatureLine"></div>
                  <div class="signatureRole">Firma Vendedor</div>
                  <div class="signatureData">${escapeHtml(sellerUser?.name || sellerUser?.nombre_completo || sellerUser?.nombre || user?.name || "Vendedor")}</div>
                  <div class="signatureData">${escapeHtml(sellerUser?.email || sellerUser?.correo || user?.email || "")}</div>
                  <div class="signatureData">${escapeHtml(sellerUser?.phone || sellerUser?.telefono || user?.phone || "")}</div>
                </div>
                <div class="signatureCard">
                  <div class="signatureSignArea"></div>
                  <div class="signatureLine"></div>
                  <div class="signatureRole">Firma Encargado Evento</div>
                  <div class="signatureData">${escapeHtml(quote.contact || "")}</div>
                  <div class="signatureData">${escapeHtml(quote.email || "")}</div>
                  <div class="signatureData">${escapeHtml(quote.phone || "")}</div>
                </div>
              </div>
            </section>
            ` : ""}

            <div class="actions">
              <button type="button" id="btnPrintBottom" class="print-btn-primary" onclick="window.print()">
                🖨️ Imprimir / Guardar como PDF
              </button>
            </div>
          </div>

          <script>
            (function() {
              function doPrint() {
                try {
                  window.print();
                } catch (e) {
                  console.error('Error al invocar window.print():', e);
                }
              }
              function doClose() {
                try {
                  window.close();
                } catch (e) {
                  console.error('Error al cerrar ventana:', e);
                }
              }

              if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', initEvents);
              } else {
                initEvents();
              }

              function initEvents() {
                var btnTop = document.getElementById('btnPrintTop');
                if (btnTop) btnTop.addEventListener('click', doPrint);

                var btnClose = document.getElementById('btnCloseTop');
                if (btnClose) btnClose.addEventListener('click', doClose);

                var btnBottom = document.getElementById('btnPrintBottom');
                if (btnBottom) btnBottom.addEventListener('click', doPrint);
              }

              // Auto-apertura asistida tras carga completa de recursos y estilos
              window.addEventListener('load', function() {
                setTimeout(function() {
                  doPrint();
                }, 500);
              });
            })();
          </script>
        </body>
      </html>
    `;
}
