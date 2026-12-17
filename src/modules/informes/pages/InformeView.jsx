import { useEffect, useState, useRef, useContext, useMemo, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { getInformeById, getImagenes, marcarInformeLeido, updateDiaMenuItemNotas, updateDiaMenuItemCantidad, fetchInformeConfig } from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { InformeActionsContext } from '../components/ReportsLayout.jsx';
import ImageLightboxModal from '../components/ImageLightboxModal.jsx';
import { IconArrowLeft, IconPrinter, IconDownload, IconFileText, IconMessageCircle, IconLayers, IconRefreshCw, IconCalendar, IconBuilding, IconChevronDown, IconCheck } from '../components/Icons.jsx';
import ReassignSalonModal from '../components/ReassignSalonModal.jsx';
import { generarPdfInformeDoc } from './informeView/informePdfGenerator';
import InformeDocumentView from './informeView/InformeDocumentView';
import InformeViewModals from './informeView/InformeViewModals';

export default function InformeView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const highlightComentarioId = searchParams.get('highlightComentario') || null;
  const diaIdParam = searchParams.get('diaId') || null;
  const dateParam = searchParams.get('date') || searchParams.get('fecha') || searchParams.get('dia') || null;
  const salonParam = searchParams.get('salon') || null;
  const [selectedDiaDate, setSelectedDiaDate] = useState(() => {
    if (diaIdParam) return `id:${diaIdParam}`;
    return dateParam ? String(dateParam).slice(0, 10) : null;
  });
  const [selectedDiaSalon, setSelectedDiaSalon] = useState(() => (salonParam ? String(salonParam).trim() : null));

  useEffect(() => {
    const pDiaId = searchParams.get('diaId') || null;
    const pDate = searchParams.get('date') || searchParams.get('fecha') || searchParams.get('dia') || null;
    const pSalon = searchParams.get('salon') || null;
    if (pDiaId) {
      setSelectedDiaDate(`id:${pDiaId}`);
      setSelectedDiaSalon(pSalon ? String(pSalon).trim() : null);
    } else if (pDate) {
      setSelectedDiaDate(String(pDate).slice(0, 10));
      setSelectedDiaSalon(pSalon ? String(pSalon).trim() : null);
    }
  }, [searchParams]);
  const toast = useToast();
  const { user } = useAuth();
  const { connected: socketConnected, joinRoom, leaveRoom } = useSocket();
  const [informe, setInforme] = useState(null);
  const [loading, setLoading] = useState(true);

  // Estado y referencia para el selector desplegable moderno de días
  const [isDayDropdownOpen, setIsDayDropdownOpen] = useState(false);
  const dayDropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dayDropdownRef.current && !dayDropdownRef.current.contains(e.target)) {
        setIsDayDropdownOpen(false);
      }
    };
    if (isDayDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [isDayDropdownOpen]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isDayDropdownOpen) {
        setIsDayDropdownOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDayDropdownOpen]);

  const handleSelectDay = (val, item = null) => {
    setIsDayDropdownOpen(false);
    if (val === 'all') {
      setSelectedDiaDate('all');
      setSelectedDiaSalon(null);
      setSearchParams(prev => {
        const next = new URLSearchParams(prev);
        next.delete('date');
        next.delete('fecha');
        next.delete('dia');
        next.delete('salon');
        next.delete('diaId');
        return next;
      });
    } else {
      const itemSalon = item
        ? String(item.parsed?.salon || item.montajesList?.find(m => m.salon && String(m.salon).trim())?.salon || item.dia?.slot_salon || item.dia?.salon || '').trim()
        : '';
      const itemFecha = item ? String(item.dia?.fecha_evento || '').slice(0, 10) : '';
      setSelectedDiaDate(val);
      setSelectedDiaSalon(itemSalon || null);
      setSearchParams(prev => {
        const next = new URLSearchParams(prev);
        if (String(val).startsWith('id:')) {
          next.set('diaId', String(val).slice(3));
          if (itemFecha) next.set('date', itemFecha);
          else next.delete('date');
          if (itemSalon) next.set('salon', itemSalon);
          else next.delete('salon');
          next.delete('dia');
        } else if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
          next.set('date', val);
          if (itemSalon) next.set('salon', itemSalon);
          else next.delete('salon');
          next.delete('dia');
          next.delete('diaId');
        } else {
          next.set('dia', val);
          next.delete('date');
          next.delete('salon');
          next.delete('diaId');
        }
        return next;
      });
    }
  };
  const [error, setError] = useState(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [colabOpen, setColabOpen] = useState(() => (typeof window !== 'undefined' && window.innerWidth <= 768 ? Boolean(highlightComentarioId) : true));
  const [isMobileView, setIsMobileView] = useState(() => (typeof window !== 'undefined' ? window.innerWidth <= 768 : false));

  useEffect(() => {
    const handleResize = () => setIsMobileView(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);
  const [showReassignModal, setShowReassignModal] = useState(false);
  const [imagenes, setImagenes] = useState([]);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [editingNotaId, setEditingNotaId] = useState(null);
  const [editingNotaValue, setEditingNotaValue] = useState('');
  const [savingNotaId, setSavingNotaId] = useState(null);
  const savingNotaRef = useRef(false);
  const notaInputRef = useRef(null);

  // Inline edit de cantidad
  const [editingQtyId, setEditingQtyId] = useState(null);
  const [editingQtyValue, setEditingQtyValue] = useState('');
  const [savingQtyId, setSavingQtyId] = useState(null);
  const savingQtyRef = useRef(false);
  const qtyInputRef = useRef(null);

  const docRef = useRef(null);
  const actionsBarRef = useRef(null);
  const { setInformeActions } = useContext(InformeActionsContext) || {};

  // Orden personalizado de tiempos de comida (informe_tiempos_orden en DB)
  const [customTiempoComidaOrder, setCustomTiempoComidaOrder] = useState(null);

  useEffect(() => {
    const loadConfig = async () => {
      try {
        const cfg = await fetchInformeConfig();
        setCustomTiempoComidaOrder(cfg?.informe_tiempos_orden || null);
      } catch {
        setCustomTiempoComidaOrder(null);
      }
    };
    loadConfig();
    window.addEventListener('stateUpdated', loadConfig);
    const handleVisibility = () => { if (!document.hidden) loadConfig(); };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('stateUpdated', loadConfig);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const loadInforme = useCallback(async (targetId = id) => {
    try {
      setLoading(true);
      const data = await getInformeById(targetId);
      setInforme(data);
      if (data?.id) {
        getImagenes(data.id).then(setImagenes).catch(() => {});
        // Auto-marcar como leído al entrar al informe
        marcarInformeLeido(data.id).catch(() => {});
      }
    } catch (err) {
      if (err.status === 404 || err.message?.includes('no encontrado')) {
        setError('No hay informe creado para este evento');
      } else {
        setError('No se pudo cargar el informe: ' + err.message);
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadInforme(id);
  }, [id, loadInforme]);

  useEffect(() => {
    if (!socketConnected || !informe?.id_ocupacion) return;
    const room = `evento:${informe.id_ocupacion}`;
    joinRoom(room);
    return () => { leaveRoom(room); };
  }, [socketConnected, informe?.id_ocupacion, id, joinRoom, leaveRoom]);

  // ─── Inline edit de notas ───
  const startEditNota = (itemId, currentNotas) => {
    setEditingNotaId(itemId);
    setEditingNotaValue(currentNotas || '');
    setTimeout(() => {
      if (notaInputRef.current) notaInputRef.current.focus();
    }, 50);
  };

  const saveNotaEdit = async (itemId) => {
    // Evitar guardar si ya se canceló o ya hay un guardado en curso
    if (editingNotaId !== itemId || savingNotaRef.current) return;
    savingNotaRef.current = true;
    const value = editingNotaValue.trim();
    setSavingNotaId(itemId);
    try {
      await updateDiaMenuItemNotas(itemId, value);
      // Actualizar localmente las notas en el estado
      setInforme(prev => {
        if (!prev) return prev;
        const newDias = prev.dias.map(dia => ({
          ...dia,
          items: (dia.items || []).map(item =>
            item.id === itemId ? { ...item, notas: value || null } : item
          ),
        }));
        return { ...prev, dias: newDias };
      });
      toast.success('Nota actualizada');
    } catch (err) {
      toast.error('Error al guardar nota: ' + (err.message || ''));
    } finally {
      savingNotaRef.current = false;
      setEditingNotaId(null);
      setEditingNotaValue('');
      setSavingNotaId(null);
    }
  };

  const cancelEditNota = () => {
    setEditingNotaId(null);
    setEditingNotaValue('');
  };

  // ─── Inline edit de cantidad de ítem (especialmente proteínas) ───
  const startEditQty = (itemId, currentQty) => {
    setEditingQtyId(itemId);
    const n = Number(currentQty);
    setEditingQtyValue(isNaN(n) || n <= 0 ? '' : (n % 1 === 0 ? String(Math.round(n)) : String(n)));
    setTimeout(() => {
      if (qtyInputRef.current) {
        qtyInputRef.current.focus();
        qtyInputRef.current.select();
      }
    }, 50);
  };

  const saveQtyEdit = async (itemId) => {
    if (editingQtyId !== itemId || savingQtyRef.current) return;
    savingQtyRef.current = true;
    const rawVal = String(editingQtyValue).trim();
    const numVal = rawVal === '' ? null : Number(rawVal);
    if (rawVal !== '' && (isNaN(numVal) || numVal < 0)) {
      toast.error('Ingresa una cantidad numérica válida');
      savingQtyRef.current = false;
      return;
    }
    setSavingQtyId(itemId);
    try {
      await updateDiaMenuItemCantidad(itemId, numVal);
      setInforme(prev => {
        if (!prev) return prev;
        const newDias = prev.dias.map(dia => ({
          ...dia,
          items: (dia.items || []).map(item =>
            item.id === itemId ? { ...item, cantidad_total: numVal } : item
          ),
        }));
        return { ...prev, dias: newDias };
      });
      toast.success('Cantidad actualizada');
    } catch (err) {
      toast.error('Error al guardar cantidad: ' + (err.message || ''));
    } finally {
      savingQtyRef.current = false;
      setEditingQtyId(null);
      setEditingQtyValue('');
      setSavingQtyId(null);
    }
  };

  const cancelEditQty = () => {
    setEditingQtyId(null);
    setEditingQtyValue('');
  };

  const handlePrint = async () => {
    // FIX: en vez de window.print() (que pasa por el motor de impresión de
    // Chrome y aplica el margen residual del @page), generamos el PDF con
    // la misma lógica de handleExportPDF y lo abrimos en una nueva ventana.
    // El usuario imprime desde el visor de PDF del navegador, que respeta
    // los márgenes exactos del PDF. Así el formato es IDÉNTICO al "Exportar PDF".
    setPdfLoading(true);
    try {
      const pdf = await generarPdfInforme();
      if (!pdf) return;
      const blob = pdf.output('blob');
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
      // Liberar el URL después de un tiempo prudente
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      console.error('Error al generar PDF para imprimir:', err);
      toast.error('Error al generar el PDF. Intenta usar la opción "Exportar PDF" e imprimir desde ahí.');
    } finally {
      setPdfLoading(false);
    }
  };

  // Interceptar Ctrl+P / Cmd+P para usar handlePrint() (motor PDF exacto)
  // evitando que el diálogo nativo de Chrome descuadre el diseño
  const handlePrintRef = useRef(handlePrint);
  useEffect(() => {
    handlePrintRef.current = handlePrint;
  }, [handlePrint]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        e.stopPropagation();
        if (handlePrintRef.current) {
          handlePrintRef.current();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, []);

  // Genera el jsPDF del informe con html2canvas. Usado por handleExportPDF
  // (descarga) y handlePrint (abre en nueva ventana). La función hace TODO
  // el pre-trabajo del DOM (ocultar no-print, neutralizar sticky, etc.) y
  // pagina el contenido en tajadas. Devuelve la instancia de jsPDF.
  const generarPdfInforme = () => generarPdfInformeDoc({ actionsBarRef, docRef });

  const handleExportPDF = async () => {
    setPdfLoading(true);
    try {
      const pdf = await generarPdfInforme();
      if (!pdf) return;
      const cleanString = (str) => {
        return str
          ? str.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9-_]/g, "_")
          : "";
      };
      const namePart = cleanString(informe.Institucion || informe.EncargadoEvento || "");
      const docPart = cleanString(informe.NoDoc || id);
      const daySuffix = (diasFiltrados.length === 1 && diasFiltrados[0].numeroDiaOriginal)
        ? `_dia${diasFiltrados[0].numeroDiaOriginal}`
        : "";
      const filename = `informe_${namePart}_${docPart}${daySuffix}.pdf`.replace(/_+/g, "_").replace(/_$/, "").toLowerCase();
      pdf.save(filename);
    } catch (err) {
      console.error('Error al exportar PDF:', err);
      toast.error('Error al generar el PDF. Intenta usar la opción Imprimir.');
    } finally {
      setPdfLoading(false);
    }
  };

  const handleVolver = (e) => {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/kanban');
    }
  };

  // Botones de acción para el header (segunda línea) - agrupados armónicamente
  const informeActionsEl = useMemo(() => (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      width: '100%',
      gap: '12px',
      flexWrap: 'wrap',
    }}>
      {/* Grupo izquierdo: Retorno */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <button
          type="button"
          onClick={handleVolver}
          className="btn-secondary"
          data-tooltip="Volver"
          style={{
            padding: '0.45rem 0.9rem',
            fontSize: '0.82rem',
            fontWeight: 700,
            borderRadius: '8px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            border: '1px solid #cbd5e1',
            background: '#ffffff',
            color: '#334155',
            boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
          }}
        >
          <IconArrowLeft size={15} /> <span className="btn-text">Volver</span>
        </button>
      </div>

      {/* Grupo derecho: Acciones de exportación y edición agrupadas */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        flexWrap: 'wrap',
        marginLeft: 'auto',
      }}>
        <button
          type="button"
          onClick={handleExportPDF}
          className="btn-success"
          disabled={pdfLoading}
          data-tooltip="Descargar como PDF"
          style={{
            padding: '0.45rem 1rem',
            fontSize: '0.82rem',
            fontWeight: 700,
            borderRadius: '8px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            boxShadow: '0 2px 6px rgba(5, 150, 105, 0.25)',
          }}
        >
          <IconDownload size={15} /> <span className="btn-text">{pdfLoading ? 'Generando...' : 'Exportar PDF'}</span>
        </button>

        <button
          type="button"
          onClick={handlePrint}
          className="btn-primary"
          data-tooltip="Imprimir informe"
          style={{
            padding: '0.45rem 1rem',
            fontSize: '0.82rem',
            fontWeight: 700,
            borderRadius: '8px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            boxShadow: '0 2px 6px rgba(79, 70, 229, 0.25)',
          }}
        >
          <IconPrinter size={15} /> <span className="btn-text">Imprimir</span>
        </button>

        {/* Separador vertical sutil */}
        <div style={{ width: '1px', height: '22px', background: '#e2e8f0', margin: '0 4px' }} />

        <button
          type="button"
          onClick={() => setColabOpen(!colabOpen)}
          className={`btn-secondary ${colabOpen ? 'colab-toggle-active' : ''}`}
          data-tooltip={colabOpen ? 'Ocultar panel' : 'Mostrar panel de colaboración'}
          style={{
            padding: '0.45rem 0.9rem',
            fontSize: '0.82rem',
            fontWeight: 650,
            borderRadius: '8px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            border: colabOpen ? '1.5px solid #4f46e5' : '1px solid #cbd5e1',
            background: colabOpen ? '#eef2ff' : '#ffffff',
            color: colabOpen ? '#4338ca' : '#475569',
          }}
        >
          <IconMessageCircle size={15} /> <span className="btn-text">Colaborar</span>
        </button>

        {user && ['Admin', 'Vendedor', 'FrontOffice', 'Eventos'].includes(user.rol) && (
          <button
            type="button"
            onClick={() => setShowReassignModal(true)}
            className="btn-secondary"
            data-tooltip="Reasignar este informe a otro salón del evento"
            style={{
              padding: '0.45rem 0.9rem',
              fontSize: '0.82rem',
              fontWeight: 650,
              borderRadius: '8px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              color: '#334155',
            }}
          >
            <IconRefreshCw size={15} /> <span className="btn-text">Reasignar Salón</span>
          </button>
        )}

        {user && ['Admin', 'Vendedor', 'FrontOffice', 'Eventos'].includes(user.rol) && (
          <button
            type="button"
            onClick={() => navigate(`/informe/pos/${informe?.id_ocupacion}`)}
            className="btn-secondary"
            data-tooltip="Editar informe"
            style={{
              padding: '0.45rem 0.9rem',
              fontSize: '0.82rem',
              fontWeight: 650,
              borderRadius: '8px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              color: '#334155',
            }}
          >
            <IconFileText size={15} /> <span className="btn-text">Editar</span>
          </button>
        )}
      </div>
    </div>
  ), [handleVolver, handleExportPDF, pdfLoading, handlePrint, colabOpen, user, informe?.id_ocupacion, navigate, setShowReassignModal]);

  // Pasar las acciones al header (solo en desktop, móvil usa barra inferior)
  useEffect(() => {
    if (setInformeActions) {
      if (isMobileView) {
        setInformeActions(null);
      } else {
        setInformeActions(informeActionsEl);
      }
    }
    return () => {
      if (setInformeActions) setInformeActions(null);
    };
  }, [informeActionsEl, setInformeActions, isMobileView]);

  // Obtener todos los días válidos con contenido real (menú o montaje)
  const todosDiasValidos = useMemo(() => {
    if (!informe?.dias || !Array.isArray(informe.dias) || informe.dias.length === 0) {
      return [];
    }

    const procesados = informe.dias.map((dia, idx) => {
      let parsed = null;
      let montajesList = [];
      let alertas = [];
      let alertaCustom = '';

      if (dia.descripcion_montaje) {
        try {
          parsed = typeof dia.descripcion_montaje === 'string' ? JSON.parse(dia.descripcion_montaje) : dia.descripcion_montaje;
          if (parsed && parsed._v === 2) {
            montajesList = parsed.montajes || [];
            alertas = parsed.alertas || [];
            alertaCustom = parsed.alertaCustom || '';
          } else if (Array.isArray(parsed)) {
            montajesList = parsed;
          } else if (parsed && typeof parsed === 'object') {
            montajesList = [parsed];
          }
        } catch {
          if (typeof dia.descripcion_montaje === 'string' && dia.descripcion_montaje.trim()) {
            montajesList = [{ observaciones: dia.descripcion_montaje.trim() }];
          }
        }
      }

      // Filtrar montajes que realmente tengan contenido asignado
      const montajesValidos = montajesList.filter(m => {
        if (!m) return false;
        if (typeof m === 'string') return m.trim().length > 0;
        return Boolean(
          (m.tipo_montaje && String(m.tipo_montaje).trim()) ||
          (m.equipo_necesario && String(m.equipo_necesario).trim()) ||
          (m.manteleria && String(m.manteleria).trim()) ||
          (m.mesas && String(m.mesas).trim()) ||
          (m.sillas && String(m.sillas).trim()) ||
          (m.cristaleria && String(m.cristaleria).trim()) ||
          (m.observaciones && String(m.observaciones).trim()) ||
          (m.num_personas && Number(m.num_personas) > 0)
        );
      });

      const tieneMenu = (Array.isArray(dia.items) && dia.items.length > 0) || Boolean(dia.nombre_menu?.trim()) || Boolean(dia.comentario_menu?.trim());
      const tieneMontaje = montajesValidos.length > 0;
      const tieneContenido = tieneMenu || tieneMontaje;

      return {
        dia,
        numeroDiaOriginal: idx + 1,
        parsed,
        montajesList: montajesValidos.length > 0 ? montajesValidos : montajesList,
        alertas,
        alertaCustom,
        tieneMenu,
        tieneMontaje,
        tieneContenido,
      };
    });

    const conContenido = procesados.filter(p => p.tieneContenido);
    return conContenido.length > 0 ? conContenido : procesados;
  }, [informe?.dias]);

  const resolveItemSalon = useCallback((item) => {
    if (!item) return '';
    return String(
      item.parsed?.salon ||
      item.montajesList?.find(m => m.salon && String(m.salon).trim())?.salon ||
      item.dia?.slot_salon ||
      item.dia?.salon ||
      ''
    ).trim();
  }, []);

  // Filtrar por día seleccionado (por diaId exacto, o fecha + salón, evitando mezclar 2 salones del mismo día)
  const diasFiltrados = useMemo(() => {
    if (!todosDiasValidos || todosDiasValidos.length === 0) return [];

    if (selectedDiaDate && selectedDiaDate !== 'all') {
      if (String(selectedDiaDate).startsWith('id:')) {
        const targetId = String(selectedDiaDate).slice(3);
        const porId = todosDiasValidos.filter(item => String(item.dia?.id) === targetId);
        if (porId.length > 0) return porId;
      }

      const cleanTarget = String(selectedDiaDate).slice(0, 10);
      
      // 1. Intentar coincidencia exacta de fecha YYYY-MM-DD (y salón si fue especificado)
      const porFecha = todosDiasValidos.filter(item => {
        const itemFecha = String(item.dia?.fecha_evento || '').slice(0, 10);
        return itemFecha === cleanTarget;
      });
      if (porFecha.length > 0) {
        if (selectedDiaSalon) {
          const normSalon = selectedDiaSalon.trim().toLowerCase();
          const porFechaYSalon = porFecha.filter(item => resolveItemSalon(item).toLowerCase() === normSalon);
          if (porFechaYSalon.length > 0) return porFechaYSalon;
        }
        return porFecha;
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(cleanTarget) && Array.isArray(informe?.dias) && (informe.dias.length > 1 || informe.dias.some(d => String(d.fecha_evento || '').slice(0, 10) === cleanTarget))) {
        return [];
      }

      // 2. Intentar coincidencia por número de día (ej: "1", "2")
      const num = Number(selectedDiaDate);
      if (!isNaN(num) && num > 0) {
        const porNumero = todosDiasValidos.filter(item => item.numeroDiaOriginal === num);
        if (porNumero.length > 0) return porNumero;
      }
    }

    return todosDiasValidos;
  }, [todosDiasValidos, selectedDiaDate, selectedDiaSalon, informe?.dias, resolveItemSalon]);

  const selectedDiaValue = useMemo(() => {
    if (!selectedDiaDate || selectedDiaDate === 'all') return 'all';
    if (diasFiltrados.length === 1) {
      const single = diasFiltrados[0];
      if (single.dia?.id) return `id:${single.dia.id}`;
      return String(single.dia?.fecha_evento || '').slice(0, 10) || String(single.numeroDiaOriginal);
    }
    const match = todosDiasValidos.find(item => {
      if (String(selectedDiaDate).startsWith('id:')) {
        return String(item.dia?.id) === String(selectedDiaDate).slice(3);
      }
      const cleanFecha = String(item.dia?.fecha_evento || '').slice(0, 10);
      return cleanFecha === selectedDiaDate || String(item.numeroDiaOriginal) === selectedDiaDate;
    });
    if (match) {
      if (match.dia?.id) return `id:${match.dia.id}`;
      return String(match.dia?.fecha_evento || '').slice(0, 10) || String(match.numeroDiaOriginal);
    }
    return 'all';
  }, [todosDiasValidos, diasFiltrados, selectedDiaDate]);

  const activeDiaForReassign = useMemo(() => {
    if (diasFiltrados.length !== 1) return null;
    const item = diasFiltrados[0];
    return {
      id: item.dia?.id ?? null,
      fecha: String(item.dia?.fecha_evento || '').slice(0, 10),
      salon: resolveItemSalon(item),
      numeroDia: item.numeroDiaOriginal,
    };
  }, [diasFiltrados, resolveItemSalon]);

  const reassignDiasList = useMemo(() => (
    todosDiasValidos.map((item) => ({
      id: item.dia?.id ?? null,
      fecha: String(item.dia?.fecha_evento || '').slice(0, 10),
      salon: resolveItemSalon(item),
      numeroDia: item.numeroDiaOriginal,
      descripcion_montaje: item.dia?.descripcion_montaje,
    }))
  ), [todosDiasValidos, resolveItemSalon]);

  useEffect(() => {
    if (!loading && informe && selectedDiaDate && selectedDiaDate !== 'all' && diasFiltrados.length === 0) {
      const cleanTarget = String(selectedDiaDate).slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(cleanTarget)) {
        const emptyDia = (informe.dias || []).find(d => String(d.fecha_evento || '').slice(0, 10) === cleanTarget);
        let salon = emptyDia?.slot_salon || emptyDia?.salon || '';
        if (!salon && emptyDia?.descripcion_montaje) {
          try { salon = JSON.parse(emptyDia.descripcion_montaje)?.salon || ''; } catch {}
        }
        const msg = salon
          ? `No hay informe creado para este día (${cleanTarget} · ${salon})`
          : `No hay informe creado para este día (${cleanTarget})`;
        toast.info(msg, { duration: 3500 });
        navigate('/informes', { replace: true });
      }
    }
  }, [loading, informe, selectedDiaDate, diasFiltrados.length, toast, navigate]);

  if (loading) return <p className="status-message">Cargando informe...</p>;
  if (error) return <p className="status-message status-error">{error}</p>;
  if (!informe) return <p className="status-message">Informe no encontrado.</p>;

  const fechaCreacion = new Date(informe.fecha_creacion).toLocaleDateString('es-ES', {
    day: 'numeric', month: 'long', year: 'numeric'
  });

  const formatFechaDia = (fechaStr) => {
    if (!fechaStr) return 'Fecha no asignada';
    const cleanFecha = String(fechaStr).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanFecha)) return 'Fecha no asignada';
    const date = new Date(cleanFecha + 'T12:00:00');
    if (isNaN(date.getTime())) return 'Fecha no asignada';
    
    const formatted = date.toLocaleDateString('es-ES', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
    
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  };

  const formatFechaShort = (fechaStr) => {
    if (!fechaStr) return '';
    const cleanFecha = String(fechaStr).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanFecha)) return '';
    const date = new Date(cleanFecha + 'T12:00:00');
    if (isNaN(date.getTime())) return '';
    const formatted = date.toLocaleDateString('es-ES', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  };

  return (
    <div className={`informe-view-layout ${colabOpen ? 'colab-open' : ''}`}>
      <style media="print">{`
        /* Reset completo de la cadena de ancestros al imprimir. */
        html, body, body.informes-theme, #root, .reports-root, .app-shell, .informes-shell, main, .informe-view-layout, .informe-print-container {
          display: block !important;
          background: #ffffff !important;
          background-color: #ffffff !important;
          background-image: none !important;
          height: auto !important;
          min-height: 0 !important;
          max-height: none !important;
          margin: 0 !important;
          padding: 0 !important;
          border: none !important;
          box-shadow: none !important;
          overflow: visible !important;
        }
        body > :not(#root),
        #root > :not(.reports-root),
        .reports-root > :not(main),
        main > :not(.informe-view-layout),
        .informe-view-layout > :not(.informe-print-container),
        .informe-print-container > :not(.iv-documento) {
          display: none !important;
        }
        .mobile-hamburger-btn,
        .mobile-drawer-backdrop,
        .no-print,
        .actions-bar,
        .colab-sidebar,
        .colab-mobile-backdrop,
        .iv-mobile-bottom-bar,
        .app-header,
        .app-nav,
        .iv-badge-edit-icon,
        .iv-mic-badge-placeholder,
        .iv-item-qty-editing,
        .iv-item-notes-editing,
        .iv-item-notes-icon {
          display: none !important;
        }
        @page {
          size: A4 portrait;
          margin: 0.6cm;
        }
        .iv-documento {
          box-shadow: none !important;
          position: static !important;
          background: #ffffff !important;
          background-color: #ffffff !important;
          padding: 0 !important;
          margin: 0 auto !important;
          width: 100% !important;
          max-width: 100% !important;
          height: auto !important;
          min-height: 0 !important;
          border: none !important;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
          overflow: visible !important;
        }
        .iv-paper-sheet {
          box-shadow: none !important;
          border: none !important;
          border-radius: 0 !important;
          padding: 0 !important;
          margin: 0 !important;
          background: #ffffff !important;
        }
        .iv-day-block {
          page-break-after: always !important;
          break-after: page !important;
          page-break-inside: auto !important;
          break-inside: auto !important;
          padding: 0 !important;
          margin: 0 !important;
        }
        .iv-day-block:not(:first-of-type) {
          page-break-before: always !important;
          break-before: page !important;
        }
        .iv-day-block:last-of-type {
          page-break-after: auto !important;
          break-after: auto !important;
        }
        .iv-two-col-layout {
          display: grid !important;
          grid-template-columns: 1fr 1fr !important;
          gap: 0.5rem !important;
          page-break-inside: auto !important;
          break-inside: auto !important;
        }
        .iv-col-card {
          border: 1px solid #cbd5e1 !important;
          page-break-inside: auto !important;
          break-inside: auto !important;
        }
        .iv-menu-item-card,
        .iv-menu-grupo-pill,
        .iv-montaje-top-box,
        .iv-montaje-chips-box,
        .iv-montaje-mantel-box,
        .iv-montaje-subcard,
        .iv-montaje-obs-callout {
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }
        .iv-sheet-logo-circle {
          background: #6366f1 !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .iv-sheet-logo {
          filter: none !important;
        }
        .iv-day-ribbon {
          background: #4f46e5 !important;
          color: #ffffff !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .iv-dr-pill, .iv-dr-pax-badge {
          background: #ffffff !important;
          color: #4338ca !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .iv-imagenes {
          display: grid !important;
          grid-template-columns: repeat(3, 1fr) !important;
          gap: 0.25in !important;
          page-break-before: always !important;
          break-before: page !important;
          page-break-inside: auto !important;
          break-inside: auto !important;
        }
        .iv-imagen-item {
          display: flex !important;
          flex-direction: column !important;
          align-items: center !important;
          justify-content: flex-start !important;
          width: 100% !important;
          height: auto !important;
          border: 1px solid #ccc !important;
          border-radius: 4px !important;
          margin: 0 !important;
          padding: 0.15in !important;
          background: #f8f8f8 !important;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }
        .iv-imagen-item:nth-child(6n) {
          page-break-after: always !important;
          break-after: page !important;
        }
        .iv-imagen-item:nth-child(6n+1) {
          page-break-before: always !important;
          break-before: page !important;
        }
        .iv-imagen-item:nth-child(1) {
          page-break-before: auto !important;
          break-before: auto !important;
        }
        .iv-imagen-item img {
          max-width: 100% !important;
          max-height: 2.5in !important;
          width: auto !important;
          height: auto !important;
          display: block !important;
          object-fit: contain !important;
        }
        .iv-imagen-desc {
          padding: 0.1in 0 0 0 !important;
          font-size: 8pt !important;
          text-align: center !important;
          font-style: italic !important;
          line-height: 1.2 !important;
        }
      `}</style>
      <div className="informe-print-container">
        {/* ─── SELECTOR EJECUTIVO DE DÍAS (SLIM, OCULTO AL IMPRIMIR O EXPORTAR PDF) ─── */}
        {todosDiasValidos.length > 1 && (
          <div className="no-print iv-dia-selector-bar">
            {/* Lado izquierdo: Identificador sutil con icono minimalista */}
            <div className="iv-dia-label-side">
              <div className="iv-dia-icon-box">
                <IconCalendar size={14} />
              </div>
              <span className="iv-dia-title-text">Días del informe</span>
              <span className="iv-dia-count-tag">{todosDiasValidos.length} días</span>
            </div>

            {/* Lado derecho: Selector desplegable moderno (Dropdown Bento) */}
            <div className="iv-dia-dropdown-wrap" ref={dayDropdownRef}>
              <label htmlFor="iv-dia-select-btn" className="iv-dia-select-label">
                Seleccionar día:
              </label>

              <button
                type="button"
                id="iv-dia-select-btn"
                className={`iv-dia-trigger-btn ${isDayDropdownOpen ? 'open' : ''}`}
                onClick={() => setIsDayDropdownOpen(prev => !prev)}
                aria-expanded={isDayDropdownOpen}
                aria-haspopup="listbox"
                title="Seleccionar día a visualizar"
              >
                <div className="iv-dia-trigger-content">
                  {selectedDiaValue === 'all' ? (
                    <IconLayers size={14} className="iv-dia-icon-accent" />
                  ) : (
                    <IconCalendar size={14} className="iv-dia-icon-accent" />
                  )}
                  <span className="iv-dia-trigger-text">
                    {selectedDiaValue === 'all'
                      ? `Ver todos los días (${todosDiasValidos.length})`
                      : (() => {
                          const match = todosDiasValidos.find(it => {
                            if (String(selectedDiaValue).startsWith('id:')) {
                              return String(it.dia?.id) === String(selectedDiaValue).slice(3);
                            }
                            const cf = String(it.dia?.fecha_evento || '').slice(0, 10);
                            return cf === selectedDiaValue || String(it.numeroDiaOriginal) === selectedDiaValue;
                          });
                          if (!match) return `Día ${selectedDiaValue}`;
                          const sf = match.dia?.fecha_evento ? formatFechaShort(match.dia.fecha_evento) : '';
                          const sl = resolveItemSalon(match);
                          return `Día ${match.numeroDiaOriginal}${sf ? ` • ${sf}` : ''}${sl ? ` (${sl})` : ''}`;
                        })()
                    }
                  </span>
                </div>
                <IconChevronDown size={14} className={`iv-dia-chevron-icon ${isDayDropdownOpen ? 'is-open' : ''}`} />
              </button>

              {/* Menú flotante Bento */}
              {isDayDropdownOpen && (
                <div className="iv-dia-menu-popover" role="listbox">
                  <div className="iv-dia-popover-header">
                    <span>SELECCIONAR DÍA A VISUALIZAR</span>
                  </div>

                  {/* Opción: Ver todos los días */}
                  <div
                    role="option"
                    aria-selected={selectedDiaValue === 'all'}
                    className={`iv-dia-popover-item ${selectedDiaValue === 'all' ? 'selected' : ''}`}
                    onClick={() => handleSelectDay('all')}
                  >
                    <div className="iv-dia-item-main">
                      <div className="iv-dia-item-icon is-all">
                        <IconLayers size={14} />
                      </div>
                      <div className="iv-dia-item-labels">
                        <div className="iv-dia-item-row">
                          <span className="iv-dia-item-name">Ver todos los días</span>
                          <span className="iv-dia-item-badge">{todosDiasValidos.length} días</span>
                        </div>
                        <span className="iv-dia-item-hint">Muestra la secuencia logística completa</span>
                      </div>
                    </div>
                    {selectedDiaValue === 'all' && (
                      <IconCheck size={14} className="iv-dia-item-check" />
                    )}
                  </div>

                  <div className="iv-dia-popover-divider" />

                  {/* Opciones por cada día */}
                  {todosDiasValidos.map((item) => {
                    const cleanFecha = String(item.dia?.fecha_evento || '').slice(0, 10);
                    const shortFecha = cleanFecha ? formatFechaShort(cleanFecha) : '';
                    const salonInfo = resolveItemSalon(item);
                    const optVal = item.dia?.id ? `id:${item.dia.id}` : (cleanFecha || String(item.numeroDiaOriginal));
                    const isSelected = selectedDiaValue === optVal;

                    return (
                      <div
                        key={item.dia?.id || item.numeroDiaOriginal}
                        role="option"
                        aria-selected={isSelected}
                        className={`iv-dia-popover-item ${isSelected ? 'selected' : ''}`}
                        onClick={() => handleSelectDay(optVal, item)}
                      >
                        <div className="iv-dia-item-main">
                          <div className="iv-dia-item-icon is-day">
                            <IconCalendar size={14} />
                            <span className="iv-dia-icon-number">{item.numeroDiaOriginal}</span>
                          </div>
                          <div className="iv-dia-item-labels">
                            <div className="iv-dia-item-row">
                              <span className="iv-dia-item-name">Día {item.numeroDiaOriginal}</span>
                              {shortFecha && <span className="iv-dia-item-date">{shortFecha}</span>}
                            </div>
                            {salonInfo && (
                              <div className="iv-dia-item-salon">
                                <IconBuilding size={11} />
                                <span>{salonInfo}</span>
                              </div>
                            )}
                          </div>
                        </div>
                        {isSelected && (
                          <IconCheck size={14} className="iv-dia-item-check" />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ─── DOCUMENTO FORMAL ─── */}
        <InformeDocumentView cancelEditNota={cancelEditNota} cancelEditQty={cancelEditQty} customTiempoComidaOrder={customTiempoComidaOrder} diasFiltrados={diasFiltrados} docRef={docRef} editingNotaId={editingNotaId} editingNotaValue={editingNotaValue} editingQtyId={editingQtyId} editingQtyValue={editingQtyValue} fechaCreacion={fechaCreacion} formatFechaDia={formatFechaDia} imagenes={imagenes} informe={informe} notaInputRef={notaInputRef} qtyInputRef={qtyInputRef} saveNotaEdit={saveNotaEdit} saveQtyEdit={saveQtyEdit} savingNotaId={savingNotaId} savingQtyId={savingQtyId} setEditingNotaValue={setEditingNotaValue} setEditingQtyValue={setEditingQtyValue} setLightboxIndex={setLightboxIndex} setLightboxOpen={setLightboxOpen} startEditNota={startEditNota} startEditQty={startEditQty} user={user} />
      </div>

      {/* ─── SIDEBAR / BOTTOM SHEET DE COLABORACIÓN ─── */}
      <InformeViewModals colabOpen={colabOpen} handleExportPDF={handleExportPDF} handlePrint={handlePrint} handleVolver={handleVolver} highlightComentarioId={highlightComentarioId} informe={informe} isMobileView={isMobileView} navigate={navigate} pdfLoading={pdfLoading} setColabOpen={setColabOpen} setShowReassignModal={setShowReassignModal} user={user} />

      {/* ─── VISOR CARRUSEL LIGHTBOX (Móvil y Desktop) ─── */}
      <ImageLightboxModal
        images={imagenes}
        initialIndex={lightboxIndex}
        isOpen={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
      />

      <ReassignSalonModal
        isOpen={showReassignModal}
        informeId={informe?.id || id}
        currentSalon={activeDiaForReassign?.salon || informe?.Salon || ''}
        currentOcupacionId={informe?.id_ocupacion || id}
        activeDia={activeDiaForReassign}
        dias={reassignDiasList}
        onClose={() => setShowReassignModal(false)}
        onReassigned={(newInfo) => {
          const targetSlot = newInfo?.targetSlotId || id;
          const nextParams = new URLSearchParams();
          if (newInfo?.movedDiaId) nextParams.set('diaId', String(newInfo.movedDiaId));
          if (newInfo?.targetFecha) nextParams.set('date', String(newInfo.targetFecha).slice(0, 10));
          if (newInfo?.targetSalon) nextParams.set('salon', String(newInfo.targetSalon).trim());
          const qs = nextParams.toString();

          if (newInfo?.movedDiaId) {
            setSelectedDiaDate(`id:${newInfo.movedDiaId}`);
          } else if (newInfo?.targetFecha) {
            setSelectedDiaDate(String(newInfo.targetFecha).slice(0, 10));
          }
          setSelectedDiaSalon(newInfo?.targetSalon ? String(newInfo.targetSalon).trim() : null);

          if (targetSlot !== id) {
            navigate(`/informe/${targetSlot}${qs ? `?${qs}` : ''}`, { replace: true });
          } else {
            if (qs) setSearchParams(nextParams, { replace: true });
            loadInforme(targetSlot);
          }
        }}
      />
    </div>
  );
}

// ─── Helper: agrupar items por tiempo de comida ───
