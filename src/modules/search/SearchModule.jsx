import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import { Filter, Search, Download, Printer, Plus, LayoutList, Table } from 'lucide-react';
import { STATUS_META } from '../calendar/constants';
import './search.css';
import { ALL_STATUS_KEYS, readSetFromSession, writeSetToSession } from './components/searchUtils';
import { exportSearchExcel } from './components/searchExport';
import SearchDataGridBody from './components/SearchDataGridBody';
import SearchColumnFilterPopover from './components/SearchColumnFilterPopover';

export default function SearchModule() {
  const navigate = useNavigate();
  const outlet = useOutletContext() || {};
  const { events = [], users = [], salones = [] } = outlet;

  // Responsividad móvil
  const [isMobileView, setIsMobileView] = useState(() => (typeof window !== 'undefined' ? window.innerWidth <= 768 : false));
  const [mobileViewMode, setMobileViewMode] = useState('cards'); // 'cards' | 'table'

  useEffect(() => {
    const handleResize = () => setIsMobileView(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // ── 1. Filtros Principales (Data Grid) ──
  const [query, setQuery] = useState(() => sessionStorage.getItem('search_query') || '');
  const [yearFilter, setYearFilter] = useState(() => sessionStorage.getItem('search_year_val') || 'all');
  const [statusFilter, setStatusFilter] = useState(() => readSetFromSession('search_status'));
  const [salonFilter, setSalonFilter] = useState(() => sessionStorage.getItem('search_salon_val') || 'all');
  const [userFilter, setUserFilter] = useState(() => sessionStorage.getItem('search_user_val') || 'all');
  const [dateFrom, setDateFrom] = useState(() => sessionStorage.getItem('search_date_from') || '');
  const [dateTo, setDateTo] = useState(() => sessionStorage.getItem('search_date_to') || '');

  // Filtros específicos por columna
  const [colFilterDoc, setColFilterDoc] = useState('');
  const [colFilterEvent, setColFilterEvent] = useState('');
  const [colFilterClient, setColFilterClient] = useState('');
  const [colFilterMinTotal, setColFilterMinTotal] = useState('');
  const [colFilterMaxTotal, setColFilterMaxTotal] = useState('');

  // ── 2. Popover de Filtro por Columna ──
  // 'doc' | 'event' | 'client' | 'user' | 'salon' | 'date' | 'total' | 'status' | null
  const [openColumnFilter, setOpenColumnFilter] = useState(null);
  const [tempStatusFilter, setTempStatusFilter] = useState(() => new Set(statusFilter));
  const [tempUserFilter, setTempUserFilter] = useState(userFilter);
  const [tempSalonFilter, setTempSalonFilter] = useState(salonFilter);
  const [tempDateFrom, setTempDateFrom] = useState(dateFrom);
  const [tempDateTo, setTempDateTo] = useState(dateTo);
  const [tempDocQuery, setTempDocQuery] = useState(colFilterDoc);
  const [tempEventQuery, setTempEventQuery] = useState(colFilterEvent);
  const [tempClientQuery, setTempClientQuery] = useState(colFilterClient);
  const [tempMinTotal, setTempMinTotal] = useState(colFilterMinTotal);
  const [tempMaxTotal, setTempMaxTotal] = useState(colFilterMaxTotal);

  const columnFilterPopRef = useRef(null);
  const popoverAnchorRef = useRef(null);
  const [popoverCoords, setPopoverCoords] = useState(null);
  const searchInputRef = useRef(null);

  // ── 3. Ordenación Dinámica por Columna ──
  // sortField: 'doc' | 'event' | 'client' | 'user' | 'salon' | 'date' | 'total' | 'status' | null
  const [sortField, setSortField] = useState('date');
  const [sortDirection, setSortDirection] = useState('desc'); // 'asc' | 'desc'

  // ── 4. Paginación ──
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [gotoPageInput, setGotoPageInput] = useState('');

  // ── 5. Menú de Acciones por Fila ──
  const [activeActionMenu, setActiveActionMenu] = useState(null);
  const actionMenuRef = useRef(null);

  // Atajo Ctrl+K / Cmd+K y tecla Escape
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
      if (e.key === 'Escape') {
        setOpenColumnFilter(null);
        setActiveActionMenu(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Cerrar popover y menú de acciones al hacer clic fuera
  useEffect(() => {
    const handleDocClick = (e) => {
      if (columnFilterPopRef.current && !columnFilterPopRef.current.contains(e.target)) {
        if (!e.target.closest('.datagrid-th-btn')) {
          setOpenColumnFilter(null);
          setPopoverCoords(null);
          popoverAnchorRef.current = null;
        }
      }
      if (actionMenuRef.current && !actionMenuRef.current.contains(e.target)) {
        if (!e.target.closest('.datagrid-action-btn') && !e.target.closest('.search-mcard-btn-more')) {
          setActiveActionMenu(null);
        }
      }
    };
    document.addEventListener('mousedown', handleDocClick);
    return () => document.removeEventListener('mousedown', handleDocClick);
  }, []);

  // Persistir filtros principales en sessionStorage
  useEffect(() => {
    if (query) sessionStorage.setItem('search_query', query);
    else sessionStorage.removeItem('search_query');

    if (yearFilter && yearFilter !== 'all') sessionStorage.setItem('search_year_val', yearFilter);
    else sessionStorage.removeItem('search_year_val');

    writeSetToSession('search_status', statusFilter);

    if (salonFilter && salonFilter !== 'all') sessionStorage.setItem('search_salon_val', salonFilter);
    else sessionStorage.removeItem('search_salon_val');

    if (userFilter && userFilter !== 'all') sessionStorage.setItem('search_user_val', userFilter);
    else sessionStorage.removeItem('search_user_val');

    if (dateFrom) sessionStorage.setItem('search_date_from', dateFrom);
    else sessionStorage.removeItem('search_date_from');

    if (dateTo) sessionStorage.setItem('search_date_to', dateTo);
    else sessionStorage.removeItem('search_date_to');
  }, [query, yearFilter, statusFilter, salonFilter, userFilter, dateFrom, dateTo]);

  // Años disponibles calculados
  const availableYears = useMemo(() => {
    const years = new Set();
    const currentYear = new Date().getFullYear();
    years.add(String(currentYear));
    events.forEach(ev => {
      const rawDate = ev._dateStart || ev.start || ev.date;
      if (rawDate && typeof rawDate === 'string') {
        const y = rawDate.slice(0, 4);
        if (/^\d{4}$/.test(y)) years.add(y);
      }
    });
    return Array.from(years).sort((a, b) => Number(b) - Number(a));
  }, [events]);

  // Procesar y consolidar eventos por reserva completa (evitando duplicar días o slots de la misma reserva)
  const processedEvents = useMemo(() => {
    if (!events || !events.length) return [];

    const getReservationKey = (ev) => {
      if (!ev) return '';
      const gId = String(ev.groupId || ev.id_grupo || ev.idGroup || '').trim();
      if (gId) return `group_${gId}`;

      const qCode = String(ev.quote?.code || '').trim();
      if (qCode) return `quote_${qCode}`;

      const pId = String(ev.parent_id || ev.parentId || '').trim();
      if (pId) return `event_${pId}`;

      return `event_${ev.id}`;
    };

    const extractEventDate = (e) => {
      if (!e) return '';
      const raw = e.start || e.date || e.eventDateStart || e.FechaEvento || '';
      if (typeof raw === 'string' && raw.length >= 10) {
        return raw.slice(0, 10);
      }
      return '';
    };

    const extractEventEndDate = (e) => {
      if (!e) return '';
      const raw = e.end || e.endDate || e.eventDateEnd || e.FechaSalida || e.date || e.start || '';
      if (typeof raw === 'string' && raw.length >= 10) {
        return raw.slice(0, 10);
      }
      return '';
    };

    // Agrupar todos los eventos que pertenecen a la misma reserva
    const groups = new Map();
    events.forEach(ev => {
      const key = getReservationKey(ev);
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key).push(ev);
    });

    const consolidated = [];

    groups.forEach((seriesEvents) => {
      // Ordenar cronológicamente
      seriesEvents.sort((a, b) => {
        const dA = extractEventDate(a);
        const dB = extractEventDate(b);
        if (dA !== dB) return dA.localeCompare(dB);
        return String(a.startTime || '').localeCompare(String(b.startTime || ''));
      });

      // Evento canónico o principal
      const primaryEvent = seriesEvents.find(e => e.isPrincipal || e.is_principal)
        || seriesEvents.find(e => e.quote && (e.quote.code || e.quote.total))
        || seriesEvents[0];

      // Fechas y cálculo de jornadas
      const dateSet = new Set();
      let minDate = '';
      let maxDate = '';

      seriesEvents.forEach(e => {
        const dStart = extractEventDate(e);
        const dEnd = extractEventEndDate(e) || dStart;
        if (dStart) {
          dateSet.add(dStart);
          if (!minDate || dStart < minDate) minDate = dStart;
          if (!maxDate || dStart > maxDate) maxDate = dStart;
        }
        if (dEnd) {
          dateSet.add(dEnd);
          if (!minDate || dEnd < minDate) minDate = dEnd;
          if (!maxDate || dEnd > maxDate) maxDate = dEnd;
        }
      });

      const jornadas = Math.max(1, dateSet.size);

      // Salones únicos utilizados en la serie
      const salonSet = new Set();
      seriesEvents.forEach(e => {
        if (Array.isArray(e.salones)) {
          e.salones.forEach(s => {
            if (s && String(s).trim()) salonSet.add(String(s).trim());
          });
        }
        if (e.salon && String(e.salon).trim()) {
          salonSet.add(String(e.salon).trim());
        }
      });
      const uniqueSalones = Array.from(salonSet);
      const explicitMain = String(primaryEvent.mainSalon || primaryEvent.salon || '').trim();
      const mainSalon = explicitMain || uniqueSalones[0] || 'Según Disponibilidad';
      const additionalSalons = uniqueSalones.filter(s => s !== mainSalon);

      // Cotización y Monto canónico
      const hasQuoteData = (q) => q && (q.total || q.code || q.currency);
      const quote = (hasQuoteData(primaryEvent.quote) ? primaryEvent.quote : null)
        || seriesEvents.find(e => hasQuoteData(e.quote))?.quote
        || primaryEvent.quote
        || seriesEvents.find(e => e.quote)?.quote
        || {};
      const totalNum = typeof quote.total === 'number'
        ? quote.total
        : Number(String(quote.total || '0').replace(/[^0-9.-]+/g, '')) || 0;

      // Horarios canónicos
      const startTime = primaryEvent.startTime || seriesEvents[0]?.startTime || '00:00';
      const endTime = primaryEvent.endTime || seriesEvents[seriesEvents.length - 1]?.endTime || '00:00';

      consolidated.push({
        ...primaryEvent,
        _subEvents: seriesEvents,
        _salonList: uniqueSalones.length ? uniqueSalones : [mainSalon],
        salon: mainSalon,
        _additionalSalonsCount: additionalSalons.length,
        _additionalSalonsList: additionalSalons,
        _dateStart: minDate || extractEventDate(primaryEvent),
        _dateEnd: maxDate || extractEventEndDate(primaryEvent) || minDate,
        _jornadas: jornadas,
        startTime,
        endTime,
        quote,
        _totalNum: totalNum
      });
    });

    return consolidated;
  }, [events]);

  // Conteo de eventos por estado
  const statusCounts = useMemo(() => {
    const counts = {};
    ALL_STATUS_KEYS.forEach(k => { counts[k] = 0; });
    processedEvents.forEach(ev => {
      if (counts[ev.status] !== undefined) counts[ev.status]++;
    });
    return counts;
  }, [processedEvents]);

  // Vendedores disponibles (Solo activos)
  const sellerUsers = useMemo(() => {
    return (users || []).filter(u => {
      const r = String(u.role || '').toLowerCase();
      const isActive = u.active !== false;
      return r === 'vendedor' && isActive;
    });
  }, [users]);

  // ── Filtrado Completo del Data Grid ──
  const filteredEvents = useMemo(() => {
    const qLower = query.trim().toLowerCase();

    return processedEvents.filter(ev => {
      const assignedUser = users?.find(u => String(u.id) === String(ev.userId));
      const docCode = ev.quote?.code || ev.id || '';
      const totalNum = typeof ev.quote?.total === 'number'
        ? ev.quote.total
        : Number(String(ev.quote?.total || '0').replace(/[^0-9.-]+/g, '')) || 0;

      // 1. Buscador General por palabra clave
      if (qLower) {
        const matchesQuery =
          String(ev.name || '').toLowerCase().includes(qLower) ||
          String(ev.clientName || '').toLowerCase().includes(qLower) ||
          String(ev.salon || '').toLowerCase().includes(qLower) ||
          String(ev._salonList?.join(' ') || '').toLowerCase().includes(qLower) ||
          String(docCode).toLowerCase().includes(qLower) ||
          String(ev.folio || '').toLowerCase().includes(qLower) ||
          String(assignedUser?.fullName || assignedUser?.name || '').toLowerCase().includes(qLower) ||
          String(ev.clientPhone || '').toLowerCase().includes(qLower);

        if (!matchesQuery) return false;
      }

      // 2. Filtro de Año
      if (yearFilter !== 'all') {
        const startYear = ev._dateStart ? ev._dateStart.slice(0, 4) : '';
        const endYear = ev._dateEnd ? ev._dateEnd.slice(0, 4) : '';
        if (startYear !== yearFilter && endYear !== yearFilter) return false;
      }

      // 3. Filtro de Estados
      if (statusFilter.size > 0 && !statusFilter.has(ev.status)) {
        return false;
      }

      // 4. Filtro de Salón
      if (salonFilter !== 'all') {
        const inSalon = ev._salonList?.includes(salonFilter) || ev.salon === salonFilter;
        if (!inSalon) return false;
      }

      // 5. Filtro de Vendedor
      if (userFilter !== 'all' && String(ev.userId) !== String(userFilter)) {
        return false;
      }

      // 6. Rango de Fechas
      if (dateFrom && ev._dateEnd && ev._dateEnd < dateFrom) return false;
      if (dateTo && ev._dateStart && ev._dateStart > dateTo) return false;

      // 7. Filtros específicos por columna
      if (colFilterDoc.trim() && !String(docCode).toLowerCase().includes(colFilterDoc.trim().toLowerCase())) {
        return false;
      }
      if (colFilterEvent.trim() && !String(ev.name || '').toLowerCase().includes(colFilterEvent.trim().toLowerCase())) {
        return false;
      }
      if (colFilterClient.trim() && !String(ev.clientName || '').toLowerCase().includes(colFilterClient.trim().toLowerCase())) {
        return false;
      }
      if (colFilterMinTotal !== '' && totalNum < Number(colFilterMinTotal)) {
        return false;
      }
      if (colFilterMaxTotal !== '' && totalNum > Number(colFilterMaxTotal)) {
        return false;
      }

      return true;
    });
  }, [
    processedEvents,
    query,
    yearFilter,
    statusFilter,
    salonFilter,
    userFilter,
    dateFrom,
    dateTo,
    colFilterDoc,
    colFilterEvent,
    colFilterClient,
    colFilterMinTotal,
    colFilterMaxTotal,
    users
  ]);

  // ── Ordenación Dinámica por Columna ──
  const sortedEvents = useMemo(() => {
    if (!sortField) return filteredEvents;

    return [...filteredEvents].sort((a, b) => {
      let valA = '';
      let valB = '';

      if (sortField === 'doc') {
        valA = String(a.quote?.code || a.id || '').toLowerCase();
        valB = String(b.quote?.code || b.id || '').toLowerCase();
      } else if (sortField === 'event') {
        valA = String(a.name || '').toLowerCase();
        valB = String(b.name || '').toLowerCase();
      } else if (sortField === 'client') {
        valA = String(a.clientName || '').toLowerCase();
        valB = String(b.clientName || '').toLowerCase();
      } else if (sortField === 'user') {
        const uA = users?.find(u => String(u.id) === String(a.userId));
        const uB = users?.find(u => String(u.id) === String(b.userId));
        valA = String(uA?.fullName || uA?.name || '').toLowerCase();
        valB = String(uB?.fullName || uB?.name || '').toLowerCase();
      } else if (sortField === 'salon') {
        valA = String(a._salonList?.join(', ') || a.salon || '').toLowerCase();
        valB = String(b._salonList?.join(', ') || b.salon || '').toLowerCase();
      } else if (sortField === 'date') {
        valA = a._dateStart || '';
        valB = b._dateStart || '';
      } else if (sortField === 'total') {
        const numA = typeof a.quote?.total === 'number' ? a.quote.total : Number(String(a.quote?.total || '0').replace(/[^0-9.-]+/g, '')) || 0;
        const numB = typeof b.quote?.total === 'number' ? b.quote.total : Number(String(b.quote?.total || '0').replace(/[^0-9.-]+/g, '')) || 0;
        return sortDirection === 'asc' ? numA - numB : numB - numA;
      } else if (sortField === 'status') {
        valA = String(a.status || '').toLowerCase();
        valB = String(b.status || '').toLowerCase();
      }

      if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
      if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
  }, [filteredEvents, sortField, sortDirection, users]);

  // Paginación
  const totalItems = sortedEvents.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const validCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedEvents = useMemo(() => {
    const start = (validCurrentPage - 1) * pageSize;
    return sortedEvents.slice(start, start + pageSize);
  }, [sortedEvents, validCurrentPage, pageSize]);

  // Alternar ordenamiento por columna
  const handleToggleSort = (field) => {
    if (sortField === field) {
      setSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection(field === 'date' || field === 'total' ? 'desc' : 'asc');
    }
    setCurrentPage(1);
  };

  // Limpiar absolutamente todos los filtros
  const clearAllFilters = useCallback(() => {
    setQuery('');
    setYearFilter('all');
    setStatusFilter(new Set());
    setSalonFilter('all');
    setUserFilter('all');
    setDateFrom('');
    setDateTo('');
    setColFilterDoc('');
    setColFilterEvent('');
    setColFilterClient('');
    setColFilterMinTotal('');
    setColFilterMaxTotal('');
    setCurrentPage(1);
    setOpenColumnFilter(null);
  }, []);

  // Verificar si hay filtros activos
  const hasActiveFilters = Boolean(
    query ||
    yearFilter !== 'all' ||
    statusFilter.size > 0 ||
    salonFilter !== 'all' ||
    userFilter !== 'all' ||
    dateFrom ||
    dateTo ||
    colFilterDoc ||
    colFilterEvent ||
    colFilterClient ||
    colFilterMinTotal !== '' ||
    colFilterMaxTotal !== ''
  );

  // Calcular posición del popover respecto a la ventana del navegador
  const calculatePopoverCoords = (buttonEl, colKey) => {
    if (!buttonEl) return null;
    const rect = buttonEl.getBoundingClientRect();
    const popoverWidth = colKey === 'status' ? 300 : (colKey === 'user' || colKey === 'salon' ? 290 : 310);

    // Posición horizontal calculada respecto a la ventana (evita desbordes)
    let left = rect.left;
    if (left + popoverWidth > window.innerWidth - 16) {
      left = Math.max(16, rect.right - popoverWidth);
    }
    if (left < 16) left = 16;

    let top = rect.bottom + 6;
    // Si no cabe hacia abajo en la pantalla, abrir hacia arriba
    const estimatedHeight = colKey === 'status' ? 380 : (colKey === 'date' ? 240 : 200);
    if (top + estimatedHeight > window.innerHeight && rect.top > estimatedHeight) {
      top = Math.max(10, rect.top - estimatedHeight - 6);
    }

    return { top, left };
  };

  // Abrir popover de columna inicializando estados temporales
  const handleOpenColFilter = (colKey, e) => {
    if (openColumnFilter === colKey) {
      setOpenColumnFilter(null);
      setPopoverCoords(null);
      popoverAnchorRef.current = null;
      return;
    }

    const buttonEl = e?.currentTarget || null;
    popoverAnchorRef.current = buttonEl;
    if (buttonEl) {
      setPopoverCoords(calculatePopoverCoords(buttonEl, colKey));
    }

    if (colKey === 'status') setTempStatusFilter(new Set(statusFilter));
    if (colKey === 'user') setTempUserFilter(userFilter);
    if (colKey === 'salon') setTempSalonFilter(salonFilter);
    if (colKey === 'date') {
      setTempDateFrom(dateFrom);
      setTempDateTo(dateTo);
    }
    if (colKey === 'doc') setTempDocQuery(colFilterDoc);
    if (colKey === 'event') setTempEventQuery(colFilterEvent);
    if (colKey === 'client') setTempClientQuery(colFilterClient);
    if (colKey === 'total') {
      setTempMinTotal(colFilterMinTotal);
      setTempMaxTotal(colFilterMaxTotal);
    }
    setOpenColumnFilter(colKey);
  };

  // Reposicionar el popover dinámicamente si el usuario hace scroll o cambia de tamaño la pantalla
  useEffect(() => {
    if (!openColumnFilter || !popoverAnchorRef.current) return;
    const handleReposition = () => {
      const coords = calculatePopoverCoords(popoverAnchorRef.current, openColumnFilter);
      if (coords) setPopoverCoords(coords);
    };

    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [openColumnFilter]);

  // Salto rápido a página
  const handleGoToPage = () => {
    const target = parseInt(gotoPageInput, 10);
    if (!isNaN(target) && target >= 1 && target <= totalPages) {
      setCurrentPage(target);
      setGotoPageInput('');
    }
  };

  // Imprimir vista del Data Grid
  const handlePrint = () => {
    window.print();
  };

  // Exportar Excel profesional (.xlsx)
  const handleExportExcel = () => exportSearchExcel({ dateFrom, dateTo, query, salonFilter, sortedEvents, statusFilter, userFilter, users, yearFilter });

  const getStatusColor = (status) => STATUS_META[status]?.color || '#64748b';

  return (
    <div className="search-page-saas">
      <div className="search-saas-container">

        {/* ── 1. COMPONENTE PRINCIPAL DATAGRID ── */}
        <div className="datagrid-wrapper">

          {/* ── TOPBAR SUPERIOR (Fiel a la referencia) ── */}
          <div className="datagrid-topbar">
            <div className="datagrid-topbar-title-wrap">
              <h2 className="datagrid-title">Búsqueda de Eventos</h2>
            </div>

            <div className="datagrid-topbar-actions">
              {/* Buscador General por palabra clave */}
              <div className="datagrid-search-box">
                <Search size={15} className="datagrid-search-icon" />
                <input
                  ref={searchInputRef}
                  type="text"
                  className="datagrid-search-input"
                  placeholder="Buscar cliente, evento o no. doc..."
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  autoComplete="off"
                />
                {!query && (
                  <kbd className="datagrid-search-kbd">Ctrl K</kbd>
                )}
                {query && (
                  <button
                    type="button"
                    className="datagrid-search-clear"
                    onClick={() => {
                      setQuery('');
                      setCurrentPage(1);
                    }}
                    title="Limpiar búsqueda"
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* Selector de Año / Período */}
              <select
                className="datagrid-year-select"
                value={yearFilter}
                onChange={(e) => {
                  setYearFilter(e.target.value);
                  setCurrentPage(1);
                }}
                title="Filtrar por año"
              >
                <option value="all">Todos los años</option>
                {availableYears.map(y => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>

              {/* Botón Exportar a Excel (Verde) */}
              <button
                type="button"
                className="datagrid-tool-btn datagrid-tool-btn--excel"
                onClick={handleExportExcel}
                title="Exportar a Excel (.xlsx)"
              >
                <Download size={16} strokeWidth={2.4} />
              </button>

              {/* Botón Imprimir (Rojo) */}
              <button
                type="button"
                className="datagrid-tool-btn datagrid-tool-btn--print"
                onClick={handlePrint}
                title="Imprimir vista de la tabla"
              >
                <Printer size={16} strokeWidth={2.4} />
              </button>

              {/* Botón Nueva Cotización */}
              <button
                type="button"
                className="search-btn-new-quote"
                onClick={() => navigate('/nueva-reserva')}
                title="Crear nueva reserva / cotización"
                style={{ height: 38 }}
              >
                <Plus size={18} strokeWidth={2.6} />
                <span className="search-btn-new-quote-label">Nueva Cotización</span>
              </button>
            </div>
          </div>

          {/* Conmutador de vista en versión móvil */}
          {isMobileView && (
            <div className="datagrid-mobile-controls-bar">
              <div className="datagrid-mobile-view-toggle">
                <button
                  type="button"
                  className={`datagrid-view-toggle-btn ${mobileViewMode === 'cards' ? 'is-active' : ''}`}
                  onClick={() => setMobileViewMode('cards')}
                  title="Vista en tarjetas"
                >
                  <LayoutList size={14} />
                  <span>Tarjetas</span>
                </button>
                <button
                  type="button"
                  className={`datagrid-view-toggle-btn ${mobileViewMode === 'table' ? 'is-active' : ''}`}
                  onClick={() => setMobileViewMode('table')}
                  title="Vista en tabla"
                >
                  <Table size={14} />
                  <span>Tabla</span>
                </button>
              </div>
              <div className="datagrid-mobile-count-pill">
                <strong>{totalItems}</strong> {totalItems === 1 ? 'evento' : 'eventos'}
              </div>
            </div>
          )}

          {/* ── BARRA DE CHIPS DE FILTROS ACTIVOS CON BOTÓN LIMPIAR TODO ── */}
          {hasActiveFilters && (
            <div className="datagrid-active-filters-bar">
              <div className="datagrid-filters-label">
                <Filter size={14} strokeWidth={2.5} />
                <span>Filtros</span>
              </div>

              <div className="datagrid-chips-wrap">
                {/* Chip de Búsqueda Global */}
                {query && (
                  <span className="datagrid-chip">
                    <span>Búsqueda : {query}</span>
                    <button
                      type="button"
                      className="datagrid-chip-remove"
                      onClick={() => { setQuery(''); setCurrentPage(1); }}
                      title="Quitar filtro de texto"
                    >
                      ✕
                    </button>
                  </span>
                )}

                {/* Chip de Año */}
                {yearFilter !== 'all' && (
                  <span className="datagrid-chip">
                    <span>Año : {yearFilter}</span>
                    <button
                      type="button"
                      className="datagrid-chip-remove"
                      onClick={() => { setYearFilter('all'); setCurrentPage(1); }}
                      title="Quitar filtro de año"
                    >
                      ✕
                    </button>
                  </span>
                )}

                {/* Chips de Estados */}
                {statusFilter.size > 0 && (
                  <span className="datagrid-chip">
                    <span>Estado : {Array.from(statusFilter).join(', ')}</span>
                    <button
                      type="button"
                      className="datagrid-chip-remove"
                      onClick={() => { setStatusFilter(new Set()); setCurrentPage(1); }}
                      title="Quitar filtro de estados"
                    >
                      ✕
                    </button>
                  </span>
                )}

                {/* Chip de Salón */}
                {salonFilter !== 'all' && (
                  <span className="datagrid-chip">
                    <span>Salón : {salonFilter}</span>
                    <button
                      type="button"
                      className="datagrid-chip-remove"
                      onClick={() => { setSalonFilter('all'); setCurrentPage(1); }}
                      title="Quitar filtro de salón"
                    >
                      ✕
                    </button>
                  </span>
                )}

                {/* Chip de Vendedor */}
                {userFilter !== 'all' && (
                  <span className="datagrid-chip">
                    <span>
                      Vendedor : {users?.find(u => String(u.id) === String(userFilter))?.fullName || userFilter}
                    </span>
                    <button
                      type="button"
                      className="datagrid-chip-remove"
                      onClick={() => { setUserFilter('all'); setCurrentPage(1); }}
                      title="Quitar filtro de vendedor"
                    >
                      ✕
                    </button>
                  </span>
                )}

                {/* Chip de Fechas */}
                {(dateFrom || dateTo) && (
                  <span className="datagrid-chip">
                    <span>Fechas : {dateFrom || 'Inicio'} a {dateTo || 'Fin'}</span>
                    <button
                      type="button"
                      className="datagrid-chip-remove"
                      onClick={() => { setDateFrom(''); setDateTo(''); setCurrentPage(1); }}
                      title="Quitar filtro de fechas"
                    >
                      ✕
                    </button>
                  </span>
                )}

                {/* Chip de Columna: No. Doc */}
                {colFilterDoc && (
                  <span className="datagrid-chip">
                    <span>No. Doc : {colFilterDoc}</span>
                    <button
                      type="button"
                      className="datagrid-chip-remove"
                      onClick={() => { setColFilterDoc(''); setCurrentPage(1); }}
                      title="Quitar filtro de documento"
                    >
                      ✕
                    </button>
                  </span>
                )}

                {/* Chip de Columna: Evento */}
                {colFilterEvent && (
                  <span className="datagrid-chip">
                    <span>Evento : {colFilterEvent}</span>
                    <button
                      type="button"
                      className="datagrid-chip-remove"
                      onClick={() => { setColFilterEvent(''); setCurrentPage(1); }}
                      title="Quitar filtro de evento"
                    >
                      ✕
                    </button>
                  </span>
                )}

                {/* Chip de Columna: Cliente */}
                {colFilterClient && (
                  <span className="datagrid-chip">
                    <span>Cliente : {colFilterClient}</span>
                    <button
                      type="button"
                      className="datagrid-chip-remove"
                      onClick={() => { setColFilterClient(''); setCurrentPage(1); }}
                      title="Quitar filtro de cliente"
                    >
                      ✕
                    </button>
                  </span>
                )}

                {/* Chip de Columna: Monto Total */}
                {(colFilterMinTotal !== '' || colFilterMaxTotal !== '') && (
                  <span className="datagrid-chip">
                    <span>Total : Q {colFilterMinTotal || '0'} a Q {colFilterMaxTotal || '∞'}</span>
                    <button
                      type="button"
                      className="datagrid-chip-remove"
                      onClick={() => { setColFilterMinTotal(''); setColFilterMaxTotal(''); setCurrentPage(1); }}
                      title="Quitar filtro de monto"
                    >
                      ✕
                    </button>
                  </span>
                )}

                {/* Botón Dorado Ámbar Limpiar Todo */}
                <button
                  type="button"
                  className="datagrid-btn-clear-all"
                  onClick={clearAllFilters}
                  title="Limpiar todos los filtros aplicados"
                >
                  Limpiar Todo
                </button>
              </div>
            </div>
          )}

          {/* ── 2. VISTA DE DATOS (MÓVIL EN TARJETAS O TABLA DATA GRID) ── */}
          <SearchDataGridBody actionMenuRef={actionMenuRef} activeActionMenu={activeActionMenu} clearAllFilters={clearAllFilters} colFilterClient={colFilterClient} colFilterDoc={colFilterDoc} colFilterEvent={colFilterEvent} colFilterMaxTotal={colFilterMaxTotal} colFilterMinTotal={colFilterMinTotal} dateFrom={dateFrom} dateTo={dateTo} getStatusColor={getStatusColor} handleOpenColFilter={handleOpenColFilter} handleToggleSort={handleToggleSort} hasActiveFilters={hasActiveFilters} isMobileView={isMobileView} mobileViewMode={mobileViewMode} navigate={navigate} paginatedEvents={paginatedEvents} salonFilter={salonFilter} setActiveActionMenu={setActiveActionMenu} sortDirection={sortDirection} sortField={sortField} statusFilter={statusFilter} userFilter={userFilter} users={users} />

          {/* Popover Flotante Portaleado a document.body — Aparece libremente por encima de la tabla sin recortes ni scroll */}
          <SearchColumnFilterPopover columnFilterPopRef={columnFilterPopRef} getStatusColor={getStatusColor} openColumnFilter={openColumnFilter} popoverCoords={popoverCoords} salones={salones} sellerUsers={sellerUsers} setColFilterClient={setColFilterClient} setColFilterDoc={setColFilterDoc} setColFilterEvent={setColFilterEvent} setColFilterMaxTotal={setColFilterMaxTotal} setColFilterMinTotal={setColFilterMinTotal} setCurrentPage={setCurrentPage} setDateFrom={setDateFrom} setDateTo={setDateTo} setOpenColumnFilter={setOpenColumnFilter} setPopoverCoords={setPopoverCoords} setSalonFilter={setSalonFilter} setStatusFilter={setStatusFilter} setTempClientQuery={setTempClientQuery} setTempDateFrom={setTempDateFrom} setTempDateTo={setTempDateTo} setTempDocQuery={setTempDocQuery} setTempEventQuery={setTempEventQuery} setTempMaxTotal={setTempMaxTotal} setTempMinTotal={setTempMinTotal} setTempSalonFilter={setTempSalonFilter} setTempStatusFilter={setTempStatusFilter} setTempUserFilter={setTempUserFilter} setUserFilter={setUserFilter} statusCounts={statusCounts} tempClientQuery={tempClientQuery} tempDateFrom={tempDateFrom} tempDateTo={tempDateTo} tempDocQuery={tempDocQuery} tempEventQuery={tempEventQuery} tempMaxTotal={tempMaxTotal} tempMinTotal={tempMinTotal} tempSalonFilter={tempSalonFilter} tempStatusFilter={tempStatusFilter} tempUserFilter={tempUserFilter} />

          {/* ── 3. PAGINACIÓN DATAGRID AL PIE (Fiel a la Referencia) ── */}
          <div className="datagrid-pagination-footer">
            {/* Izquierda: Anterior, Páginas numéricas, Siguiente */}
            <div className="datagrid-pagination-left">
              <button
                type="button"
                className="datagrid-page-btn"
                disabled={validCurrentPage <= 1}
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              >
                Anterior
              </button>

              {Array.from({ length: totalPages }, (_, i) => i + 1).slice(0, 7).map(pageNum => (
                <button
                  key={pageNum}
                  type="button"
                  className={`datagrid-page-num ${pageNum === validCurrentPage ? 'is-active' : ''}`}
                  onClick={() => setCurrentPage(pageNum)}
                >
                  {pageNum}
                </button>
              ))}

              {totalPages > 7 && (
                <span style={{ padding: '0 4px', color: '#94a3b8' }}>...</span>
              )}

              <button
                type="button"
                className="datagrid-page-btn"
                disabled={validCurrentPage >= totalPages}
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              >
                Siguiente
              </button>
            </div>

            {/* Derecha: Por Página, Contador, Ir a */}
            <div className="datagrid-pagination-right">
              {/* Selector Por Página */}
              <div className="datagrid-per-page-wrap">
                <span>Por página:</span>
                <select
                  className="datagrid-per-page-select"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                >
                  <option value={5}>05</option>
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </div>

              {/* Contador de resultados */}
              <div>
                Mostrando{' '}
                <strong>
                  {totalItems === 0 ? 0 : (validCurrentPage - 1) * pageSize + 1}
                </strong>{' '}
                a{' '}
                <strong>
                  {Math.min(validCurrentPage * pageSize, totalItems)}
                </strong>{' '}
                de <strong>{totalItems}</strong>
              </div>

              {/* Salto a Página con Ir */}
              <div className="datagrid-goto-wrap">
                <input
                  type="number"
                  className="datagrid-goto-input"
                  placeholder={String(validCurrentPage)}
                  value={gotoPageInput}
                  onChange={(e) => setGotoPageInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleGoToPage()}
                  min={1}
                  max={totalPages}
                />
                <button
                  type="button"
                  className="datagrid-goto-btn"
                  onClick={handleGoToPage}
                >
                  Ir
                </button>
              </div>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
