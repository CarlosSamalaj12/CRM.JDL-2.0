import { useEffect, useState, useMemo, useRef, useContext } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { createInforme, saveInformeCompleto, getPlatillos, getPlatilloDetalle, fetchEventById, fetchEventReservation, fetchInformeConfig, getIngredientes, getMenus, getAllOpcionesIngredientes, getCategorias, createIngrediente, getHistorial, getInformesByOcupacion, getInformeById, getImagenes, createImagen, uploadImagen, updateImagen, deleteImagen, getEquipos, getSillas, getMesas, saveMetadatosEvento } from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { InformeActionsContext } from '../components/ReportsLayout.jsx';
import { IconFileText, IconPlus, IconArrowLeft, IconX, IconHistory, IconRefreshCw, IconAlertCircle, IconCopy } from '../components/Icons.jsx';
import ReassignSalonModal from '../components/ReassignSalonModal.jsx';
import SettingsChecklist from '../../settings/SettingsChecklist';
import OrdenTiemposEditor from '../components/OrdenTiemposEditor.jsx';
import { getCachedStateSnapshot } from '../../../services/stateService.js';
import salonService from '../../../services/salonService.js';
import ImageLightboxModal from '../components/ImageLightboxModal.jsx';
import '../styles.css';
import { CATEGORIAS, TIPOS_MONTAJE, sortItemsByTiempoComida, compressImage, dataURLtoFile, crearDiaVacio, mapCategoriaToTiempoComida, sumarDias, prepareInformeCompletoDias, hasPendingMontajeDraft, mergePendingMontajeIntoDias } from './constructor/constructorUtils';
import ConstructorTicketPanel from './constructor/ConstructorTicketPanel';
import ConstructorElementsPanel from './constructor/ConstructorElementsPanel';
import ConstructorModals from './constructor/ConstructorModals';

// ═══════════════════════════════════════════════════════════════
// CONSTANTES
// ═══════════════════════════════════════════════════════════════


// ═══════════════════════════════════════════════════════════════
// COMPONENTE PRINCIPAL
// ═══════════════════════════════════════════════════════════════
export default function ConstructorInforme() {
  const { id_ocupacion } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const { connected: socketConnected, joinRoom, leaveRoom, onEvent } = useSocket();

  // State principal
  const [loading, setLoading] = useState(true);
  const [loadingVersion, setLoadingVersion] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [saveError, setSaveError] = useState(null);
  const [informeId, setInformeId] = useState(null);
  const [evento, setEvento] = useState(null);
  const [dias, setDias] = useState([crearDiaVacio()]);
  const [activeDay, setActiveDay] = useState(0);
  const [categoriaActiva, setCategoriaActiva] = useState('menus');
  const [showReassignModal, setShowReassignModal] = useState(false);
  const [initialDiasSnapshot, setInitialDiasSnapshot] = useState('');
  const [hasAuxiliaryChanges, setHasAuxiliaryChanges] = useState(false);

  const savingRef = useRef(false);
  const userEditedRef = useRef(false);

  const updateDiasByUser = (updater) => {
    userEditedRef.current = true;
    setSaveError(null);
    setDias(updater);
  };

  useEffect(() => {
    if (!loading && !loadingVersion && dias && !initialDiasSnapshot) {
      setInitialDiasSnapshot(JSON.stringify(dias));
    }
  }, [loading, loadingVersion, dias, initialDiasSnapshot]);

  // Mantener activeDay siempre dentro de rango válido tras eliminar o fusionar días
  useEffect(() => {
    if (dias.length > 0 && activeDay >= dias.length) {
      setActiveDay(dias.length - 1);
    }
  }, [dias.length, activeDay]);

  // Catálogos
  const [platillos, setPlatillos] = useState([]);
  const [ingredientes, setIngredientes] = useState([]);
  const [menus, setMenus] = useState([]);
  const [opcionesIng, setOpcionesIng] = useState({});
  const [categorias, setCategorias] = useState([]);
  const [menuCategoriaFiltro, setMenuCategoriaFiltro] = useState(null);
  const [platilloCategoriaFiltro, setPlatilloCategoriaFiltro] = useState(null);

  // Versiones
  const [versiones, setVersiones] = useState([]);
  const [versionActiva, setVersionActiva] = useState(null);
  const [showVersionSelector, setShowVersionSelector] = useState(false);

  // Colaboración
  const [historial, setHistorial] = useState([]);

  // Config (equipos, sillas, mesas, salones, tipos de montaje)
  const [configEquipos, setConfigEquipos] = useState([]);
  const [configSillas, setConfigSillas] = useState([]);
  const [configMesas, setConfigMesas] = useState([]);
  const [configTiposMontaje, setConfigTiposMontaje] = useState([]);
  const [salonesList, setSalonesList] = useState([]);

  // Modales
  const [modalOpciones, setModalOpciones] = useState(null);
  const [modalMontaje, setModalMontaje] = useState(false);
  const [modalHistorial, setModalHistorial] = useState(false);
  const [montajeData, setMontajeData] = useState({});
  const [montajeEditIdx, setMontajeEditIdx] = useState(null);
  const [modalPrep, setModalPrep] = useState('');
  const [modalOpc, setModalOpc] = useState('');
  const [modalQty, setModalQty] = useState(1);
  const [modalNotas, setModalNotas] = useState('');
  const [dragIdx, setDragIdx] = useState(null);
  const [dragOverIdx, setDragOverIdx] = useState(null);

  // Imágenes
  const [imagenes, setImagenes] = useState([]);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [urlInput, setUrlInput] = useState('');
  const [imagenDesc, setImagenDesc] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(selectedFile);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [selectedFile]);

  // Quick-create ingrediente
  const [showNewIngModal, setShowNewIngModal] = useState(false);
  const [newIngNombre, setNewIngNombre] = useState('');
  const [newIngTipo, setNewIngTipo] = useState('proteina');
  const [creatingIng, setCreatingIng] = useState(false);

  // Orden personalizado de tiempos de comida
  const [customTiempoComidaOrder, setCustomTiempoComidaOrder] = useState(null);
  const [showOrdenModal, setShowOrdenModal] = useState(false);
  const [openTcPopover, setOpenTcPopover] = useState(null);

  // Cargar en UN SOLO efecto tanto el orden de tiempos como los tipos de montaje usando endpoint ligero.
  useEffect(() => {
    const loadConfig = async () => {
      try {
        const cfg = await fetchInformeConfig();
        setCustomTiempoComidaOrder(cfg?.informe_tiempos_orden || null);
        const saved = cfg?.informe_tipos_montaje;
        if (Array.isArray(saved) && saved.length > 0) {
          setConfigTiposMontaje(saved.filter(t => t.activo !== 0));
        } else {
          setConfigTiposMontaje(TIPOS_MONTAJE.map(nombre => ({ id: nombre, nombre, activo: 1 })));
        }
      } catch (err) {
        console.error('Error cargando configuración de informe:', err);
        setCustomTiempoComidaOrder(null);
        setConfigTiposMontaje(TIPOS_MONTAJE.map(nombre => ({ id: nombre, nombre, activo: 1 })));
      }
    };
    loadConfig();
    window.addEventListener('stateUpdated', loadConfig);
    const unsubscribeSocket = onEvent ? onEvent('state-updated', (payload) => {
      if (payload?.type && !['state', 'settings', 'informe_config'].includes(payload.type)) return;
      loadConfig();
    }) : () => {};
    const handleVisibility = () => { if (!document.hidden) loadConfig(); };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('stateUpdated', loadConfig);
      unsubscribeSocket();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [onEvent]);

  // Cerrar popover de tiempo de comida al hacer click fuera
  useEffect(() => {
    if (!openTcPopover) return;
    const handleClickOutside = (e) => {
      if (!e.target.closest('.pos-ticket-item-tc-popover-wrapper')) {
        setOpenTcPopover(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [openTcPopover]);

  const handleCreateIngrediente = async () => {
    const nombre = newIngNombre.trim();
    if (!nombre || creatingIng) return;
    // Validación local de duplicado
    if (ingredientes.some(i => i.nombre.toLowerCase() === nombre.toLowerCase())) {
      toast.error(`Ya existe un ingrediente llamado "${nombre}"`);
      setShowNewIngModal(false);
      setNewIngNombre('');
      return;
    }
    // Cerrar el modal inmediatamente para evitar overlocks
    setShowNewIngModal(false);
    setCreatingIng(true);
    try {
      await createIngrediente({ nombre, tipo: newIngTipo });
      toast.success(`✅ "${nombre}" creado`);
      const updated = await getIngredientes();
      setIngredientes(updated);
      setNewIngNombre('');
      setNewIngTipo('proteina');
    } catch (err) {
      toast.error('Error al crear: ' + (err.message || ''));
    } finally {
      setCreatingIng(false);
    }
  };

  // Búsqueda en elementos
  const [searchElemento, setSearchElemento] = useState('');
  const lastLoadedOcupacionRef = useRef(null);
  const catalogsLoadedRef = useRef(false);

  useEffect(() => {
    if (id_ocupacion && lastLoadedOcupacionRef.current !== id_ocupacion) {
      lastLoadedOcupacionRef.current = id_ocupacion;
      userEditedRef.current = false;
      setInitialDiasSnapshot('');
      setHasAuxiliaryChanges(false);
      loadAll(id_ocupacion);
    }
  }, [id_ocupacion]);

  useEffect(() => {
    if (evento?.FechaEvento && dias.length === 1 && !dias[0].id && !crmDaysRef.current?.length) {
      const eventDate = String(evento.FechaEvento).slice(0, 10);
      if (eventDate && eventDate !== dias[0].fecha) {
        setDias(prev => {
          const next = [...prev];
          next[0] = { ...next[0], fecha: eventDate };
          return next;
        });
      }
    }
  }, [evento]);

  useEffect(() => {
    if (!socketConnected || !id_ocupacion) return;
    const room = `evento:${id_ocupacion}`;
    joinRoom(room);
    return () => { leaveRoom(room); };
  }, [socketConnected, id_ocupacion, joinRoom, leaveRoom]);

  useEffect(() => {
    if (!informeId) { setImagenes([]); return; }
    getImagenes(informeId)
      .then(imgs => setImagenes(imgs))
      .catch(() => toast.error('Error al cargar imágenes'));
  }, [informeId]);

  // ─── Elementos filtrados por categoría ───
  const elementosFiltrados = useMemo(() => {
    const q = searchElemento.toLowerCase();
    const filtrar = (arr) => q ? arr.filter(e => (e.nombre || e.nombre_platillo || e.nombre_menu || '').toLowerCase().includes(q)) : arr;

    switch (categoriaActiva) {
      case 'menus': {
        let base = menus;
        if (menuCategoriaFiltro) {
          base = menus.filter(m => m.categoria_nombre === menuCategoriaFiltro);
        }
        return filtrar(base).map(m => ({ ...m, _tipo: 'menu', _nombre: m.nombre_menu }));
      }
      case 'platillos': {
        let base = platillos;
        if (platilloCategoriaFiltro) {
          base = platillos.filter(p => p.categoria_nombre === platilloCategoriaFiltro);
        }
        return filtrar(base).map(p => ({ ...p, _tipo: 'platillo', _nombre: p.nombre_platillo }));
      }
      case 'carnes': return filtrar(ingredientes.filter(i => {
        const tipo = (i.tipo || '').toLowerCase();
        return tipo === 'carne' || tipo === 'proteina' || tipo === 'proteínas' || tipo === 'proteinas';
      })).map(i => ({ ...i, _tipo: 'ingrediente', _nombre: i.nombre }));
      case 'entradas': return filtrar(ingredientes.filter(i => {
        const tipo = (i.tipo || '').toLowerCase();
        return tipo === 'entradas' || tipo === 'entrada';
      })).map(i => ({ ...i, _tipo: 'ingrediente', _nombre: i.nombre }));
      case 'guarniciones': return filtrar(ingredientes.filter(i => {
        const tipo = (i.tipo || '').toLowerCase();
        return tipo === 'guarnición' || tipo === 'guarnicion' || tipo === 'guarniciones';
      })).map(i => ({ ...i, _tipo: 'ingrediente', _nombre: i.nombre }));
      case 'salsas': return filtrar(ingredientes.filter(i => {
        const tipo = (i.tipo || '').toLowerCase();
        return tipo === 'salsa' || tipo === 'salsas';
      })).map(i => ({ ...i, _tipo: 'ingrediente', _nombre: i.nombre }));
      case 'postres': return filtrar(ingredientes.filter(i => {
        const tipo = (i.tipo || '').toLowerCase();
        return tipo === 'postre' || tipo === 'postres';
      })).map(i => ({ ...i, _tipo: 'ingrediente', _nombre: i.nombre }));
      case 'bebidas': return filtrar(ingredientes.filter(i => {
        const tipo = (i.tipo || '').toLowerCase();
        return tipo === 'bebida' || tipo === 'bebidas';
      })).map(i => ({ ...i, _tipo: 'ingrediente', _nombre: i.nombre }));
      case 'refacciones': return filtrar(ingredientes.filter(i => {
        const tipo = (i.tipo || '').toLowerCase();
        return tipo === 'refacción' || tipo === 'refaccion' || tipo === 'refacciones';
      })).map(i => ({ ...i, _tipo: 'ingrediente', _nombre: i.nombre }));
      case 'boquitas': return filtrar(ingredientes.filter(i => {
        const tipo = (i.tipo || '').toLowerCase();
        return tipo === 'boquita' || tipo === 'boquitas';
      })).map(i => ({ ...i, _tipo: 'ingrediente', _nombre: i.nombre }));
      case 'desayunos': return filtrar(ingredientes.filter(i => {
        const tipo = (i.tipo || '').toLowerCase();
        return tipo === 'desayuno' || tipo === 'desayunos';
      })).map(i => ({ ...i, _tipo: 'ingrediente', _nombre: i.nombre }));
      default: return [];
    }
  }, [categoriaActiva, searchElemento, menus, platillos, ingredientes, menuCategoriaFiltro, platilloCategoriaFiltro]);

  if (!id_ocupacion) {
    return <div className="pos-page"><p className="status-message status-error">Error: No se especificó una ocupación.</p></div>;
  }

  const crmDaysRef = useRef([]);

  const loadAll = async (targetOcupacion = id_ocupacion) => {
    setLoading(true);
    try {
      const needCatalogs = !catalogsLoadedRef.current;
      const [eventoData, reservationRes, catalogResults] = await Promise.all([
        fetchEventById(targetOcupacion),
        fetchEventReservation(targetOcupacion).catch(() => null),
        needCatalogs
          ? Promise.all([getPlatillos(), getIngredientes(), getMenus(), getCategorias()])
          : Promise.resolve(null),
      ]);
      setEvento(eventoData);
      if (catalogResults) {
        const [platillosData, ingredientesData, menusData, categoriasData] = catalogResults;
        setPlatillos(platillosData);
        setIngredientes(ingredientesData);
        setMenus(menusData);
        setCategorias(categoriasData);
      }

      // Cargar serie de slots del evento (endpoint puntual ~15ms, con fallback a estado completo)
      let crmDays = [];
      try {
        const cleanId = (id) => String(id || '').replace(/^#/, '').trim();
        const normId = cleanId(targetOcupacion);
        const baseId = normId.replace(/_(s|slot)\d+.*$/, '');

        let series = Array.isArray(reservationRes?.expandedEvents) ? reservationRes.expandedEvents : [];
        let targetEv = series.find(e => cleanId(e.id) === normId) || series[0] || null;
        if (series.length === 0 && baseId && baseId !== normId) {
          try {
            const baseRes = await fetchEventReservation(baseId);
            if (Array.isArray(baseRes?.expandedEvents) && baseRes.expandedEvents.length > 0) {
              series = baseRes.expandedEvents;
              targetEv = series.find(e => cleanId(e.id) === normId) || series[0] || null;
            }
          } catch {
            // continuar con snapshot en memoria si existe
          }
        }
        if (series.length === 0) {
          const crmState = getCachedStateSnapshot();
          const allEvts = Array.isArray(crmState?.events) ? crmState.events : [];
          targetEv = allEvts.find(e => {
            const eId = cleanId(e.id || e.Idocupacion);
            const egId = cleanId(e.groupId);
            return eId === normId || egId === normId || eId === baseId || egId === baseId;
          });
          const gId = cleanId(targetEv?.groupId || baseId || normId);
          series = allEvts.filter(e => {
            const eId = cleanId(e.id || e.Idocupacion || '');
            const egId = cleanId(e.groupId || '');
            return egId === gId || eId === gId || (baseId && eId.startsWith(baseId));
          });
        }

        const seenKeys = new Set();
        const addDayObj = (f, s, h, slotId) => {
          const cf = String(f || '').trim().slice(0, 10);
          const sClean = String(s || '').trim();
          const cleanSlot = cleanId(slotId);
          const key = `${cf}_${sClean}_${cleanSlot}`;
          if (cf && /^\d{4}-\d{2}-\d{2}$/.test(cf) && !seenKeys.has(key)) {
            seenKeys.add(key);
            crmDays.push({ fecha: cf, salon: sClean, horario: h || '', slotId: cleanSlot });
          }
        };

        const sourceEvts = series.length > 0 ? series : (targetEv ? [targetEv] : []);
        sourceEvts.forEach(ev => {
          const evSlotId = cleanId(ev.id || ev.Idocupacion || '');
          if (Array.isArray(ev.slots) && ev.slots.length > 0) {
            ev.slots.forEach(sl => {
              const start = sl.dateStart || sl.date;
              const end = sl.dateEnd || sl.dateStart || sl.date;
              const hor = (sl.timeStart && sl.timeEnd) ? `${sl.timeStart} A ${sl.timeEnd}` : (ev.timeStart && ev.timeEnd ? `${ev.timeStart} A ${ev.timeEnd}` : '');
              const slId = cleanId(sl.id || evSlotId);
              if (start && end && start !== end) {
                const sDate = new Date(start + 'T00:00:00');
                const eDate = new Date(end + 'T00:00:00');
                if (!isNaN(sDate.getTime()) && !isNaN(eDate.getTime())) {
                  const curr = new Date(sDate);
                  let cnt = 0;
                  while (curr <= eDate && cnt < 50) {
                    addDayObj(curr.toISOString().slice(0, 10), sl.salon || ev.salon || '', hor, slId);
                    curr.setDate(curr.getDate() + 1);
                    cnt++;
                  }
                }
              } else {
                addDayObj(start || end, sl.salon || ev.salon || '', hor, slId);
              }
            });
          } else {
            const hor = (ev.timeStart && ev.timeEnd) ? `${ev.timeStart} A ${ev.timeEnd}` : (ev.HoraI && ev.HoraF ? `${ev.HoraI} A ${ev.HoraF}` : '');
            addDayObj(ev.date || ev.FechaEvento || ev.eventDateStart, ev.salon || ev.Salon || '', hor, evSlotId);
          }
        });

        crmDays.sort((a, b) => a.fecha.localeCompare(b.fecha));
      } catch (e) {
        console.warn('No se pudo cargar slots del CRM:', e);
      }

      crmDaysRef.current = crmDays;

      // Si no hay versión previa aún, inicializar inmediatamente con todos los días de la reserva
      if (crmDays.length > 0) {
        setDias(crmDays.map(cd => ({
          ...crearDiaVacio(cd.fecha),
          salon: cd.salon || '',
          horario: cd.horario || ''
        })));
      } else if (eventoData?.FechaEvento) {
        setDias([crearDiaVacio(String(eventoData.FechaEvento).slice(0, 10))]);
      }

      // Mostrar UI inmediatamente con datos esenciales
      setLoading(false);
      setLoadingVersion(true);

      // Cargar datos secundarios en segundo plano (sin bloquear la UI)
      (async () => {
        try {
          // Opciones de ingredientes y catálogos de montaje (solo la 1ra carga; al reasignar se reutilizan)
          if (needCatalogs) {
            try {
              const [opsMap, eq, si, me, sal] = await Promise.all([
                getAllOpcionesIngredientes().catch(() => ({})),
                getEquipos().catch(() => []),
                getSillas().catch(() => []),
                getMesas().catch(() => []),
                salonService.getSalones().catch(() => []),
              ]);
              setOpcionesIng(opsMap || {});
              setConfigEquipos(eq.filter(e => e.activo));
              setConfigSillas(si.filter(s => s.activo));
              setConfigMesas(me.filter(m => m.activo));
              setSalonesList(sal);
              catalogsLoadedRef.current = true;
            } catch { /* */ }
          }

          // Versiones del informe para la ocupación actual
          try {
            const vers = await getInformesByOcupacion(targetOcupacion).catch(err => {
              if (err.status === 404 || err.message?.includes('no encontrado')) {
                toast.info('No hay versiones previas, comenzando desde cero');
              } else {
                toast.error('Error al buscar versiones: ' + err.message);
              }
              return null;
            });

            if (vers && vers.length > 0) {
              setVersiones(vers);
              // Cargar versión en segundo plano (sin loading spinner)
              try {
                const data = await getInformeById(vers[0].id);
                setInformeId(data.id);
                setVersionActiva(data.version || 1);
                if (data.dias && data.dias.length > 0) {
                  let cleanedMenusCount = 0;
                  let cleanedOpcionesCount = 0;
                  let crmSyncedChanges = false;
                  const mappedDias = data.dias.map(d => {
                    let mont = [], alertas = [], alertaCustom = '', tiempoComida = null, salon = '', horario = '';
                    let parsed = null;
                    try {
                      parsed = typeof d.descripcion_montaje === 'string' ? JSON.parse(d.descripcion_montaje) : (d.descripcion_montaje || []);
                      if (parsed && parsed._v === 2) {
                        mont = parsed.montajes || [];
                        alertas = parsed.alertas || [];
                        alertaCustom = parsed.alertaCustom || '';
                        tiempoComida = parsed.tiempo_comida || null;
                        salon = parsed.salon || '';
                        horario = parsed.horario || '';
                      } else {
                        mont = Array.isArray(parsed) ? parsed : (parsed && Object.keys(parsed).length > 0 ? [parsed] : []);
                      }
                    } catch { mont = []; }
                    if (!salon && mont.length > 0) {
                      salon = mont.map(m => m.salon).filter(Boolean).join(', ') || mont[0]?.salon || '';
                    }
                    if (!horario && mont.length > 0) {
                      horario = mont.find(m => m.horario)?.horario || mont[0]?.horario || '';
                    }
                    if (!salon && d.salon) salon = d.salon;
                    if (!horario && d.horario) horario = d.horario;
                    if (!salon && d.slot_salon) salon = d.slot_salon;
                    if (!horario && d.slot_horario) horario = d.slot_horario;
                    const cleanOcupId = String(id_ocupacion || '').replace(/^#/, '').trim();
                    const diaFechaIso = d.fecha_evento ? String(d.fecha_evento).slice(0, 10) : '';
                    const cdMatch = (salon
                      ? crmDays.find(cd => cd.fecha === diaFechaIso && cd.salon.toLowerCase() === salon.toLowerCase())
                      : null)
                      || (!salon ? crmDays.find(cd => cd.slotId === cleanOcupId && cd.fecha === diaFechaIso) : null)
                      || (!salon ? crmDays.find(cd => cd.fecha === diaFechaIso) : null);
                    if (cdMatch?.salon && !salon) {
                      salon = cdMatch.salon;
                      if (mont.length > 0) mont[0].salon = cdMatch.salon;
                      crmSyncedChanges = true;
                    }
                    if (cdMatch?.horario && cdMatch.horario !== horario) {
                      horario = cdMatch.horario;
                      if (mont.length > 0) mont[0].horario = cdMatch.horario;
                      crmSyncedChanges = true;
                    }
                    const loadedItems = (d.items || []).map(item => {
                      const hasOrphanOption = Boolean(item.opcion_id) && !item.opcion_nombre;
                      if (hasOrphanOption) cleanedOpcionesCount += 1;
                      return {
                        comp_id: Date.now() + Math.random(),
                        dbId: item.id || null,
                        ingrediente_id: item.ingrediente_id,
                        ingrediente_nombre: item.ingrediente_nombre,
                        opcion_id: hasOrphanOption ? null : item.opcion_id,
                        opcion_nombre: hasOrphanOption ? null : item.opcion_nombre,
                        tipo: item.ingrediente_tipo,
                        metodo_preparacion: item.metodo_preparacion || '',
                        cantidad: item.cantidad_total || 1,
                        notas: item.notas || '',
                        tiempoComida: null,
                      };
                    });
                    const itemsTc = parsed?.items_tiempo_comida;
                    if (itemsTc && loadedItems.length > 0) {
                      loadedItems.forEach((it, idx) => { if (idx < itemsTc.length) it.tiempoComida = itemsTc[idx]; });
                    }
                    const hasOrphanMenu = Boolean(d.menu_id) && !d.nombre_menu;
                    if (hasOrphanMenu) cleanedMenusCount += 1;
                    return {
                      id: d.id,
                      fecha: d.fecha_evento ? d.fecha_evento.slice(0, 10) : new Date().toISOString().slice(0, 10),
                      platillo: null, platilloDetalle: null,
                      selectedItems: sortItemsByTiempoComida(loadedItems, customTiempoComidaOrder),
                      menuAsignado: (d.menu_id && !hasOrphanMenu) ? { id: d.menu_id, nombre_menu: d.nombre_menu, categoria_nombre: d.categoria_nombre } : null,
                      montaje: mont, alertas, alertaCustom, comentarioMenu: d.comentario_menu || '',
                      tiempoComida,
                      salon, horario,
                    };
                  });

                  // Sincronizar salón y horario con la reserva actual del CRM para cada fecha
                  if (crmDays.length > 0 && mappedDias.length > 0) {
                    const cleanOcupId = String(id_ocupacion || '').replace(/^#/, '').trim();
                    mappedDias.forEach((md) => {
                      const match = crmDays.find(cd => cd.slotId === cleanOcupId && cd.fecha === md.fecha)
                        || (md.salon ? crmDays.find(cd => cd.fecha === md.fecha && cd.salon.toLowerCase() === md.salon.toLowerCase()) : null)
                        || crmDays.find(cd => cd.fecha === md.fecha);
                      if (match) {
                        if (match.salon && match.salon !== md.salon) { md.salon = match.salon; crmSyncedChanges = true; }
                        if (match.horario && match.horario !== md.horario) { md.horario = match.horario; crmSyncedChanges = true; }
                      }
                    });
                  }

                  // Si el informe guardado tiene 1 día y la reserva tiene 1 día pero con fechas distintas (reprogramación directa),
                  // adaptar inmediatamente el contenido a la nueva fecha de la reserva para no dividir el día en dos pestañas
                  if (mappedDias.length === 1 && crmDays.length === 1 && String(mappedDias[0].fecha || '').slice(0, 10) !== String(crmDays[0].fecha || '').slice(0, 10)) {
                    mappedDias[0].fecha = crmDays[0].fecha;
                    if (crmDays[0].salon) mappedDias[0].salon = crmDays[0].salon;
                    if (crmDays[0].horario) mappedDias[0].horario = crmDays[0].horario;
                    crmSyncedChanges = true;
                  } else {
                    // Si la reserva en el calendario tiene días que no estaban en este informe guardado, incluir los días faltantes
                    const currentLoadedDates = new Set(mappedDias.map(d => String(d.fecha || '').slice(0, 10)));
                    crmDays.forEach(cd => {
                      if (!currentLoadedDates.has(cd.fecha)) {
                        mappedDias.push({
                          ...crearDiaVacio(cd.fecha),
                          salon: cd.salon || '',
                          horario: cd.horario || ''
                        });
                        crmSyncedChanges = true;
                      }
                    });
                  }

                  mappedDias.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
                  if (!userEditedRef.current) {
                    setInitialDiasSnapshot(JSON.stringify(mappedDias));
                    setDias(mappedDias);
                    if (crmSyncedChanges || cleanedMenusCount > 0 || cleanedOpcionesCount > 0) {
                      setHasAuxiliaryChanges(true);
                    }
                  }
                  if (cleanedMenusCount > 0 || cleanedOpcionesCount > 0) {
                    const partes = [];
                    if (cleanedMenusCount > 0) partes.push(`${cleanedMenusCount} menú(s)`);
                    if (cleanedOpcionesCount > 0) partes.push(`${cleanedOpcionesCount} opción(es)`);
                    toast.info(`Se limpiaron automáticamente ${partes.join(' y ')} eliminados del catálogo.`);
                  }
                }
              } catch (err) {
                if (err.status === 404 || err.message?.includes('no encontrado')) {
                  toast.error('La versión seleccionada ya no existe');
                } else {
                  toast.error('Error al cargar la versión: ' + err.message);
                }
              }
            }
          } catch { /* */ }
        } finally {
          setLoadingVersion(false);
        }
      })();
    } catch (err) {
      setError('Error al cargar datos: ' + err.message);
      toast.error('Error al cargar datos');
      setLoading(false);
    }
  };

  // ─── Cargar versión existente para editar ───
  const cargarVersion = async (versionInfo) => {
    setShowVersionSelector(false);
    setLoading(true);
    try {
      const data = await getInformeById(versionInfo.id);
      setInformeId(data.id);
      setVersionActiva(data.version || 1);

      if (data.dias && data.dias.length > 0) {
        let cleanedMenusCount = 0;
        let cleanedOpcionesCount = 0;
        const diasCargados = data.dias.map(d => {
          let mont = [];
          let alertas = [];
          let alertaCustom = '';
          let tiempoComida = null;
          let itemsTc = null;
          let salon = '';
          let horario = '';
          try {
            const parsed = typeof d.descripcion_montaje === 'string' ? JSON.parse(d.descripcion_montaje) : (d.descripcion_montaje || []);
            if (parsed && parsed._v === 2) {
              mont = parsed.montajes || [];
              alertas = parsed.alertas || [];
              alertaCustom = parsed.alertaCustom || '';
              tiempoComida = parsed.tiempo_comida || null;
              itemsTc = parsed.items_tiempo_comida || null;
              salon = parsed.salon || '';
              horario = parsed.horario || '';
            } else {
              mont = Array.isArray(parsed) ? parsed : (parsed && Object.keys(parsed).length > 0 ? [parsed] : []);
            }
          } catch { mont = []; }
          if (!salon && mont.length > 0) {
            salon = mont.map(m => m.salon).filter(Boolean).join(', ') || mont[0]?.salon || '';
          }
          if (!horario && mont.length > 0) {
            horario = mont.find(m => m.horario)?.horario || mont[0]?.horario || '';
          }
          if (!salon && d.salon) salon = d.salon;
          if (!horario && d.horario) horario = d.horario;
          if (!salon && d.slot_salon) salon = d.slot_salon;
          if (!horario && d.slot_horario) horario = d.slot_horario;
          const cleanOcupId = String(id_ocupacion || '').replace(/^#/, '').trim();
          const cdMatch = crmDaysRef.current?.find(cd => cd.slotId === cleanOcupId && cd.fecha === (d.fecha_evento ? String(d.fecha_evento).slice(0, 10) : ''))
            || (salon ? crmDaysRef.current?.find(cd => cd.fecha === (d.fecha_evento ? String(d.fecha_evento).slice(0, 10) : '') && cd.salon.toLowerCase() === salon.toLowerCase()) : null)
            || crmDaysRef.current?.find(cd => cd.fecha === (d.fecha_evento ? String(d.fecha_evento).slice(0, 10) : ''));
          if (!salon && cdMatch?.salon) salon = cdMatch.salon;
          if (!horario && cdMatch?.horario) horario = cdMatch.horario;
          const loadedItems = (d.items || []).map(item => {
            const hasOrphanOption = Boolean(item.opcion_id) && !item.opcion_nombre;
            if (hasOrphanOption) cleanedOpcionesCount += 1;
            return {
              comp_id: Date.now() + Math.random(),
              dbId: item.id || null,
              ingrediente_id: item.ingrediente_id,
              ingrediente_nombre: item.ingrediente_nombre,
              opcion_id: hasOrphanOption ? null : item.opcion_id,
              opcion_nombre: hasOrphanOption ? null : item.opcion_nombre,
              tipo: item.ingrediente_tipo,
              metodo_preparacion: item.metodo_preparacion || '',
              cantidad: item.cantidad_total || 1,
              notas: item.notas || '',
              tiempoComida: null,
            };
          });
          if (itemsTc && loadedItems.length > 0) {
            loadedItems.forEach((it, idx) => { if (idx < itemsTc.length) it.tiempoComida = itemsTc[idx]; });
          }
          const hasOrphanMenu = Boolean(d.menu_id) && !d.nombre_menu;
          if (hasOrphanMenu) cleanedMenusCount += 1;
          return {
            id: d.id,
            fecha: d.fecha_evento ? d.fecha_evento.slice(0, 10) : new Date().toISOString().slice(0, 10),
            platillo: null,
            platilloDetalle: null,
            selectedItems: sortItemsByTiempoComida(loadedItems, customTiempoComidaOrder),
            menuAsignado: (d.menu_id && !hasOrphanMenu) ? { id: d.menu_id, nombre_menu: d.nombre_menu, categoria_nombre: d.categoria_nombre } : null,
            montaje: mont,
            alertas: alertas,
            alertaCustom: alertaCustom,
            comentarioMenu: d.comentario_menu || '',
            tiempoComida,
            salon, horario,
          };
        });
        const nextDias = diasCargados.length > 0 ? diasCargados : [crearDiaVacio()];
        userEditedRef.current = false;
        setInitialDiasSnapshot(JSON.stringify(nextDias));
        setHasAuxiliaryChanges(cleanedMenusCount > 0 || cleanedOpcionesCount > 0);
        setSaveError(null);
        setDias(nextDias);
        if (cleanedMenusCount > 0 || cleanedOpcionesCount > 0) {
          const partes = [];
          if (cleanedMenusCount > 0) partes.push(`${cleanedMenusCount} menú(s)`);
          if (cleanedOpcionesCount > 0) partes.push(`${cleanedOpcionesCount} opción(es)`);
          toast.info(`Se limpiaron automáticamente ${partes.join(' y ')} eliminados del catálogo.`);
        }
      }
      toast.success(`Editando versión ${data.version || 1}`);
    } catch (err) {
      if (err.status === 404 || err.message?.includes('no encontrado')) {
        toast.error('La versión seleccionada ya no existe');
      } else {
        toast.error('Error al cargar la versión: ' + err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  // ─── Crear / Guardar informe (transacción atómica en backend) ───
  const handleSaveFullInforme = async () => {
    if (savingRef.current || loading || loadingVersion) return;
    setSaveError(null);

    // Auto-incluir el borrador del formulario de Montaje si el usuario escribió datos y pulsó Guardar directo
    const { dias: diasToSave, merged: montajeAutoMerged } = mergePendingMontajeIntoDias(
      dias,
      activeDay,
      montajeData,
      montajeEditIdx,
      evento?.Salon || ''
    );
    if (montajeAutoMerged) {
      setDias(diasToSave);
      setMontajeData({});
      setMontajeEditIdx(null);
    }

    const prepared = prepareInformeCompletoDias(diasToSave, (dia) => ({
      menu_id: dia.menuAsignado?.id ?? null,
      menu_nombre: dia.menuAsignado?.nombre_menu || null,
      descripcion_montaje: JSON.stringify({
        _v: 2,
        salon: dia.salon || (dia.montaje && dia.montaje.map(m => m.salon).filter(Boolean).join(', ')) || (dia.montaje && dia.montaje[0]?.salon) || '',
        horario: dia.horario || (dia.montaje && dia.montaje.find(m => m.horario)?.horario) || (dia.montaje && dia.montaje[0]?.horario) || '',
        montajes: dia.montaje || [],
        alertas: dia.alertas || [],
        alertaCustom: dia.alertaCustom || '',
        tiempo_comida: dia.tiempoComida || null,
        items_tiempo_comida: (dia.selectedItems || []).map(it => it.tiempoComida || null),
      }),
      comentario_menu: dia.comentarioMenu || null,
    }));

    if (!prepared.ok) {
      setSaveError(prepared.error);
      toast.error(prepared.error);
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      // Un solo endpoint transaccional crea la nueva versión, días, detalles de menú
      // y copia imágenes de la versión anterior en MariaDB (todo o nada).
      const res = await saveInformeCompleto({
        id_ocupacion,
        source_informe_id: informeId || null,
        dias: prepared.diasPayload,
      });

      const targetId = res.id;
      const savedVersion = res.version || 1;
      const diasGuardados = res.total_dias || prepared.diasPayload.length;

      setInformeId(targetId);
      setVersionActiva(savedVersion);
      setInitialDiasSnapshot(JSON.stringify(diasToSave));
      setHasAuxiliaryChanges(false);

      const cleanedMenus = res.cleaned_references?.menus || [];
      const cleanedOpciones = res.cleaned_references?.opciones || [];
      if (cleanedMenus.length > 0 || cleanedOpciones.length > 0) {
        const partes = [];
        if (cleanedMenus.length > 0) partes.push(`${cleanedMenus.length} menú(s)`);
        if (cleanedOpciones.length > 0) partes.push(`${cleanedOpciones.length} opción(es)`);
        toast.info(`Se limpiaron ${partes.join(' y ')} que ya no existían en el catálogo.`);
      }

      // Actualizar metadata del evento si hay alertas (no bloquea el guardado exitoso)
      try {
        const tiene_alertas = diasToSave.some(d => (d.alertas || []).length > 0 || d.alertaCustom?.trim());
        const allAlertas = new Set();
        for (const d of diasToSave) {
          (d.alertas || []).forEach(a => allAlertas.add(a));
          if (d.alertaCustom?.trim()) allAlertas.add(d.alertaCustom.trim());
        }
        const alertas_text = allAlertas.size > 0 ? [...allAlertas].join(', ') : null;
        await saveMetadatosEvento(id_ocupacion, { tiene_alertas, alertas_text });
      } catch (metaErr) {
        console.error('Error al guardar metadatos de alertas:', metaErr);
        toast.warning('Las alertas se guardaron en el informe pero no se marcaron en la vista general');
      }

      const versionStr = savedVersion ? ` v${savedVersion}` : '';
      toast.success(`¡Informe${versionStr} guardado! (${diasGuardados} día(s))`, {
        action: { label: 'Ver', onClick: () => navigate(`/informe/${targetId}`) }
      });
      navigate(`/informe/${targetId}`);
    } catch (err) {
      const msg = err.message || 'Error desconocido al guardar el informe';
      setSaveError(msg);
      toast.error('Error al guardar: ' + msg);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };


  // ─── Agregar ítem al día activo ───
  const agregarItem = (ingrediente, opcionId, metodo, cantidad = 1, notas = '') => {
    try {
      if (!ingrediente || !ingrediente.id) {
        console.error('agregarItem: ingrediente inválido', ingrediente);
        return;
      }
      const normalizedOpcId =
        opcionId !== null && opcionId !== undefined && String(opcionId).trim() !== ''
          ? Number(opcionId)
          : null;
      const safeOpcId = Number.isSafeInteger(normalizedOpcId) && normalizedOpcId > 0 ? normalizedOpcId : null;
      const parsedQty = Number(cantidad);
      const safeQty = Number.isFinite(parsedQty) && parsedQty > 0 ? Math.min(parsedQty, 99999999.99) : 1;
      const safeMetodo = String(metodo || '').trim().slice(0, 100);
      const opc = safeOpcId
        ? (opcionesIng[ingrediente.id] || opcionesIng[String(ingrediente.id)] || []).find(
            (o) => Number(o.id) === safeOpcId
          )
        : null;

      updateDiasByUser((prev) => {
        if (!prev[activeDay]) {
          console.error('agregarItem: activeDay sin día', { activeDay, diasLength: prev.length });
          toast.error('Error interno: día activo no disponible');
          return prev;
        }
        const next = [...prev];
        const currentDay = next[activeDay];
        const items = currentDay.selectedItems.map((it) => ({ ...it }));
        const exists = items.find(
          (i) => Number(i.ingrediente_id) === Number(ingrediente.id) && (i.opcion_id ?? null) === safeOpcId
        );
        if (exists) {
          exists.cantidad = Math.min((Number(exists.cantidad) || 0) + safeQty, 99999999.99);
          if (notas) exists.notas = notas;
        } else {
          items.push({
            comp_id: Date.now() + Math.random(),
            ingrediente_id: Number(ingrediente.id),
            ingrediente_nombre: ingrediente.nombre,
            opcion_id: safeOpcId,
            opcion_nombre: opc?.nombre_opcion || null,
            tipo: ingrediente.tipo,
            metodo_preparacion: safeMetodo,
            cantidad: safeQty,
            notas: notas || '',
            tiempoComida: null,
            dbId: null,
          });
        }
        next[activeDay] = {
          ...currentDay,
          selectedItems: sortItemsByTiempoComida(items, customTiempoComidaOrder),
        };
        return next;
      });
    } catch (err) {
      console.error('Error en agregarItem:', err);
      toast.error('Error al agregar item: ' + (err.message || ''));
    }
  };

  const eliminarItem = (compId) => {
    try {
      updateDiasByUser((prev) => {
        if (!prev[activeDay]) return prev;
        const next = [...prev];
        next[activeDay] = {
          ...next[activeDay],
          selectedItems: next[activeDay].selectedItems.filter(i => i.comp_id !== compId),
        };
        return next;
      });
    } catch (err) {
      console.error('Error en eliminarItem:', err);
    }
  };

  const cambiarItem = (compId, field, value) => {
    updateDiasByUser((prev) => {
      if (!prev[activeDay]) return prev;
      const next = [...prev];
      next[activeDay] = {
        ...next[activeDay],
        selectedItems: next[activeDay].selectedItems.map((item) =>
          item.comp_id === compId ? { ...item, [field]: value } : item
        ),
      };
      return next;
    });
  };

  const handleDragStart = (idx) => {
    setDragIdx(idx);
  };

  const handleDragOver = (e, idx) => {
    e.preventDefault();
    setDragOverIdx(idx);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    if (dragIdx === null || dragOverIdx === null || dragIdx === dragOverIdx) {
      setDragIdx(null);
      setDragOverIdx(null);
      return;
    }
    const fromIdx = dragIdx;
    const toIdx = dragOverIdx;
    updateDiasByUser((prev) => {
      if (!prev[activeDay]) return prev;
      const nd = [...prev];
      const items = [...nd[activeDay].selectedItems];
      const [moved] = items.splice(fromIdx, 1);
      items.splice(toIdx, 0, moved);
      nd[activeDay] = { ...nd[activeDay], selectedItems: items };
      return nd;
    });
    setDragIdx(null);
    setDragOverIdx(null);
  };

  const handleDragEnd = () => {
    setDragIdx(null);
    setDragOverIdx(null);
  };

  const handleItemTiempoComida = (compId, value) => {
    updateDiasByUser((prev) => {
      if (!prev[activeDay]) return prev;
      const nd = [...prev];
      nd[activeDay] = {
        ...nd[activeDay],
        selectedItems: nd[activeDay].selectedItems.map((item) =>
          item.comp_id === compId ? { ...item, tiempoComida: value || null } : item
        ),
      };
      return nd;
    });
  };

  // ─── Seleccionar platillo │ menú │ ingrediente ───
  const seleccionarPlatillo = async (platillo) => {
    const targetDayIdx = activeDay;
    updateDiasByUser((prev) => {
      if (!prev[targetDayIdx]) return prev;
      const newDias = [...prev];
      const cur = newDias[targetDayIdx];
      newDias[targetDayIdx] = {
        ...cur,
        platillo: { id: platillo.id, nombre_platillo: platillo.nombre_platillo, categoria_nombre: platillo.categoria_nombre },
        selectedItems: [],
        tiempoComida: !cur.tiempoComida && platillo.categoria_nombre
          ? mapCategoriaToTiempoComida(platillo.categoria_nombre)
          : cur.tiempoComida,
      };
      return newDias;
    });
    try {
      const det = await getPlatilloDetalle(platillo.id);
      const mappedItems = (det.componentes || []).map(c => ({
        comp_id: c.id, ingrediente_id: Number(c.ingrediente_id),
        ingrediente_nombre: c.ingrediente_nombre,
        opcion_id: c.opcion_id ? Number(c.opcion_id) : null,
        opcion_nombre: c.opcion_nombre, tipo: c.tipo_componente,
        metodo_preparacion: '',
        cantidad: ['proteina', 'proteína', 'carne', 'carnes', 'aves', 'plato fuerte'].includes(String(c.tipo_componente || '').toLowerCase())
          ? (Number(evento?.Pax) || 1)
          : 1,
        notas: '',
        tiempoComida: null, dbId: null,
      }));
      updateDiasByUser((prev) => {
        if (!prev[targetDayIdx]) return prev;
        const upd = [...prev];
        upd[targetDayIdx] = {
          ...upd[targetDayIdx],
          platilloDetalle: det,
          selectedItems: sortItemsByTiempoComida(mappedItems, customTiempoComidaOrder),
        };
        return upd;
      });
    } catch { /* */ }
  };

  const seleccionarMenu = (menu) => {
    updateDiasByUser((prev) => {
      if (!prev[activeDay]) return prev;
      const newDias = [...prev];
      const cur = newDias[activeDay];
      newDias[activeDay] = {
        ...cur,
        menuAsignado: menu,
        tiempoComida: !cur.tiempoComida && menu.categoria_nombre
          ? mapCategoriaToTiempoComida(menu.categoria_nombre)
          : cur.tiempoComida,
      };
      return newDias;
    });
  };

  const toggleIngrediente = (ing) => {
    try {
      if (!ing || !dias[activeDay]) {
        console.error('toggleIngrediente: estado inválido', { ing, activeDay, diasLen: dias.length });
        return;
      }
      const exists = dias[activeDay].selectedItems.find(i => i.ingrediente_id === ing.id);
      if (exists) { eliminarItem(exists.comp_id); return; }

      const tipo = (ing.tipo || '').toLowerCase();
      if (tipo === 'carne' || tipo === 'proteina' || tipo === 'proteína' || tipo === 'proteinas' || tipo === 'proteínas') {
        // Si hay un modal de nuevo ingrediente abierto, cerrarlo para evitar overlays bloqueantes
        if (showNewIngModal) setShowNewIngModal(false);
        setModalOpciones(ing);
        setModalPrep('');
        setModalOpc('');
        const defaultPax = Number(evento?.Pax) || 1;
        setModalQty(defaultPax > 1 ? defaultPax : 1);
        setModalNotas('');
      } else {
        agregarItem(ing, null, '', 1, '');
      }
    } catch (err) {
      console.error('Error en toggleIngrediente:', err);
      toast.error('Error al seleccionar: ' + (err.message || ''));
    }
  };

  // ─── Días ───
  const addDia = () => {
    let nextActiveIndex = 0;
    updateDiasByUser((prev) => {
      const currentDates = new Set(prev.map(d => String(d.fecha).slice(0, 10)));
      const nextCrmDay = (crmDaysRef.current || []).find(cd => !currentDates.has(cd.fecha));
      const newDay = nextCrmDay
        ? {
            ...crearDiaVacio(nextCrmDay.fecha),
            salon: nextCrmDay.salon || '',
            horario: nextCrmDay.horario || '',
          }
        : crearDiaVacio(sumarDias(prev[prev.length - 1]?.fecha, 1));
      nextActiveIndex = prev.length;
      return [...prev, newDay];
    });
    setActiveDay(nextActiveIndex);
  };
  const removeDia = (i) => {
    updateDiasByUser((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((_, idx) => idx !== i);
    });
    setActiveDay((curr) => {
      if (i < curr) return Math.max(0, curr - 1);
      return Math.max(0, Math.min(curr, dias.length - 2));
    });
  };

  // ─── Imágenes ───
  const loadImagenes = async (overrideId) => {
    const idToUse = overrideId || informeId;
    if (!idToUse) { setImagenes([]); return; }
    try {
      const imgs = await getImagenes(idToUse);
      setImagenes(imgs);
    } catch { toast.error('Error al cargar imágenes'); }
  };


  const handleAddImagen = async () => {
    if (!urlInput.trim()) return;
    try {
      let targetId = informeId;
      if (!targetId) {
        const res = await createInforme(id_ocupacion);
        targetId = res.id;
        setInformeId(targetId);
        setVersionActiva(res.version || 1);
      }

      // Si es un base64, convertir a archivo y subirlo
      if (urlInput.trim().startsWith('data:image/')) {
        setUploadingImg(true);
        try {
          const file = dataURLtoFile(urlInput.trim(), "imagen_pegada.jpg");
          if (!file) throw new Error('No se pudo convertir base64 a archivo');
          const compressed = await compressImage(file);
          await uploadImagen(targetId, compressed, imagenDesc || null);
          toast.success('Imagen base64 subida y optimizada');
        } finally {
          setUploadingImg(false);
        }
      } else {
        await createImagen(targetId, { url: urlInput, descripcion: imagenDesc || null });
        toast.success('Imagen agregada');
      }

      setUrlInput('');
      setImagenDesc('');
      setHasAuxiliaryChanges(true);
      loadImagenes(targetId);
    } catch (err) {
      console.error(err);
      toast.error('Error al agregar imagen');
    }
  };

  const handleDeleteImagen = async (imgId) => {
    try {
      await deleteImagen(imgId);
      setHasAuxiliaryChanges(true);
      loadImagenes();
    } catch { toast.error('Error al eliminar imagen'); }
  };

  const handleUpdateImagenDescripcion = async (imgId, descripcion) => {
    try {
      await updateImagen(imgId, { descripcion: descripcion || null });
      setImagenes(prev => prev.map(img => img.id === imgId ? { ...img, descripcion } : img));
      setHasAuxiliaryChanges(true);
    } catch {
      toast.error('Error al guardar descripción');
    }
  };

  const handleUploadImagen = async () => {
    const file = selectedFile;
    if (!file) return;
    let targetId = informeId;
    if (!targetId) {
      try {
        const res = await createInforme(id_ocupacion);
        targetId = res.id;
        setInformeId(res.id);
        setVersionActiva(res.version || 1);
      } catch { toast.error('Error al crear informe'); return; }
    }
    setUploadingImg(true);
    try {
      const compressed = await compressImage(file);
      await uploadImagen(targetId, compressed, imagenDesc || null);
      setImagenDesc('');
      setSelectedFile(null);
      setHasAuxiliaryChanges(true);
      toast.success('Imagen subida y optimizada ✓');
      loadImagenes(targetId);
    } catch (err) {
      console.error(err);
      toast.error('Error al subir imagen');
    }
    setUploadingImg(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // ─── Historial ───
  const loadHistorial = async () => {
    if (!informeId) return;
    try {
      const h = await getHistorial(informeId);
      setHistorial(h);
    } catch { /* */ }
  };

  const handleGuardarMontaje = () => {
    if (!montajeData.salon?.trim()) { toast.info('Indica el nombre del salón'); return; }
    const entry = { ...montajeData, salon: montajeData.salon.trim() };
    const editIdx = montajeEditIdx;
    updateDiasByUser((prev) => {
      if (!prev[activeDay]) return prev;
      const newDias = [...prev];
      const currentMontajes = [...(newDias[activeDay].montaje || [])];
      if (editIdx !== null) {
        currentMontajes[editIdx] = entry;
      } else {
        currentMontajes.push(entry);
      }
      newDias[activeDay] = { ...newDias[activeDay], montaje: currentMontajes };
      return newDias;
    });
    setMontajeData({});
    setMontajeEditIdx(null);
    toast.success(editIdx !== null ? 'Montaje actualizado' : 'Montaje agregado');
  };

  const editarMontaje = (idx) => {
    setMontajeData({ ...(dias[activeDay].montaje[idx] || {}) });
    setMontajeEditIdx(idx);
  };

  const eliminarMontaje = (idx) => {
    updateDiasByUser((prev) => {
      if (!prev[activeDay]) return prev;
      const newDias = [...prev];
      newDias[activeDay] = {
        ...newDias[activeDay],
        montaje: (newDias[activeDay].montaje || []).filter((_, i) => i !== idx),
      };
      return newDias;
    });
    if (montajeEditIdx === idx) { setMontajeData({}); setMontajeEditIdx(null); }
    toast.success('Montaje eliminado');
  };

  const { setInformeActions } = useContext(InformeActionsContext) || {};

  const posTopbarEl = useMemo(() => (
    <div className="pos-topbar">
      <button onClick={() => navigate(-1)} className="btn-ghost" data-tooltip="Volver"><IconArrowLeft size={16} /></button>
      <div className="pos-topbar-info">
        <span className="pos-topbar-inst">{evento?.Institucion || 'Cargando...'}</span>
        <span className="pos-topbar-meta">
          <strong>{evento?.Pax || '?'}</strong> pax · {evento?.Salon || '?'} · {evento?.TipoEvento || '?'}
          {evento?.Vendedor && <span> · {evento.Vendedor}</span>}
          {evento?.HoraI && <span> · {evento.HoraI}{evento.HoraF ? `-${evento.HoraF}` : ''}</span>}
          {evento?.NoDoc && <span> · {evento.NoDoc}</span>}
        </span>
      </div>
      <div className="pos-topbar-right">
        <span className="pos-topbar-user">{user?.nombre || user?.email}</span>
        <span className="pos-topbar-ocup">#{id_ocupacion}</span>
        {informeId && user && ['Admin','Vendedor','FrontOffice','Eventos'].includes(user.rol) && (
          <button
            className="pos-topbar-badge"
            onClick={() => setShowReassignModal(true)}
            style={{ background: '#0284c7', color: 'white', cursor: 'pointer', border: 'none', fontSize: '11px', fontWeight: '700', padding: '3px 8px', borderRadius: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}
            title="Reasignar este informe a otro salón del evento"
          >
            <IconRefreshCw size={12} /> Reasignar Salón
          </button>
        )}
        {versionActiva && (
          <button className="pos-topbar-badge" onClick={() => setShowVersionSelector(true)}
            style={{background:'var(--success)',color:'white',cursor:'pointer',border:'none',fontSize:'inherit'}}
            title="Cambiar de versión">
            v{versionActiva} ▼
          </button>
        )}
        {informeId && <span className="pos-topbar-badge">#{informeId}</span>}
      </div>
    </div>
  ), [evento, user, id_ocupacion, versionActiva, informeId, navigate, setShowReassignModal]);

  useEffect(() => {
    if (setInformeActions) {
      setInformeActions(posTopbarEl);
    }
    return () => {
      if (setInformeActions) setInformeActions(null);
    };
  }, [posTopbarEl, setInformeActions]);

  const diaActivo = dias[activeDay] || dias[0];

  // Fechas actuales registradas en la reserva del CRM
  const crmFechas = useMemo(() => {
    return (crmDaysRef.current || []).map(cd => cd.fecha).filter(Boolean);
  }, [dias]);

  // Detectar días del informe cuyas fechas ya no pertenecen a la reserva
  const diasDesfasados = useMemo(() => {
    if (!crmFechas || crmFechas.length === 0) return [];
    return dias
      .map((d, index) => ({ ...d, index }))
      .filter(d => d.fecha && !crmFechas.includes(String(d.fecha).slice(0, 10)));
  }, [dias, crmFechas]);

  // Función ejecutiva para trasladar el contenido de un día desfasado a una fecha válida de la reserva
  const trasladarDiaAFecha = (diaIndex, targetFecha) => {
    const targetCrmSlot = (crmDaysRef.current || []).find(cd => cd.fecha === targetFecha);
    updateDiasByUser(prev => {
      const next = [...prev];
      const source = next[diaIndex];
      if (!source) return prev;

      // Verificar si ya existe otro día con la targetFecha
      const existingTargetIdx = next.findIndex((d, idx) => idx !== diaIndex && String(d.fecha).slice(0, 10) === targetFecha);

      if (existingTargetIdx !== -1) {
        // Si el día destino ya existe pero estaba vacío o casi vacío, adoptar todo el contenido del origen
        const targetDay = next[existingTargetIdx];
        const isTargetEmpty = (targetDay.selectedItems || []).length === 0;
        if (isTargetEmpty) {
          next[existingTargetIdx] = {
            ...source,
            id: targetDay.id || source.id,
            fecha: targetFecha,
            salon: targetCrmSlot?.salon || source.salon || '',
            horario: targetCrmSlot?.horario || source.horario || '',
          };
          next.splice(diaIndex, 1);
        } else {
          // Fusionar ítems y montajes de forma inmutable si ambos tenían contenido
          next[existingTargetIdx] = {
            ...targetDay,
            selectedItems: [...(targetDay.selectedItems || []), ...(source.selectedItems || [])],
            montaje:
              (source.montaje || []).length > 0
                ? [...(targetDay.montaje || []), ...source.montaje]
                : targetDay.montaje || [],
          };
          next.splice(diaIndex, 1);
        }
      } else {
        // Actualizar fecha, salón y horario del día
        next[diaIndex] = {
          ...source,
          fecha: targetFecha,
          salon: targetCrmSlot?.salon || source.salon || '',
          horario: targetCrmSlot?.horario || source.horario || '',
        };
      }

      next.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
      return next;
    });

    toast.success(`Día trasladado exitosamente al ${targetFecha}. Haz clic en "Guardar" para confirmar.`);
  };

  if (loading) return <p className="status-message">Cargando...</p>;
  if (error && !evento) return <p className="status-message status-error">{error}</p>;

  return (
    <div className="pos-page">
      {saveError && (
        <div
          role="alert"
          style={{
            margin: '12px 16px 0 16px',
            background: '#fef2f2',
            border: '1.5px solid #fecaca',
            borderRadius: '10px',
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            color: '#991b1b',
            fontSize: '13px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <IconAlertCircle size={16} strokeWidth={2} />
            <span>{saveError}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveError(null)}
            aria-label="Cerrar aviso de error"
            style={{
              background: 'transparent',
              border: 'none',
              color: '#991b1b',
              cursor: 'pointer',
              padding: '2px',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <IconX size={14} />
          </button>
        </div>
      )}
      {/* ─── BANNER ASISTENTE DE REPROGRAMACIÓN / DESFASE DE FECHAS ─── */}
      {diasDesfasados.length > 0 && crmFechas.length > 0 && (
        <div style={{
          margin: '12px 16px 0 16px',
          background: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)',
          border: '1.5px solid #fde68a',
          borderRadius: '12px',
          padding: '12px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          boxShadow: '0 2px 8px rgba(217, 119, 6, 0.08)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '34px', height: '34px', borderRadius: '8px',
              background: '#fef3c7', color: '#d97706',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              border: '1px solid #fde68a', flexShrink: 0
            }}>
              <IconAlertCircle size={18} strokeWidth={2.2} />
            </div>
            <div>
              <div style={{ fontSize: '13px', fontWeight: '800', color: '#92400e' }}>
                Desfase de fechas detectado en el informe
              </div>
              <div style={{ fontSize: '12px', color: '#b45309', marginTop: '2px' }}>
                Este informe contiene días configurados para fechas que ya no están en la reserva: <strong>{diasDesfasados.map(d => d.fecha).join(', ')}</strong>.
                {` La reserva en el calendario está fijada para el `}<strong>{crmFechas.join(', ')}</strong>.
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {crmFechas.length > 0 && diasDesfasados.length > 0 && (
              <button
                type="button"
                onClick={() => trasladarDiaAFecha(diasDesfasados[0].index, crmFechas[0])}
                style={{
                  background: 'linear-gradient(135deg, #005954 0%, #0284c7 100%)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '7px 14px',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: '0 2px 6px rgba(2, 132, 199, 0.25)'
                }}
              >
                <IconRefreshCw size={13} />
                Trasladar menú al {crmFechas[0]}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowReassignModal(true)}
              style={{
                background: '#ffffff',
                color: '#78350f',
                border: '1px solid #fde68a',
                borderRadius: '8px',
                padding: '7px 12px',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer'
              }}
            >
              Reasignar Salón / Fecha...
            </button>
          </div>
        </div>
      )}

      {/* ─── DAY TABS ─── */}
      <div className="pos-tabs">
        {dias.map((d, i) => {
          const isDateOrphan = d.fecha && crmFechas.length > 0 && !crmFechas.includes(String(d.fecha).slice(0, 10));
          return (
            <button key={i} className={`pos-tab ${activeDay === i ? 'pos-tab-active' : ''}`} onClick={() => setActiveDay(i)}>
              {d.fecha && <span style={{ color: isDateOrphan ? '#d97706' : '#a855f7', fontWeight: 800, fontSize: '0.85rem' }}>{(() => { const cf = String(d.fecha).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(cf)) return ''; const dt = new Date(cf + 'T12:00:00'); return isNaN(dt.getTime()) ? '' : dt.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }); })()}</span>}
              <span style={{ fontSize: '0.65rem', opacity: 0.6, display: 'block' }}>Día {i + 1}</span>
              {isDateOrphan && (
                <span style={{ fontSize: '0.58rem', background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a', borderRadius: '4px', padding: '1px 4px', fontWeight: '800', marginTop: '1px' }}>
                  Fuera de reserva
                </span>
              )}
              {dias.length > 0 && (
                <span onClick={(e) => {
                  e.stopPropagation();
                  const source = dias[i];
                  const idx = dias.length;
                  const dup = {
                    ...crearDiaVacio(),
                    salon: source.salon || '',
                    horario: source.horario || '',
                    fecha: source.fecha || new Date().toISOString().slice(0, 10),
                    platillo: source.platillo ? { ...source.platillo } : null,
                    platilloDetalle: source.platilloDetalle ? JSON.parse(JSON.stringify(source.platilloDetalle)) : null,
                    selectedItems: source.selectedItems.map(it => ({ ...it, comp_id: Date.now() + Math.random() })),
                    menuAsignado: source.menuAsignado ? { ...source.menuAsignado } : null,
                    montaje: JSON.parse(JSON.stringify(source.montaje || [])),
                    alertas: [...(source.alertas || [])],
                    alertaCustom: source.alertaCustom || '',
                    tiempoComida: source.tiempoComida || null,
                  };
                  updateDiasByUser((prev) => [...prev, dup]);
                  setActiveDay(idx);
                }} title="Duplicar día" style={{
                  display:'inline-flex', alignItems:'center', justifyContent:'center',
                  width:'16px', height:'16px', borderRadius:'50%', cursor:'pointer',
                  color:'var(--text-muted)', fontSize:'0.7rem', lineHeight:1,
                  transition:'all 0.15s ease', marginLeft:'0.1rem', marginRight:'0.1rem',
                }}
                onMouseEnter={e => { e.currentTarget.style.background='var(--primary-bg)'; e.currentTarget.style.color='var(--primary)'; }}
                onMouseLeave={e => { e.currentTarget.style.background='transparent'; e.currentTarget.style.color='var(--text-muted)'; }}
                >
                  <IconCopy size={12} strokeWidth={2} />
                </span>
              )}
              {dias.length > 1 && <span className="pos-tab-close" onClick={(e) => { e.stopPropagation(); removeDia(i); }}><IconX size={12} /></span>}
            </button>
          );
        })}
        <button className="pos-tab pos-tab-add" onClick={addDia}><IconPlus size={14} /> Día</button>
      </div>

      {/* ─── CUERPO: 3 COLUMNAS ─── */}
      <div className="pos-body-3col">
        {/* COLUMNA IZQUIERDA: TICKET */}
        <ConstructorTicketPanel activeDay={activeDay} cambiarItem={cambiarItem} crmFechas={crmFechas} diaActivo={diaActivo} dias={dias} dragIdx={dragIdx} dragOverIdx={dragOverIdx} eliminarItem={eliminarItem} handleDragEnd={handleDragEnd} handleDragOver={handleDragOver} handleDragStart={handleDragStart} handleDrop={handleDrop} handleItemTiempoComida={handleItemTiempoComida} informeId={informeId} openTcPopover={openTcPopover} salonesList={salonesList} setDias={updateDiasByUser} setOpenTcPopover={setOpenTcPopover} setShowOrdenModal={setShowOrdenModal} trasladarDiaAFecha={trasladarDiaAFecha} />

        {/* COLUMNA CENTRO: CATEGORÍAS */}
        <div className="pos-categorias">
          <div className="pos-cat-grid">
            {CATEGORIAS.map(cat => (
              <button
                key={cat.id}
                className={`pos-cat-btn ${categoriaActiva === cat.id ? 'pos-cat-btn-active' : ''}`}
                style={categoriaActiva === cat.id ? { background: cat.color, borderColor: cat.color } : {}}
                onClick={() => setCategoriaActiva(cat.id)}
              >
                <span className="pos-cat-icon">{cat.icon}</span>
                <span className="pos-cat-label">{cat.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* COLUMNA DERECHA: ELEMENTOS */}
        <ConstructorElementsPanel activeDay={activeDay} categoriaActiva={categoriaActiva} configEquipos={configEquipos} configMesas={configMesas} configSillas={configSillas} configTiposMontaje={configTiposMontaje} diaActivo={diaActivo} dias={dias} editarMontaje={editarMontaje} elementosFiltrados={elementosFiltrados} eliminarMontaje={eliminarMontaje} fileInputRef={fileInputRef} handleAddImagen={handleAddImagen} handleDeleteImagen={handleDeleteImagen} handleGuardarMontaje={handleGuardarMontaje} handleUpdateImagenDescripcion={handleUpdateImagenDescripcion} handleUploadImagen={handleUploadImagen} imagenDesc={imagenDesc} imagenes={imagenes} montajeData={montajeData} montajeEditIdx={montajeEditIdx} previewUrl={previewUrl} salonesList={salonesList} searchElemento={searchElemento} seleccionarMenu={seleccionarMenu} seleccionarPlatillo={seleccionarPlatillo} selectedFile={selectedFile} setDias={updateDiasByUser} setImagenDesc={setImagenDesc} setLightboxIndex={setLightboxIndex} setLightboxOpen={setLightboxOpen} setMontajeData={setMontajeData} setMontajeEditIdx={setMontajeEditIdx} setNewIngNombre={setNewIngNombre} setNewIngTipo={setNewIngTipo} setSearchElemento={setSearchElemento} setSelectedFile={setSelectedFile} setShowNewIngModal={setShowNewIngModal} setUrlInput={setUrlInput} toggleIngrediente={toggleIngrediente} uploadingImg={uploadingImg} urlInput={urlInput} />
      </div>

      {/* ─── BOTTOM ACTIONS ─── */}
      {(() => {
        const hasPendingMontaje = hasPendingMontajeDraft(montajeData);
        const hasChanges =
          !loading &&
          !loadingVersion &&
          (hasAuxiliaryChanges ||
            hasPendingMontaje ||
            (Boolean(initialDiasSnapshot) && JSON.stringify(dias) !== initialDiasSnapshot));
        const saveDisabled = loading || loadingVersion || saving;
        const saveLabel = loadingVersion
          ? 'Cargando versión...'
          : saving
            ? 'Guardando...'
            : informeId
              ? 'Guardar'
              : 'Crear Informe';

        return (
          <div className="pos-bottom-actions">
            <button className="pos-bottom-btn" onClick={async () => {
              if (!informeId) { toast.info('Guarda primero el informe'); return; }
              await loadHistorial();
              setModalHistorial(true);
            }}>
              <IconHistory size={15} /> Historial
            </button>
            <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '0.65rem', flexShrink: 0 }}>
              {hasChanges && !saving && (
                <span
                  className="pos-unsaved-indicator"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    color: '#b45309',
                    background: '#fffbeb',
                    border: '1px solid #fde68a',
                    borderRadius: '999px',
                    padding: '0.2rem 0.6rem',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#f59e0b', flexShrink: 0 }} />
                  {hasPendingMontaje ? 'Montaje y cambios sin guardar' : 'Cambios sin guardar'}
                </span>
              )}
              <button
                className="pos-bottom-btn pos-bottom-btn-primary"
                onClick={handleSaveFullInforme}
                disabled={saveDisabled}
                style={{
                  marginLeft: 0,
                  opacity: saveDisabled ? 0.6 : 1,
                  cursor: saveDisabled ? 'not-allowed' : 'pointer',
                  boxShadow: saveDisabled ? 'none' : undefined
                }}
              >
                <IconFileText size={15} /> {saveLabel}
              </button>
            </div>
          </div>
        );
      })()}

      {/* ─── MODAL CREAR INGREDIENTE RÁPIDO ─── */}
      <ConstructorModals agregarItem={agregarItem} cargarVersion={cargarVersion} creatingIng={creatingIng} handleCreateIngrediente={handleCreateIngrediente} historial={historial} modalHistorial={modalHistorial} modalNotas={modalNotas} modalOpc={modalOpc} modalOpciones={modalOpciones} modalPrep={modalPrep} modalQty={modalQty} newIngNombre={newIngNombre} newIngTipo={newIngTipo} opcionesIng={opcionesIng} setModalHistorial={setModalHistorial} setModalNotas={setModalNotas} setModalOpc={setModalOpc} setModalOpciones={setModalOpciones} setModalPrep={setModalPrep} setModalQty={setModalQty} setNewIngNombre={setNewIngNombre} setNewIngTipo={setNewIngTipo} setShowNewIngModal={setShowNewIngModal} setShowVersionSelector={setShowVersionSelector} showNewIngModal={showNewIngModal} showVersionSelector={showVersionSelector} versiones={versiones} />

      {/* ─── MODAL ORDEN DE TIEMPOS DE COMIDA ─── */}
      {showOrdenModal && (
        <OrdenTiemposEditor
          onClose={() => setShowOrdenModal(false)}
          onSaved={(newOrder) => {
            setCustomTiempoComidaOrder(newOrder);
            setHasAuxiliaryChanges(true);
          }}
        />
      )}

      <SettingsChecklist />

      {/* ─── VISOR CARRUSEL LIGHTBOX (Móvil y Desktop) ─── */}
      <ImageLightboxModal
        images={imagenes}
        initialIndex={lightboxIndex}
        isOpen={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
      />

      <ReassignSalonModal
        isOpen={showReassignModal}
        informeId={informeId}
        currentSalon={diaActivo?.salon || evento?.Salon || ''}
        currentOcupacionId={id_ocupacion}
        activeDia={diaActivo ? {
          id: diaActivo.id ?? null,
          fecha: String(diaActivo.fecha || '').slice(0, 10),
          salon: diaActivo.salon || '',
          numeroDia: activeDay + 1,
          itemsCount: Array.isArray(diaActivo.selectedItems) ? diaActivo.selectedItems.length : 0,
        } : null}
        dias={(dias || []).map((d, idx) => ({
          id: d?.id ?? null,
          fecha: String(d?.fecha || '').slice(0, 10),
          salon: d?.salon || '',
          numeroDia: idx + 1,
          itemsCount: Array.isArray(d?.selectedItems) ? d.selectedItems.length : 0,
        }))}
        onClose={() => setShowReassignModal(false)}
        onReassigned={(newInfo) => {
          userEditedRef.current = false;
          setInitialDiasSnapshot('');
          setHasAuxiliaryChanges(false);
          const targetSlot = newInfo?.targetSlotId || id_ocupacion;
          if (targetSlot && targetSlot !== id_ocupacion) {
            lastLoadedOcupacionRef.current = null;
            navigate(`/informe/pos/${targetSlot}`, { replace: true });
          } else {
            loadAll(targetSlot || id_ocupacion);
          }
        }}
      />
    </div>
  );
}

