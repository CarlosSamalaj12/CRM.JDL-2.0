import { toast } from '../../utils/toast';

/**
 * Exporta el listado filtrado de reservas de habitaciones a Excel (.xlsx).
 */
export async function exportHabitacionesToExcel({ reservasFiltradas, filterMes }) {
  if (!reservasFiltradas || reservasFiltradas.length === 0) {
    toast.error('No hay reservas para exportar');
    return;
  }

  try {
    const ExcelJSModule = await import('exceljs/dist/exceljs.min.js');
    const ExcelJS = ExcelJSModule.default || ExcelJSModule;
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Reservas de Habitaciones');

    worksheet.columns = [
      { header: 'No. Folio', key: 'no_folio', width: 16 },
      { header: 'Huésped', key: 'nombre_huesped', width: 26 },
      { header: 'Teléfono', key: 'telefono', width: 16 },
      { header: 'Correo', key: 'correo', width: 24 },
      { header: 'Empresa', key: 'empresa_nombre', width: 22 },
      { header: 'Check-In', key: 'fecha_check_in', width: 14 },
      { header: 'Check-Out', key: 'fecha_check_out', width: 14 },
      { header: 'Noches', key: 'noches', width: 10 },
      { header: 'Habitaciones', key: 'cantidad_habitaciones', width: 14 },
      { header: 'Tipo Habitación', key: 'tipo_habitacion_nombre', width: 22 },
      { header: 'Módulo', key: 'modulo', width: 16 },
      { header: 'Tarifa Diaria (Q)', key: 'tarifa_diaria', width: 16 },
      { header: 'Total (Q)', key: 'monto_total', width: 16 },
      { header: 'Forma de Pago', key: 'forma_pago_nombre', width: 20 },
      { header: 'Vendedor', key: 'vendedor_nombre', width: 20 },
      { header: 'Medio Contacto', key: 'medio_contacto_nombre', width: 20 },
      { header: 'Estado', key: 'estado', width: 14 },
      { header: 'Último Contacto', key: 'ultimo_contacto', width: 20 }
    ];

    const headerRow = worksheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF059669' }
    };

    reservasFiltradas.forEach(r => {
      worksheet.addRow({
        no_folio: r.no_folio || '—',
        nombre_huesped: r.nombre_huesped,
        telefono: r.telefono || '—',
        correo: r.correo || '—',
        empresa_nombre: r.empresa_nombre || '—',
        fecha_check_in: r.fecha_check_in,
        fecha_check_out: r.fecha_check_out,
        noches: r.noches,
        cantidad_habitaciones: r.cantidad_habitaciones,
        tipo_habitacion_nombre: r.tipo_habitacion_nombre || '—',
        modulo: r.modulo || '—',
        tarifa_diaria: Number(r.tarifa_diaria || 0),
        monto_total: Number(r.monto_total || 0),
        forma_pago_nombre: r.forma_pago_nombre || '—',
        vendedor_nombre: r.vendedor_nombre || '—',
        medio_contacto_nombre: r.medio_contacto_nombre || '—',
        estado: r.estado || 'Confirmada',
        ultimo_contacto: r.ultimo_contacto ? new Date(r.ultimo_contacto).toLocaleString() : '—'
      });
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Reservas_Habitaciones_${filterMes || 'general'}.xlsx`;
    a.click();
    window.URL.revokeObjectURL(url);
    toast.success('Archivo Excel exportado exitosamente');
  } catch (err) {
    console.error('Error exportando Excel:', err);
    toast.error('Error al generar archivo Excel');
  }
}
