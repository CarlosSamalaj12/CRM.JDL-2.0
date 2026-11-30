import { getQuoteFinancialAmounts } from '../components/eventSeriesUtils';
import toast from 'react-hot-toast';
import { exportSheetsToExcel } from '../../../utils/excelUtils';
import { categorizeQuoteItems } from './contabilidadUtils';

export async function exportContabilidadExcel({ accounts }) {
    try {
      // Hoja 1: Resumen por Empresa
      const companyData = accounts.map((a, i) => ({
        '#': i + 1,
        'Estado Cartera': a.collectionBadgeText,
        'Institución / Empresa': a.companyName,
        'Ejecutivo Asignado': a.primarySeller,
        'Teléfono': a.contactPhone || 'S/N',
        'No. Eventos': a.eventsCount,
        'Venta Neta (GTQ)': a.netAmount,
        'Cobrado (GTQ)': a.collectedAmount,
        'Saldo Pendiente (GTQ)': a.pendingAmount,
        'Saldo a Favor (GTQ)': a.creditAmount,
        'Propuesta de Cobro': a.collectionDueLabel,
        'Acción Recomendada': a.collectionEta,
      }));

      // Hoja 2: Detalle de Eventos
      const eventsData = [];
      accounts.forEach(a => {
        a.rows.forEach(r => {
          eventsData.push({
            'Empresa': a.companyName,
            'Cotización / Folio': r.folio || r.refId,
            'Nombre del Evento': r.name,
            'Fecha Evento': r.eventDate,
            'Salón': r.salon,
            'Vendedor': r.userName,
            'PAX': r.pax,
            'Total Contratado (GTQ)': r.total,
            'Total Cobrado (GTQ)': r.advancesTotal,
            'Saldo Pendiente (GTQ)': r.balancePending,
            'Moneda Original': r.isUsd ? 'USD' : 'GTQ',
            'Tasa de Cambio': r.isUsd ? r.exchangeRate : 1,
          });
        });
      });

      await exportSheetsToExcel(
        [
          {
            name: 'Cartera por Empresa',
            rows: companyData,
            colWidths: [5, 18, 36, 24, 14, 12, 18, 18, 18, 18, 18, 28],
          },
          {
            name: 'Detalle de Eventos',
            rows: eventsData,
            colWidths: [30, 16, 30, 14, 18, 22, 8, 18, 18, 18, 14, 12],
          },
        ],
        `Estado_de_Cuenta_Contable_${new Date().toISOString().slice(0, 10)}.xlsx`
      );
      toast.success('Reporte Excel generado exitosamente ✓');
    } catch (err) {
      console.error('Error al exportar Excel:', err);
      toast.error('Error al generar el archivo Excel.');
    }
  }

export function printEventStatementDoc(row) {
    if (!row) return;
    const w = window.open('', '_blank', 'width=950,height=800');
    if (!w) return;
    const baseUrl = window.location.origin;
    const now = new Date().toLocaleDateString('es-GT', { year: 'numeric', month: 'long', day: 'numeric' });
    const quote = row.quote || {};
    const items = quote.items || [];
    const categorized = categorizeQuoteItems(items);
    const advances = row.advances || [];

    const finAmounts = getQuoteFinancialAmounts(quote, row.exchangeRate);
    const effectiveTotal = Number(row.total) > 0 ? Number(row.total) : finAmounts.totalGtq;
    const effectiveAdvTotal = Number(row.advancesTotal) || 0;
    const effectiveDelta = effectiveTotal - effectiveAdvTotal;
    const effectivePending = Math.max(0, effectiveDelta);
    const effectiveCredit = Math.max(0, -effectiveDelta);
    const effectivePaidPct = effectiveTotal > 0 ? ((effectiveAdvTotal / effectiveTotal) * 100).toFixed(1) : (effectiveAdvTotal > 0 ? '100.0' : '0.0');
    const effectiveRawUsd = Number(row.rawTotal || finAmounts.rawTotal || 0);

    const currencySymbol = row.isUsd ? '$' : 'Q';

    w.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Estado de Cuenta - ${row.folio || row.name || 'Evento'}</title>
<style>
  @page { margin: 15mm 12mm; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Segoe UI', -apple-system, Arial, sans-serif; color: #0f172a; padding: 24px; font-size: 11.5px; line-height: 1.45; background: #fff; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; padding-bottom: 16px; border-bottom: 2px solid #0f172a; margin-bottom: 18px; }
  .header .logo { height: 60px; }
  .header h1 { font-size: 18px; color: #0f172a; letter-spacing: 0.5px; margin-bottom: 2px; }
  .header .sub { font-size: 10px; color: #64748b; }
  .meta-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; margin-bottom: 18px; }
  .meta-col { display: flex; flex-direction: column; gap: 4px; }
  .meta-item { display: flex; justify-content: space-between; font-size: 11px; }
  .meta-label { color: #64748b; font-weight: 600; }
  .meta-value { font-weight: 700; color: #0f172a; text-align: right; }
  .section-title { font-size: 12px; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: 0.05em; margin: 16px 0 8px; border-bottom: 1.5px solid #cbd5e1; padding-bottom: 4px; display: flex; justify-content: space-between; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
  th { background: #f1f5f9; padding: 7px 10px; font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.5px; color: #475569; text-align: left; border-bottom: 1px solid #cbd5e1; }
  th.right { text-align: right; }
  th.center { text-align: center; }
  td { padding: 6px 10px; border-bottom: 1px solid #f1f5f9; font-size: 11px; }
  td.right { text-align: right; }
  td.center { text-align: center; }
  .kpi-summary-box { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 18px 0; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; }
  .kpi-box { text-align: center; }
  .kpi-label { font-size: 9px; text-transform: uppercase; color: #64748b; font-weight: 700; letter-spacing: 0.05em; }
  .kpi-val { font-size: 14px; font-weight: 800; margin-top: 2px; }
  .bank-box { background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 8px; padding: 10px 14px; margin-top: 18px; font-size: 10.5px; color: #0369a1; }
  .signatures { display: grid; grid-template-columns: repeat(2, 1fr); gap: 60px; margin-top: 40px; padding-top: 10px; }
  .sig-col { text-align: center; border-top: 1px solid #0f172a; padding-top: 6px; font-size: 10.5px; font-weight: 700; }
  .footer { text-align: center; margin-top: 24px; font-size: 9px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 10px; }
  @media print { body { padding: 0; } }
</style></head><body>
  <div class="header">
    <div style="display:flex;align-items:center;gap:12px;">
      <img class="logo" src="${baseUrl}/Oficial_JDL_acua.png" alt="JDL" onerror="this.style.display='none'">
      <div>
        <h1>JARDINES DEL LAGO</h1>
        <div class="sub">Departamento de Contabilidad y Control de Cobranza</div>
        <div class="sub" style="font-weight:700;color:#0f172a;margin-top:2px;">ESTADO DE CUENTA DE EVENTO</div>
      </div>
    </div>
    <div style="text-align:right;">
      <div style="font-weight:800;font-size:14px;color:#0284c7;">FOLIO: ${row.folio || row.refId || '-'}</div>
      <div style="font-size:10px;color:#64748b;">Emisión: ${now}</div>
    </div>
  </div>

  <div class="meta-grid">
    <div class="meta-col">
      <div class="meta-item"><span class="meta-label">Institución / Cliente:</span><span class="meta-value">${row.companyName || row.clientName || 'Cliente Particular'}</span></div>
      <div class="meta-item"><span class="meta-label">Nombre del Evento:</span><span class="meta-value">${row.name || 'Sin título'}</span></div>
      <div class="meta-item"><span class="meta-label">Salón Asignado:</span><span class="meta-value">${row.salonesLabel || row.salon || 'Salón Principal'}</span></div>
      <div class="meta-item"><span class="meta-label">Asistentes (PAX):</span><span class="meta-value">${row.pax || 0} personas</span></div>
    </div>
    <div class="meta-col">
      <div class="meta-item"><span class="meta-label">Fecha del Evento:</span><span class="meta-value">${row.eventDate || '-'}</span></div>
      <div class="meta-item"><span class="meta-label">Horario Programado:</span><span class="meta-value">${row.startTime || '-'} a ${row.endTime || '-'}</span></div>
      <div class="meta-item"><span class="meta-label">Ejecutivo Asignado:</span><span class="meta-value">${row.userName || 'Sin asignar'}</span></div>
      <div class="meta-item"><span class="meta-label">Teléfono / Contacto:</span><span class="meta-value">${row.managerPhone || '-'}</span></div>
    </div>
  </div>

  <!-- Desglose por Categorías -->
  ${Object.entries(categorized).map(([key, sec]) => {
    if (!sec.items.length) return '';
    return `
      <div class="section-title">
        <span>${sec.title}</span>
        <span>Subtotal: Q ${Number(sec.subtotal).toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
      </div>
      <table>
        <thead><tr><th>Descripción del Servicio</th><th class="center" style="width:70px;">Cant.</th><th class="right" style="width:110px;">Precio Unit.</th><th class="right" style="width:120px;">Subtotal</th></tr></thead>
        <tbody>
          ${sec.items.map(it => `
            <tr>
              <td><strong>${it.name || it.description || 'Servicio'}</strong>${it.notes ? `<br><small style="color:#64748b;">${it.notes}</small>` : ''}</td>
              <td class="center">${it.qty}</td>
              <td class="right">${currencySymbol} ${Number(it.price || 0).toLocaleString('es-GT', { minimumFractionDigits: 2 })}</td>
              <td class="right" style="font-weight:700;">${currencySymbol} ${Number(it.total || (it.qty * it.price)).toLocaleString('es-GT', { minimumFractionDigits: 2 })}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }).join('')}

  <!-- Resumen Financiero -->
  <div class="kpi-summary-box">
    <div class="kpi-box">
      <div class="kpi-label">Total Contratado</div>
      <div class="kpi-val" style="color:#0f172a;">Q ${effectiveTotal.toLocaleString('es-GT', { minimumFractionDigits: 2 })}</div>
      ${row.isUsd ? `<small style="font-size:9px;color:#64748b;">$${effectiveRawUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD (TC Q${Number(row.exchangeRate || 7.75).toFixed(2)})</small>` : ''}
    </div>
    <div class="kpi-box">
      <div class="kpi-label">Total Abonado</div>
      <div class="kpi-val" style="color:#16a34a;">Q ${effectiveAdvTotal.toLocaleString('es-GT', { minimumFractionDigits: 2 })}</div>
      <small style="font-size:9px;color:#16a34a;">${effectivePaidPct}% pagado</small>
    </div>
    <div class="kpi-box">
      <div class="kpi-label">Saldo Pendiente</div>
      <div class="kpi-val" style="color:${effectivePending > 0 ? '#dc2626' : '#16a34a'};">Q ${effectivePending.toLocaleString('es-GT', { minimumFractionDigits: 2 })}</div>
      <small style="font-size:9px;color:${effectivePending > 0 ? '#dc2626' : '#16a34a'};">${effectivePending > 0 ? 'Por cancelar' : 'Al día'}</small>
    </div>
    <div class="kpi-box">
      <div class="kpi-label">Saldo a Favor</div>
      <div class="kpi-val" style="color:#7c3aed;">Q ${effectiveCredit.toLocaleString('es-GT', { minimumFractionDigits: 2 })}</div>
      <small style="font-size:9px;color:#7c3aed;">Disponible</small>
    </div>
  </div>

  <!-- Detalle de Abonos y Boletas -->
  <div class="section-title">
    <span>Historial Cronológico de Abonos / Anticipos</span>
    <span>${advances.length} abono(s) registrado(s)</span>
  </div>
  <table>
    <thead><tr><th style="width:30px;">#</th><th style="width:85px;">Fecha</th><th style="width:110px;">Forma Pago</th><th style="width:120px;">No. Boleta / Ref</th><th>Concepto</th><th style="width:130px;">Aplicado Por</th><th class="right" style="width:110px;">Monto Abonado</th></tr></thead>
    <tbody>
      ${advances.length === 0 ? `<tr><td colspan="7" style="text-align:center;color:#94a3b8;padding:12px;">No se han registrado anticipos para este evento.</td></tr>` : advances.map((a, i) => `
        <tr>
          <td>${i + 1}</td>
          <td>${a.date || '-'}</td>
          <td><span style="font-weight:600;">${a.paymentType || '-'}</span></td>
          <td><strong style="color:#0369a1;">${a.voucherNumber || 'S/N'}</strong></td>
          <td>${a.description || '-'}</td>
          <td><span style="font-weight:600;color:#334155;">${a.createdByName || a.userName || row.userName || 'Sistema'}</span></td>
          <td class="right" style="font-weight:800;color:#16a34a;">Q ${Number(a.amount || 0).toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
        </tr>
      `).join('')}
    </tbody>
  </table>

  <!-- Cuentas Bancarias -->
  <div class="bank-box">
    <strong>📌 Cuentas Bancarias Autorizadas para Pagos (Jardines del Lago):</strong><br>
    • <strong>Banco Industrial:</strong> Monetaria No. <strong>027-005432-1</strong> a nombre de Jardines del Lago, S.A.<br>
    • <strong>Banrural:</strong> Monetaria No. <strong>342-019876-5</strong> a nombre de Jardines del Lago, S.A.<br>
    • <strong>G&T Continental:</strong> Monetaria No. <strong>018-002345-9</strong> a nombre de Jardines del Lago, S.A.
  </div>

  <div class="signatures">
    <div class="sig-col">
      Administración y Cobros<br>
      <strong>Jardines del Lago</strong>
    </div>
    <div class="sig-col">
      Aceptación y Conformidad<br>
      <strong>${row.companyName || row.clientName || 'Cliente / Empresa'}</strong>
    </div>
  </div>

  <div class="footer">
    Documento generado el ${now} por Sistema · EMS Reservas Jardines del Lago
  </div>

  <script>window.onload = function() { window.print(); window.close(); };<\/script>
</body></html>`);
    w.document.close();
  }

export function printCompanyStatementDoc(account, { companies }) {
    if (!account) return;
    const companyData = companies.find(c => String(c.id) === String(account.companyId));
    const advancesList = account.rows.reduce((acc, row) => {
      const eventAdvances = Array.isArray(row?.advances) ? row.advances.map(a => ({ ...a, eventId: row.id, refId: row.refId, eventDate: row.eventDate })) : [];
      return acc.concat(eventAdvances);
    }, []).sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));

    const w = window.open('', '_blank', 'width=950,height=750');
    if (!w) return;
    const baseUrl = window.location.origin;
    const now = new Date().toLocaleDateString('es-GT', { year: 'numeric', month: 'long', day: 'numeric' });

    w.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Estado de Cuenta - ${account.companyName}</title>
<style>
  @page { margin: 15mm; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; padding: 20px; font-size: 12px; }
  .header { display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px; }
  .logo { height: 55px; }
  table { width: 100%; border-collapse: collapse; margin: 14px 0; }
  th { background: #f1f5f9; padding: 8px 10px; text-align: left; font-size: 10px; text-transform: uppercase; border-bottom: 1px solid #cbd5e1; }
  td { padding: 7px 10px; border-bottom: 1px solid #f1f5f9; font-size: 11px; }
  .right { text-align: right; }
  .summary { display: flex; justify-content: flex-end; gap: 20px; margin-top: 16px; border-top: 2px solid #0f172a; padding-top: 12px; }
  .sum-box { text-align: right; }
</style></head><body>
  <div class="header">
    <div>
      <img class="logo" src="${baseUrl}/Oficial_JDL_acua.png" alt="JDL" onerror="this.style.display='none'">
      <h2 style="font-size:16px;margin-top:4px;">JARDINES DEL LAGO</h2>
      <div style="font-size:11px;color:#64748b;">ESTADO DE CUENTA CORPORATIVO</div>
    </div>
    <div style="text-align:right;">
      <h3 style="font-size:14px;color:#0f172a;">${account.companyName}</h3>
      <div style="font-size:10px;color:#64748b;">${companyData?.nit ? `NIT: ${companyData.nit}` : ''}</div>
      <div style="font-size:10px;color:#64748b;">Emisión: ${now}</div>
    </div>
  </div>
  <table>
    <thead><tr><th>Fecha</th><th>Ref / Folio</th><th>Nombre Evento</th><th>Salón</th><th>Vendedor</th><th class="right">Total</th><th class="right">Cobrado</th><th class="right">Saldo</th></tr></thead>
    <tbody>
      ${account.rows.map(r => `
        <tr>
          <td>${r.eventDate}</td>
          <td><strong>${r.folio || r.refId}</strong></td>
          <td>${r.name}</td>
          <td>${r.salon}</td>
          <td>${r.userName}</td>
          <td class="right">Q ${Number(r.total).toLocaleString('es-GT', {minimumFractionDigits:2})}</td>
          <td class="right" style="color:#16a34a">Q ${Number(r.advancesTotal).toLocaleString('es-GT', {minimumFractionDigits:2})}</td>
          <td class="right" style="font-weight:800;color:${r.balancePending > 0 ? '#dc2626' : '#16a34a'}">Q ${Number(r.balancePending).toLocaleString('es-GT', {minimumFractionDigits:2})}</td>
        </tr>
      `).join('')}
    </tbody>
  </table>
  <div class="summary">
    <div class="sum-box"><div style="font-size:10px;color:#64748b;">TOTAL CONTRATADO</div><div style="font-size:14px;font-weight:800;">Q ${Number(account.netAmount).toLocaleString('es-GT', {minimumFractionDigits:2})}</div></div>
    <div class="sum-box"><div style="font-size:10px;color:#16a34a;">TOTAL COBRADO</div><div style="font-size:14px;font-weight:800;color:#16a34a;">Q ${Number(account.collectedAmount).toLocaleString('es-GT', {minimumFractionDigits:2})}</div></div>
    <div class="sum-box"><div style="font-size:10px;color:#dc2626;">SALDO PENDIENTE</div><div style="font-size:14px;font-weight:800;color:#dc2626;">Q ${Number(account.pendingAmount).toLocaleString('es-GT', {minimumFractionDigits:2})}</div></div>
  </div>
  <script>window.onload = function(){ window.print(); window.close(); };<\/script>
</body></html>`);
    w.document.close();
  }
