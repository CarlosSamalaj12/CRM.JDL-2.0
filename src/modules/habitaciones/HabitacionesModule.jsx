import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef
} from 'react';
import {
  Bed,
  Plus,
  Search,
  Calendar,
  Clock,
  FileSpreadsheet,
  X,
  SlidersHorizontal,
  ChevronDown,
  Megaphone,
  RotateCcw
} from 'lucide-react';
import {
  getHabitacionesApi,
  createHabitacionApi,
  updateHabitacionApi,
  deleteHabitacionApi,
  getCatalogosHabitacionesApi
} from '../../services/habitacionesService';
import { loadState } from '../../services/stateService';
import socketService from '../../services/socketService';
import { toast } from '../../utils/toast';
import BentoSelect from '../../components/BentoSelect';
import HabitacionModal from './HabitacionModal';
import HabitacionContactModal from './HabitacionContactModal';
import HabitacionCampanaModal from './HabitacionCampanaModal';
import './habitaciones.css';
import { exportHabitacionesToExcel } from './habitacionesExport';
import HabitacionesKpiGrid from './HabitacionesKpiGrid';
import HabitacionesTableAndMobileList from './HabitacionesTableAndMobileList';
import HabitacionesModals from './HabitacionesModals';

function formatTimeAMPM(d = new Date()) {
  const hours = d.getHours();
  const mins = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const h12 = hours % 12 || 12;
  return `Hoy, ${h12}:${mins} ${ampm}`;
}

export default function HabitacionesModule() {
  const [reservas, setReservas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [metricas, setMetricas] = useState({
    totalReservas: 0,
    totalNoches: 0,
    totalHabitaciones: 0,
    totalMonto: 0
  });

  // Socket.IO & Sync
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState(() => formatTimeAMPM());

  // Filtros de barra principal
  const today = new Date();
  const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const [filterMes, setFilterMes] = useState(currentMonth);
  const [filterVendedor, setFilterVendedor] = useState('');
  const [filterTipoHab, setFilterTipoHab] = useState('');
  const [filterEstado, setFilterEstado] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Filtros avanzados (Modal emergente)
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [filterDesde, setFilterDesde] = useState('');
  const [filterHasta, setFilterHasta] = useState('');
  const [filterModulo, setFilterModulo] = useState('');
  const [filterFormaPago, setFilterFormaPago] = useState('');
  const [filterEmpresa, setFilterEmpresa] = useState('');
  const [filterSegmento, setFilterSegmento] = useState('');

  // Paginación
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Catálogos y datos auxiliares
  const [catalogos, setCatalogos] = useState({
    mediosContacto: [],
    tiposHabitacion: [],
    tiposCliente: [],
    formasPago: [],
    plantillas: [],
    modulos: []
  });
  const [sellers, setSellers] = useState([]);
  const [companies, setCompanies] = useState([]);

  // Modales de Reserva, Contacto y Campaña de Marketing
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingReserva, setEditingReserva] = useState(null);

  const [isContactOpen, setIsContactOpen] = useState(false);
  const [contactReserva, setContactReserva] = useState(null);
  const [contactMedium, setContactMedium] = useState('whatsapp');

  const [isCampanaModalOpen, setIsCampanaModalOpen] = useState(false);

  const [cancelModal, setCancelModal] = useState({
    isOpen: false,
    reserva: null,
    loading: false
  });

  // Carga inicial de datos auxiliares
  useEffect(() => {
    loadAuxData();
  }, []);

  // Referencia mutable a filtros para evitar stale closures en listeners de Socket.IO
  const filtersRef = useRef({
    filterMes,
    filterVendedor,
    filterTipoHab,
    filterEstado,
    filterDesde,
    filterHasta,
    searchQuery
  });

  useEffect(() => {
    filtersRef.current = {
      filterMes,
      filterVendedor,
      filterTipoHab,
      filterEstado,
      filterDesde,
      filterHasta,
      searchQuery
    };
  }, [filterMes, filterVendedor, filterTipoHab, filterEstado, filterDesde, filterHasta, searchQuery]);

  // Carga de reservas filtradas
  const fetchReservas = useCallback(async (customFilters = null) => {
    setLoading(true);
    const f = customFilters || filtersRef.current || {};
    const mesParam = f.filterMes !== undefined ? f.filterMes : filterMes;
    const vendParam = f.filterVendedor !== undefined ? f.filterVendedor : filterVendedor;
    const tipoHabParam = f.filterTipoHab !== undefined ? f.filterTipoHab : filterTipoHab;
    const estadoParam = f.filterEstado !== undefined ? f.filterEstado : filterEstado;
    const desdeParam = f.filterDesde !== undefined ? f.filterDesde : filterDesde;
    const hastaParam = f.filterHasta !== undefined ? f.filterHasta : filterHasta;
    const searchParam = f.searchQuery !== undefined ? f.searchQuery : searchQuery;

    try {
      const hasCustomRange = Boolean(desdeParam || hastaParam);
      const res = await getHabitacionesApi({
        mes: !hasCustomRange && mesParam ? mesParam : undefined,
        vendedor: vendParam || undefined,
        tipo_habitacion: tipoHabParam || undefined,
        estado: estadoParam || undefined,
        desde: desdeParam || undefined,
        hasta: hastaParam || undefined,
        search: searchParam?.trim() || undefined
      });
      setReservas(res?.reservas || []);
      setMetricas(res?.metricas || {
        totalReservas: 0,
        totalNoches: 0,
        totalHabitaciones: 0,
        totalMonto: 0
      });
      setLastSyncTime(formatTimeAMPM());
    } catch (err) {
      console.error('Error cargando reservas de habitaciones:', err);
      toast.error('Error al consultar reservas de habitaciones');
    } finally {
      setLoading(false);
    }
  }, [filterMes, filterVendedor, filterTipoHab, filterEstado, filterDesde, filterHasta, searchQuery]);

  // Sincronización en Tiempo Real con Socket.IO (preservando filtros activos)
  useEffect(() => {
    socketService.connect();
    setIsLiveConnected(Boolean(socketService.socket?.connected));

    const handleConnect = () => setIsLiveConnected(true);
    const handleDisconnect = () => setIsLiveConnected(false);

    const handleEntityChange = (payload) => {
      if (payload?.entity === 'habitaciones' || payload?.entity === 'habitacion_catalogos') {
        fetchReservas(filtersRef.current);
        loadAuxData();
        setLastSyncTime(formatTimeAMPM());
      }
    };

    const handleStateUpdated = (payload) => {
      if (!payload?.entity || payload.entity === 'habitaciones') {
        fetchReservas(filtersRef.current);
        setLastSyncTime(formatTimeAMPM());
      }
    };

    const unsubConnect = socketService.on('connect', handleConnect);
    const unsubDisconnect = socketService.on('disconnect', handleDisconnect);
    const unsubEntity = socketService.on('entity:changed', handleEntityChange);
    const unsubState = socketService.on('state-updated', handleStateUpdated);

    return () => {
      unsubConnect();
      unsubDisconnect();
      unsubEntity();
      unsubState();
    };
  }, [fetchReservas]);

  useEffect(() => {
    fetchReservas();
  }, [fetchReservas]);

  // Restablecer a página 1 al cambiar filtros o búsqueda
  useEffect(() => {
    setCurrentPage(1);
  }, [filterMes, filterVendedor, filterTipoHab, filterEstado, filterDesde, filterHasta, filterModulo, filterFormaPago, filterEmpresa, searchQuery]);

  const loadAuxData = async () => {
    try {
      const [medios, tiposH, tiposC, formasP, plantillas, modulosData, stateData] = await Promise.all([
        getCatalogosHabitacionesApi('medios_contacto').catch(() => []),
        getCatalogosHabitacionesApi('tipos_habitacion').catch(() => []),
        getCatalogosHabitacionesApi('tipos_cliente').catch(() => []),
        getCatalogosHabitacionesApi('formas_pago').catch(() => []),
        getCatalogosHabitacionesApi('plantillas').catch(() => []),
        getCatalogosHabitacionesApi('modulos').catch(() => []),
        loadState().catch(() => ({}))
      ]);

      setCatalogos({
        mediosContacto: Array.isArray(medios) ? medios : [],
        tiposHabitacion: Array.isArray(tiposH) ? tiposH : [],
        tiposCliente: Array.isArray(tiposC) ? tiposC : [],
        formasPago: Array.isArray(formasP) ? formasP : [],
        plantillas: Array.isArray(plantillas) ? plantillas : [],
        modulos: Array.isArray(modulosData) ? modulosData : []
      });

      const users = (stateData?.users || []).filter(u => {
        const r = String(u.role || '').toLowerCase();
        const isActive = u.active !== false;
        return (r === 'vendedor' || r === 'recepcionista') && isActive;
      });
      setSellers(users);
      setCompanies(stateData?.companies || []);
    } catch (err) {
      console.warn('Error cargando catálogos auxiliares:', err);
    }
  };

  // Filtrado en memoria de filtros avanzados adicionales y ordenamiento por Folio
  const parseFolioNumber = (val, id) => {
    if (val) {
      const digits = String(val).replace(/\D/g, '');
      if (digits) return parseInt(digits, 10);
    }
    if (id) {
      const digits = String(id).replace(/\D/g, '');
      if (digits) return parseInt(digits.slice(-6), 10);
    }
    return 0;
  };

  const reservasFiltradas = useMemo(() => {
    const list = reservas.filter(r => {
      // 0. Filtrado defensivo estricto por fecha de entrada (fecha_check_in) para evitar doble conteo entre meses
      const checkIn = String(r.fecha_check_in || '').trim().slice(0, 10);
      if (filterDesde || filterHasta) {
        if (!checkIn) return false;
        if (filterDesde && checkIn < filterDesde) return false;
        if (filterHasta && checkIn > filterHasta) return false;
      } else if (filterMes) {
        if (!checkIn || !checkIn.startsWith(filterMes)) return false;
      }

      // 1. Filtrado defensivo de Vendedor (por ID o por Nombre del vendedor)
      if (filterVendedor) {
        const selectedSeller = sellers.find(s => String(s.id) === String(filterVendedor));
        const sellerName = selectedSeller ? selectedSeller.name : '';
        const matchId = String(r.id_vendedor || '').trim() === String(filterVendedor).trim();
        const matchName = sellerName && String(r.vendedor_nombre || '').toLowerCase().includes(sellerName.toLowerCase());
        const matchDirect = String(r.vendedor_nombre || '').toLowerCase().includes(String(filterVendedor).toLowerCase());
        if (!matchId && !matchName && !matchDirect) return false;
      }

      // 2. Filtrado defensivo de Tipo de Habitación
      if (filterTipoHab && (String(r.id_tipo_habitacion) !== String(filterTipoHab) && String(r.tipo_habitacion_nombre) !== String(filterTipoHab))) {
        return false;
      }

      // 3. Filtrado defensivo de Estado
      if (filterEstado && String(r.estado || '').toLowerCase() !== String(filterEstado).toLowerCase()) {
        return false;
      }

      // 4. Filtro por módulo
      if (filterModulo && (r.modulo !== filterModulo)) return false;

      // 5. Filtro por forma de pago
      if (filterFormaPago && (r.id_forma_pago !== filterFormaPago && r.forma_pago_nombre !== filterFormaPago)) return false;

      // 6. Filtro por empresa
      if (filterEmpresa) {
        if (filterEmpresa === 'particular' && r.empresa_nombre) return false;
        if (filterEmpresa !== 'particular' && r.id_empresa !== filterEmpresa && r.empresa_nombre !== filterEmpresa) return false;
      }

      // 7. Filtro por segmento / tipo cliente
      if (filterSegmento && (r.id_tipo_cliente !== filterSegmento && r.tipo_cliente_nombre !== filterSegmento)) return false;

      // 8. Búsqueda libre
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchSearch = String(r.nombre_huesped || '').toLowerCase().includes(q) ||
          String(r.no_folio || '').toLowerCase().includes(q) ||
          String(r.telefono || '').toLowerCase().includes(q) ||
          String(r.correo || '').toLowerCase().includes(q) ||
          String(r.empresa_nombre || '').toLowerCase().includes(q);
        if (!matchSearch) return false;
      }

      return true;
    });

    // Ordenar por No. Folio de mayor a menor (descendente)
    return list.sort((a, b) => {
      const numA = parseFolioNumber(a.no_folio, a.id);
      const numB = parseFolioNumber(b.no_folio, b.id);
      if (numA !== numB) return numB - numA;
      return String(b.no_folio || b.id || '').localeCompare(String(a.no_folio || a.id || ''), undefined, { numeric: true });
    });
  }, [reservas, sellers, filterMes, filterDesde, filterHasta, filterVendedor, filterTipoHab, filterEstado, filterModulo, filterFormaPago, filterEmpresa, filterSegmento, searchQuery]);

  // Métricas dinámicas calculadas sobre las reservas visibles/filtradas (KPIs reactivos al vendedor)
  const displayMetricas = useMemo(() => {
    let totalNoches = 0;
    let totalHabitaciones = 0;
    let totalMonto = 0;
    reservasFiltradas.forEach(r => {
      totalNoches += Number(r.noches || 0);
      totalHabitaciones += Number(r.cantidad_habitaciones || 0);
      if (String(r.estado || '').toLowerCase() !== 'cancelada') {
        totalMonto += Number(r.monto_total || 0);
      }
    });
    return {
      totalReservas: reservasFiltradas.length,
      totalNoches,
      totalHabitaciones,
      totalMonto
    };
  }, [reservasFiltradas]);

  // Contadores de estado para leyenda superior
  const estadoStats = useMemo(() => {
    let confirmadas = 0;
    let enCasa = 0;
    let completadas = 0;
    reservasFiltradas.forEach(r => {
      const st = String(r.estado || 'Confirmada').toLowerCase();
      if (st.includes('confirmada')) confirmadas++;
      else if (st.includes('casa') || st.includes('check-in')) enCasa++;
      else if (st.includes('completada') || st.includes('check-out')) completadas++;
    });
    return { confirmadas, enCasa, completadas };
  }, [reservasFiltradas]);

  // Paginación
  const totalItems = reservasFiltradas.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const paginatedReservas = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return reservasFiltradas.slice(start, start + pageSize);
  }, [reservasFiltradas, currentPage, pageSize]);

  // Huéspedes frecuentes (Directorio VIP)
  const huespedesFrecuentesCount = useMemo(() => {
    const guestMap = new Map();
    reservas.forEach(r => {
      const key = (r.telefono || r.correo || r.nombre_huesped || '').trim().toLowerCase();
      if (key) guestMap.set(key, (guestMap.get(key) || 0) + 1);
    });
    let count = 0;
    guestMap.forEach(times => {
      if (times > 1) count++;
    });
    return count;
  }, [reservas]);

  // Suites vendidas
  const suitesCount = useMemo(() => {
    return reservas.filter(r => String(r.tipo_habitacion_nombre || '').toLowerCase().includes('suite')).length;
  }, [reservas]);

  // Cálculos de Tasa de Ocupación (Capacidad estándar: 24 habitaciones)
  const metricasAvanzadas = useMemo(() => {
    let diasEnMes = 30;
    if (filterMes) {
      const [y, m] = filterMes.split('-').map(Number);
      if (y && m) diasEnMes = new Date(y, m, 0).getDate();
    }
    const capacidadInstaladaTotal = 24 * diasEnMes;
    const nochesVendidas = Number(displayMetricas.totalNoches || 0);
    const tasaOcupacion = Math.min(100, (nochesVendidas / Math.max(1, capacidadInstaladaTotal)) * 100);
    const adr = nochesVendidas > 0 ? Number(displayMetricas.totalMonto || 0) / nochesVendidas : 0;
    const metaMonto = 50000;
    const porcentajeMeta = Math.min(100, Math.round((Number(displayMetricas.totalMonto || 0) / metaMonto) * 100));

    return {
      tasaOcupacion: tasaOcupacion.toFixed(1),
      adr: adr.toFixed(2),
      porcentajeMeta: Math.max(12, porcentajeMeta)
    };
  }, [displayMetricas, filterMes]);

  // Contador de filtros avanzados activos
  const activeAdvancedFiltersCount = useMemo(() => {
    let cnt = 0;
    if (filterDesde) cnt++;
    if (filterHasta) cnt++;
    if (filterModulo) cnt++;
    if (filterFormaPago) cnt++;
    if (filterEmpresa) cnt++;
    if (filterSegmento) cnt++;
    return cnt;
  }, [filterDesde, filterHasta, filterModulo, filterFormaPago, filterEmpresa, filterSegmento]);

  // Manejo de Modales
  const handleOpenCreate = () => {
    setEditingReserva(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (reserva) => {
    setEditingReserva(reserva);
    setIsModalOpen(true);
  };

  const isSavingReservaRef = useRef(false);

  const handleSaveReserva = async (formData) => {
    if (isSavingReservaRef.current) return;
    isSavingReservaRef.current = true;
    try {
      if (editingReserva?.id) {
        await updateHabitacionApi(editingReserva.id, formData);
        toast.success('Reserva actualizada exitosamente ✓');
      } else {
        await createHabitacionApi(formData);
        toast.success('Reserva de habitación registrada exitosamente ✓');
      }
      setIsModalOpen(false);
      await fetchReservas();
    } catch (err) {
      console.error('Error guardando reserva:', err);
      toast.error('Error al guardar reserva: ' + (err.message || ''));
      throw err;
    } finally {
      isSavingReservaRef.current = false;
    }
  };

  const handleOpenCancelModal = (reserva) => {
    setCancelModal({
      isOpen: true,
      reserva,
      loading: false
    });
  };

  const handleCloseCancelModal = () => {
    if (cancelModal.loading) return;
    setCancelModal({ isOpen: false, reserva: null, loading: false });
  };

  const handleConfirmCancelReserva = async (isHard = false) => {
    if (!cancelModal.reserva) return;
    setCancelModal(prev => ({ ...prev, loading: true, loadingHard: isHard }));
    try {
      await deleteHabitacionApi(cancelModal.reserva.id, { hard: isHard });
      toast.success(isHard ? 'Reserva eliminada permanentemente ✓' : 'Reserva cancelada exitosamente ✓');
      handleCloseCancelModal();
      await fetchReservas();
    } catch (err) {
      console.error('Error al procesar reserva:', err);
      toast.error('Error al procesar reserva: ' + (err.message || ''));
      setCancelModal(prev => ({ ...prev, loading: false, loadingHard: false }));
    }
  };

  const handleOpenContact = (reserva, med) => {
    setContactReserva(reserva);
    setContactMedium(med);
    setIsContactOpen(true);
  };


  const handleExportExcel = () => exportHabitacionesToExcel({ reservasFiltradas, filterMes });

  // Formato de nombre de mes para paginador
  const nombreMesAno = useMemo(() => {
    if (!filterMes) return 'período actual';
    const [y, m] = filterMes.split('-').map(Number);
    const date = new Date(y, m - 1, 1);
    return date.toLocaleString('es-GT', { month: 'long', year: 'numeric' });
  }, [filterMes]);

  return (
    <div className="hab-container">
      {/* ─────────────────────────────────────────────────────────────
          1. Header Institucional con Estado En Vivo
          ───────────────────────────────────────────────────────────── */}
      <div className="hab-header">
        <div className="hab-brand-box">
          <div className="hab-brand-icon">
            <Bed size={26} strokeWidth={2.4} />
          </div>
          <div className="hab-brand-info">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h1 className="hab-brand-title">Registro comercial y financiero de hospedaje</h1>
              <span className="hab-sync-badge" title="Sincronización en tiempo real con Socket.IO">
                <span className="hab-sync-dot" />
                <span>{isLiveConnected ? 'En Vivo · Sincronizado' : 'Conectado a Socket'}</span>
              </span>
            </div>
            <p className="hab-brand-sub">
              Check-in, tarifas en tiempo real y seguimiento detallado de huéspedes e ingresos diarios.
            </p>
          </div>
        </div>

        <div className="hab-header-right">
          <div className="hab-last-update">
            <Clock size={13} strokeWidth={2.2} />
            <span>Última actualización: {lastSyncTime}</span>
          </div>

          <div className="hab-header-actions">
            <button
              type="button"
              className="hab-btn-campana"
              onClick={() => setIsCampanaModalOpen(true)}
              title="Lanzar ofertas y promociones segmentadas por sector a clientes y empresas"
              style={{
                background: 'linear-gradient(135deg, #7c3aed 0%, #6366f1 100%)',
                backgroundColor: '#7c3aed',
                color: '#ffffff',
                border: '1px solid #6d28d9',
                boxShadow: '0 3px 12px rgba(124, 58, 237, 0.32)'
              }}
            >
              <Megaphone size={16} strokeWidth={2.4} />
              <span className="hab-btn-label-desktop">Lanzar Promoción</span>
              <span className="hab-btn-label-mobile">Promoción</span>
            </button>

            <button
              type="button"
              className="hab-btn-excel"
              onClick={handleExportExcel}
              title="Exportar listado a hoja de cálculo Excel"
              style={{
                background: 'linear-gradient(135deg, #107c41 0%, #059669 100%)',
                backgroundColor: '#107c41',
                color: '#ffffff',
                border: '1px solid #0f723c',
                boxShadow: '0 3px 10px rgba(16, 124, 65, 0.3)'
              }}
            >
              <FileSpreadsheet size={16} strokeWidth={2.4} />
              <span>Exportar a Excel</span>
            </button>

            <button
              type="button"
              className="hab-btn-primary"
              onClick={handleOpenCreate}
              title="Registrar una nueva reserva de habitación"
              style={{
                background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                backgroundColor: '#0284c7',
                color: '#ffffff',
                border: '1px solid #0284c7',
                boxShadow: '0 3px 12px rgba(2, 132, 199, 0.35)'
              }}
            >
              <Plus size={16} strokeWidth={2.6} />
              <span className="hab-btn-label-desktop">Nueva Reserva de Habitación</span>
              <span className="hab-btn-label-mobile">Nueva Reserva</span>
            </button>
          </div>
        </div>
      </div>


      <HabitacionesKpiGrid
        displayMetricas={displayMetricas}
        metricasAvanzadas={metricasAvanzadas}
        suitesCount={suitesCount}
        huespedesFrecuentesCount={huespedesFrecuentesCount}
      />

      {/* ─────────────────────────────────────────────────────────────
          3. Barra de Filtros y Búsqueda (Sin Botón Restablecer)
          ───────────────────────────────────────────────────────────── */}
      <div className="hab-filters-container">
        <div className="hab-filters-shelf">
          {/* Período */}
          <div className="hab-filter-item">
            <label className="hab-filter-label">Período de Análisis</label>
            <div className="hab-month-picker-wrap">
              <Calendar size={15} color="#059669" strokeWidth={2.4} style={{ flexShrink: 0 }} />
              <span className="hab-month-picker-text">
                {nombreMesAno.charAt(0).toUpperCase() + nombreMesAno.slice(1)}
              </span>
              <ChevronDown size={14} color="#64748b" style={{ marginLeft: 'auto', flexShrink: 0 }} />
              <input
                type="month"
                className="hab-month-native-input"
                value={filterMes}
                onChange={e => setFilterMes(e.target.value)}
                title="Seleccionar mes y año"
              />
            </div>
          </div>

          {/* Vendedor */}
          <div className="hab-filter-item">
            <label className="hab-filter-label">Vendedor</label>
            <BentoSelect
              value={filterVendedor}
              onChange={val => setFilterVendedor(val)}
              options={sellers.map(s => ({
                value: String(s.id),
                label: s.fullName || s.name || s.nombre || 'Vendedor',
                role: s.role || s.rol || 'vendedor',
                sublabel: s.email || '',
                active: s.active !== false
              }))}
              placeholder="Todos los Vendedores"
              allSublabel="Todo el personal y vendedores"
              searchPlaceholder="Buscar vendedor activo..."
              headerTitle="VENDEDORES ACTIVOS"
              kind="user"
              minWidth={200}
              footerText="Usuarios con acceso comercial y operativo"
            />
          </div>

          {/* Tipo de Habitación */}
          <div className="hab-filter-item">
            <label className="hab-filter-label">Tipo de Habitación</label>
            <BentoSelect
              value={filterTipoHab}
              onChange={val => setFilterTipoHab(val)}
              options={(catalogos.tiposHabitacion || []).map(th => ({
                value: String(th.id),
                label: th.nombre || 'Habitación',
                badge: th.capacidad ? `${th.capacidad} pax` : (th.codigo || 'Habitación'),
                sublabel: th.descripcion || ''
              }))}
              placeholder="Todos los Tipos"
              allSublabel="Todas las categorías de habitación"
              searchPlaceholder="Buscar tipo de habitación..."
              headerTitle="TIPOS DE HABITACIÓN"
              kind="room"
              minWidth={210}
              footerText="Catálogo activo del hotel"
            />
          </div>

          {/* Estado de Reserva */}
          <div className="hab-filter-item">
            <label className="hab-filter-label">Estado de Reserva</label>
            <BentoSelect
              value={filterEstado}
              onChange={val => setFilterEstado(val)}
              options={[
                { value: 'Confirmada', label: 'Confirmada', color: '#10b981' },
                { value: 'En Casa', label: 'En Casa (Check-in)', color: '#06b6d4' },
                { value: 'Completada', label: 'Completada (Check-out)', color: '#8b5cf6' },
                { value: 'Pendiente', label: 'Pendiente', color: '#f59e0b' },
                { value: 'Cancelada', label: 'Cancelada', color: '#ef4444' }
              ]}
              placeholder="Todos los Estados"
              allSublabel="Cualquier estado operativo"
              searchPlaceholder="Buscar estado..."
              headerTitle="ESTADOS DE RESERVA"
              kind="status"
              minWidth={190}
              footerText="Filtrado en tiempo real"
            />
          </div>

          {/* Botón Filtros Avanzados */}
          <div className="hab-filter-item" style={{ alignSelf: 'flex-end', display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="hab-btn-filter-trigger"
              onClick={() => setIsFilterModalOpen(true)}
              title="Abrir filtros avanzados"
            >
              <SlidersHorizontal size={14} strokeWidth={2.4} />
              <span>Filtros</span>
              {activeAdvancedFiltersCount > 0 && (
                <span style={{
                  background: '#059669',
                  color: '#ffffff',
                  fontSize: 10,
                  fontWeight: 800,
                  borderRadius: '50%',
                  width: 17,
                  height: 17,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginLeft: 2
                }}>
                  {activeAdvancedFiltersCount}
                </span>
              )}
            </button>

            {(Boolean(filterVendedor) || Boolean(filterTipoHab) || Boolean(filterEstado) || activeAdvancedFiltersCount > 0 || Boolean(searchQuery)) && (
              <button
                type="button"
                className="hab-btn-filter-trigger"
                onClick={() => {
                  setFilterVendedor('');
                  setFilterTipoHab('');
                  setFilterEstado('');
                  setFilterDesde('');
                  setFilterHasta('');
                  setFilterModulo('');
                  setFilterFormaPago('');
                  setFilterEmpresa('');
                  setFilterSegmento('');
                  setSearchQuery('');
                }}
                style={{
                  background: '#fff1f2',
                  color: '#e11d48',
                  borderColor: '#fecdd3'
                }}
                title="Limpiar todos los filtros"
              >
                <RotateCcw size={14} strokeWidth={2.4} />
                <span>Limpiar</span>
              </button>
            )}
          </div>
        </div>

        {/* Buscador de Ancho Completo */}
        <div className="hab-search-wrap" style={{ width: '100%' }}>
          <input
            type="text"
            className="hab-input hab-search-input"
            placeholder="Buscar por huésped, folio, empresa o teléfono..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            style={{
              backgroundColor: '#ffffff',
              color: '#0f172a',
              paddingLeft: 46,
              height: 40,
              fontSize: 13
            }}
          />
          <span className="hab-search-icon" style={{ left: 16 }}>
            <Search size={16} strokeWidth={2.4} />
          </span>
          {searchQuery && (
            <button
              type="button"
              className="hab-search-clear"
              onClick={() => setSearchQuery('')}
              title="Limpiar búsqueda"
            >
              <X size={14} strokeWidth={2.4} />
            </button>
          )}
        </div>
      </div>

      <HabitacionesTableAndMobileList
        reservasFiltradas={reservasFiltradas}
        estadoStats={estadoStats}
        loading={loading}
        paginatedReservas={paginatedReservas}
        reservas={reservas}
        handleOpenContact={handleOpenContact}
        handleOpenEdit={handleOpenEdit}
        handleOpenCancelModal={handleOpenCancelModal}
        totalItems={totalItems}
        currentPage={currentPage}
        pageSize={pageSize}
        nombreMesAno={nombreMesAno}
        setPageSize={setPageSize}
        setCurrentPage={setCurrentPage}
        totalPages={totalPages}
      />

      {/* ─────────────────────────────────────────────────────────────
          7. Modales de Reserva, Contacto y Cancelación
          ───────────────────────────────────────────────────────────── */}
      {/* Modal de Registro / Edición */}
      <HabitacionModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        initialData={editingReserva}
        onSave={handleSaveReserva}
        catalogos={catalogos}
        sellers={sellers}
        companies={companies}
      />

      {/* Modal de Contacto WhatsApp / Correo */}
      <HabitacionContactModal
        isOpen={isContactOpen}
        onClose={() => setIsContactOpen(false)}
        reserva={contactReserva}
        initialMedium={contactMedium}
        plantillas={catalogos.plantillas}
        onContactSent={fetchReservas}
      />

      {/* Modal de Campaña Promocional por Segmento */}
      <HabitacionCampanaModal
        isOpen={isCampanaModalOpen}
        onClose={() => setIsCampanaModalOpen(false)}
        catalogos={catalogos}
        onCampanaFinalizada={fetchReservas}
      />

      <HabitacionesModals
        isFilterModalOpen={isFilterModalOpen}
        setIsFilterModalOpen={setIsFilterModalOpen}
        filterDesde={filterDesde}
        setFilterDesde={setFilterDesde}
        filterHasta={filterHasta}
        setFilterHasta={setFilterHasta}
        filterModulo={filterModulo}
        setFilterModulo={setFilterModulo}
        catalogos={catalogos}
        filterFormaPago={filterFormaPago}
        setFilterFormaPago={setFilterFormaPago}
        filterEmpresa={filterEmpresa}
        setFilterEmpresa={setFilterEmpresa}
        companies={companies}
        filterSegmento={filterSegmento}
        setFilterSegmento={setFilterSegmento}
        cancelModal={cancelModal}
        handleCloseCancelModal={handleCloseCancelModal}
        handleConfirmCancelReserva={handleConfirmCancelReserva}
      />
    </div>
  );
}
