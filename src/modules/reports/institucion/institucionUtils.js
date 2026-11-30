export const normalizeText = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export const money = (value) => `Q ${Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Compara nombres de empresas de manera inteligente.
 * Soporta igualdad exacta y coincidencias de acrónimos o alias (ej. "INCAP - Instituto...", "PDH (Procuraduría...)").
 * Evita falsos positivos con palabras genéricas comunes como "Boda", "Evento", etc.
 */
export function isMatchingCompanyName(nameA, nameB) {
  const a = normalizeText(nameA);
  const b = normalizeText(nameB);
  if (!a || !b) return false;
  if (a === b) return true;

  // Si uno de los dos tiene acrónimo o alias entre paréntesis o guiones
  const partsA = a.split(/[()\-/–]/).map((s) => s.trim()).filter((s) => s.length >= 3);
  const partsB = b.split(/[()\-/–]/).map((s) => s.trim()).filter((s) => s.length >= 3);

  if (partsA.some((p) => p === b) || partsB.some((p) => p === a)) return true;

  return false;
}

/**
 * Resuelve la empresa legítima de una reserva.
 * PREVIENE la contaminación producida por companyId residual/heredado de plantillas duplicadas
 * (ej. eventos sociales o ministerios con companyId: 10 de INCAP).
 */
export function resolveEventCompany(companies, quote, event, primary) {
  const rawCompanyId = quote.companyId || event.companyId || primary?.companyId || '';
  const explicitName = String(
    quote.companyName || quote.company || quote.billTo || ''
  ).trim();
  const fallbackClientName = String(
    event.clientName || primary?.clientName || ''
  ).trim();

  let matched = null;

  // 1. Si hay un nombre de empresa explícito escrito en la cotización:
  if (explicitName) {
    // Si tiene un companyId, verificar si ESE companyId realmente corresponde al nombre
    if (rawCompanyId) {
      const candidateById = companies.find((c) => String(c.id || '') === String(rawCompanyId));
      if (candidateById && isMatchingCompanyName(candidateById.name, explicitName)) {
        matched = candidateById;
      }
    }

    // Si candidateById no coincidió (fue un ID huérfano o clonado de otra empresa),
    // buscamos en el catálogo de empresas por nombre
    if (!matched) {
      matched = companies.find((c) => isMatchingCompanyName(c.name, explicitName)) || null;
    }

    const finalName = matched ? matched.name : explicitName;
    const finalToken = matched ? `id:${matched.id}` : `name:${normalizeText(explicitName)}`;

    return {
      matchedCompany: matched,
      companyId: matched ? matched.id : '',
      companyName: finalName,
      companyToken: finalToken,
      nit: matched?.nit || quote.nit || '',
    };
  }

  // 2. Si no hay explicitName pero sí rawCompanyId:
  if (rawCompanyId) {
    const candidate = companies.find((c) => String(c.id || '') === String(rawCompanyId));
    if (candidate) {
      return {
        matchedCompany: candidate,
        companyId: candidate.id,
        companyName: candidate.name,
        companyToken: `id:${candidate.id}`,
        nit: candidate.nit || quote.nit || '',
      };
    }
  }

  // 3. Si solo hay clientName:
  if (fallbackClientName) {
    const candidate = companies.find((c) => isMatchingCompanyName(c.name, fallbackClientName));
    if (candidate) {
      return {
        matchedCompany: candidate,
        companyId: candidate.id,
        companyName: candidate.name,
        companyToken: `id:${candidate.id}`,
        nit: candidate.nit || quote.nit || '',
      };
    }

    return {
      matchedCompany: null,
      companyId: '',
      companyName: fallbackClientName,
      companyToken: `name:${normalizeText(fallbackClientName)}`,
      nit: quote.nit || '',
    };
  }

  return {
    matchedCompany: null,
    companyId: '',
    companyName: 'Consumidor Final / Sin Empresa',
    companyToken: 'none',
    nit: quote.nit || '',
  };
}

/**
 * Resuelve el contacto/encargado del evento.
 * CRÍTICO: Siempre prioriza el contacto explícito del evento antes de cualquier default del catálogo.
 * NUNCA asigna el primer encargado de una empresa si el evento ya especifica a su propio contacto
 * o si la empresa fue un falso match.
 */
export function resolveEventContact(quote, event, primary, matchedCompany) {
  const explicitName = String(
    quote.managerName || quote.contact || primary?.contact || event?.contact || ''
  ).trim();
  const explicitPhone = String(
    quote.phone || quote.contactPhone || primary?.phone || event?.phone || ''
  ).trim();
  const explicitEmail = String(
    quote.email || quote.contactEmail || primary?.email || event?.email || ''
  ).trim();

  // Si hay un contacto explícito escrito en el evento/cotización, es el legítimo
  if (explicitName) {
    let managerPhone = explicitPhone;
    let managerEmail = explicitEmail;
    if (matchedCompany?.managers?.length) {
      const matchedMgr = matchedCompany.managers.find(
        (m) =>
          String(m.id || '') === String(quote.managerId || '') ||
          normalizeText(m.name) === normalizeText(explicitName)
      );
      if (matchedMgr) {
        if (!managerPhone) managerPhone = matchedMgr.phone || '';
        if (!managerEmail) managerEmail = matchedMgr.email || '';
      }
    }

    return {
      contact: explicitName,
      contactPhone: managerPhone || matchedCompany?.phone || '',
      contactEmail: managerEmail || matchedCompany?.email || '',
    };
  }

  // Si no hay contacto explícito pero sí una empresa del catálogo válidamente vinculada:
  if (matchedCompany) {
    const specificMgr = quote.managerId
      ? matchedCompany.managers?.find((m) => String(m.id || '') === String(quote.managerId))
      : null;
    const fallbackMgr = specificMgr || matchedCompany.managers?.[0];

    const contactName = fallbackMgr?.name || matchedCompany.owner || matchedCompany.name || '';
    if (contactName) {
      return {
        contact: contactName,
        contactPhone: fallbackMgr?.phone || matchedCompany.phone || '',
        contactEmail: fallbackMgr?.email || matchedCompany.email || '',
      };
    }
  }

  const fallbackClient = String(primary?.clientName || event?.clientName || '').trim();
  return {
    contact: fallbackClient || 'Sin encargado',
    contactPhone: explicitPhone,
    contactEmail: explicitEmail,
  };
}

// ─── Exportar Ranking a Excel estructurado ───
export function exportRankingToExcel(rankingRows, periodLabel, statusLabel) {
  if (!rankingRows.length) return;
  const now = new Date();
  const dateStr = now.toLocaleDateString('es-GT', { day: '2-digit', month: 'long', year: 'numeric' });
  const timeStr = now.toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' });

  const totalCartera = rankingRows.reduce((acc, r) => acc + r.totalAmount, 0);
  const totalVisitas = rankingRows.reduce((acc, r) => acc + r.eventsCount, 0);
  const totalPax = rankingRows.reduce((acc, r) => acc + r.totalPax, 0);

  const rowsHtml = rankingRows.map((r, i) => `
    <tr style="background:${i % 2 === 1 ? '#f8fafc' : '#ffffff'};">
      <td style="padding:8px 10px;border:1px solid #d1d5db;text-align:center;font-weight:bold;color:#1e293b;">${r.rank}</td>
      <td style="padding:8px 10px;border:1px solid #d1d5db;font-weight:bold;color:#0f172a;">${r.companyName}</td>
      <td style="padding:8px 10px;border:1px solid #d1d5db;color:#475569;">${r.nit || '-'}</td>
      <td style="padding:8px 10px;border:1px solid #d1d5db;color:#475569;">${r.contact || '-'}</td>
      <td style="padding:8px 10px;border:1px solid #d1d5db;color:#475569;">${r.contactPhone || '-'}</td>
      <td style="padding:8px 10px;border:1px solid #d1d5db;text-align:center;font-weight:bold;color:#2563eb;">${r.eventsCount}</td>
      <td style="padding:8px 10px;border:1px solid #d1d5db;text-align:center;color:#16a34a;">${r.confirmedCount}</td>
      <td style="padding:8px 10px;border:1px solid #d1d5db;text-align:center;font-weight:bold;">${r.totalPax.toLocaleString()}</td>
      <td style="padding:8px 10px;border:1px solid #d1d5db;text-align:right;font-weight:bold;color:#0f172a;">Q ${r.totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
      <td style="padding:8px 10px;border:1px solid #d1d5db;text-align:right;color:#16a34a;">Q ${r.advancesAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
      <td style="padding:8px 10px;border:1px solid #d1d5db;text-align:right;color:${r.pendingAmount > 0 ? '#dc2626' : '#16a34a'};font-weight:bold;">Q ${r.pendingAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
      <td style="padding:8px 10px;border:1px solid #d1d5db;text-align:right;">Q ${r.avgTicket.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
      <td style="padding:8px 10px;border:1px solid #d1d5db;text-align:center;color:#475569;">${r.lastVisit || '-'}</td>
    </tr>
  `).join('');

  const tableHtml = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="utf-8">
        <!--[if gte mso 9]>
        <xml>
          <x:ExcelWorkbook>
            <x:ExcelWorksheets>
              <x:ExcelWorksheet>
                <x:Name>Ranking Empresas</x:Name>
                <x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions>
              </x:ExcelWorksheet>
            </x:ExcelWorksheets>
          </x:ExcelWorkbook>
        </xml>
        <![endif]-->
      </head>
      <body style="font-family:Calibri,Arial,sans-serif;">
        <table style="border-collapse:collapse;width:100%;">
          <tr>
            <td colspan="13" style="font-size:16pt;font-weight:bold;color:#0f172a;padding:12px 0;">JARDINES DEL LAGO — RANKING DE EMPRESAS E INSTITUCIONES</td>
          </tr>
          <tr>
            <td colspan="13" style="font-size:10pt;color:#475569;padding-bottom:12px;">
              Período: <strong>${periodLabel}</strong> | Filtro de Estado: <strong>${statusLabel}</strong> | Generado: ${dateStr} ${timeStr}
            </td>
          </tr>
          <thead>
            <tr style="background:#0f172a;color:#ffffff;font-size:10pt;font-weight:bold;text-align:center;">
              <th style="padding:10px;border:1px solid #0f172a;">#</th>
              <th style="padding:10px;border:1px solid #0f172a;text-align:left;">Empresa / Institución</th>
              <th style="padding:10px;border:1px solid #0f172a;">NIT</th>
              <th style="padding:10px;border:1px solid #0f172a;text-align:left;">Contacto Principal</th>
              <th style="padding:10px;border:1px solid #0f172a;">Teléfono</th>
              <th style="padding:10px;border:1px solid #0f172a;">Eventos</th>
              <th style="padding:10px;border:1px solid #0f172a;">Confirmados</th>
              <th style="padding:10px;border:1px solid #0f172a;">Total PAX</th>
              <th style="padding:10px;border:1px solid #0f172a;text-align:right;">Facturación Total</th>
              <th style="padding:10px;border:1px solid #0f172a;text-align:right;">Abonado</th>
              <th style="padding:10px;border:1px solid #0f172a;text-align:right;">Saldo Pendiente</th>
              <th style="padding:10px;border:1px solid #0f172a;text-align:right;">Ticket Promedio</th>
              <th style="padding:10px;border:1px solid #0f172a;">Última Visita</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
          <tfoot>
            <tr style="background:#f1f5f9;font-weight:bold;border-top:2px solid #0f172a;">
              <td colspan="5" style="padding:10px;border:1px solid #d1d5db;text-align:right;">TOTALES GENERALES:</td>
              <td style="padding:10px;border:1px solid #d1d5db;text-align:center;color:#2563eb;">${totalVisitas}</td>
              <td style="padding:10px;border:1px solid #d1d5db;text-align:center;">-</td>
              <td style="padding:10px;border:1px solid #d1d5db;text-align:center;">${totalPax.toLocaleString()}</td>
              <td style="padding:10px;border:1px solid #d1d5db;text-align:right;color:#0f172a;">Q ${totalCartera.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
              <td colspan="4" style="padding:10px;border:1px solid #d1d5db;"></td>
            </tr>
          </tfoot>
        </table>
      </body>
    </html>
  `;

  const blob = new Blob([tableHtml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Ranking_Empresas_JDL_${now.toISOString().slice(0, 10)}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ─── Componentes de Gráficos Vectoriales SVG Profesionales ───

// Gráfico de Área Suave (Bezier + Gradient)
