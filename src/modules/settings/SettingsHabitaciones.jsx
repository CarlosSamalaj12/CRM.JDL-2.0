import React, { useState, useEffect } from 'react';
import {
  Bed,
  PhoneCall,
  Users,
  CreditCard,
  MessageSquare,
  Target,
  Layers,
  Plus,
  Edit2,
  Trash2,
  ShieldAlert,
  Lock,
  Image as ImageIcon,
  Tag,
  Megaphone
} from 'lucide-react';
import {
  getCatalogosHabitacionesApi,
  getCatalogoItemUsageApi,
  createCatalogoHabitacionApi,
  updateCatalogoHabitacionApi,
  deleteCatalogoHabitacionApi,
  getMetasHabitacionesApi,
  updateMetasHabitacionesApi,
  uploadPromocionImagenApi
} from '../../services/habitacionesService';
import { loadState } from '../../services/stateService';
import { toast } from '../../utils/toast';
import '../habitaciones/habitaciones.css';
import SettingsHabitacionesCatalogForm from './habitaciones/SettingsHabitacionesCatalogForm';
import SettingsHabitacionesMetasTab from './habitaciones/SettingsHabitacionesMetasTab';
import SettingsHabitacionesDeleteModal from './habitaciones/SettingsHabitacionesDeleteModal';

const TABS = [
  {
    id: 'medios_contacto',
    label: 'Medios de Contacto',
    icon: PhoneCall,
    color: '#0284c7', // Sky Blue
    bgActive: '#f0f9ff',
    borderActive: '#38bdf8',
    bgBadge: '#e0f2fe',
    badgeColor: '#0369a1'
  },
  {
    id: 'tipos_habitacion',
    label: 'Tipos de Habitación',
    icon: Bed,
    color: '#059669', // Emerald
    bgActive: '#ecfdf5',
    borderActive: '#34d399',
    bgBadge: '#d1fae5',
    badgeColor: '#047857'
  },
  {
    id: 'modulos',
    label: 'Módulos / Sectores',
    icon: Layers,
    color: '#7c3aed', // Purple / Violet
    bgActive: '#f5f3ff',
    borderActive: '#a78bfa',
    bgBadge: '#ede9fe',
    badgeColor: '#6d28d9'
  },
  {
    id: 'tipos_cliente',
    label: 'Segmentos de Cliente',
    icon: Users,
    color: '#d97706', // Amber
    bgActive: '#fffbeb',
    borderActive: '#fbbf24',
    bgBadge: '#fef3c7',
    badgeColor: '#b45309'
  },
  {
    id: 'formas_pago',
    label: 'Formas de Pago',
    icon: CreditCard,
    color: '#0d9488', // Teal
    bgActive: '#f0fdfa',
    borderActive: '#2dd4bf',
    bgBadge: '#ccfbf1',
    badgeColor: '#0f766e'
  },
  {
    id: 'plantillas',
    label: 'Plantillas Mensajes',
    icon: MessageSquare,
    color: '#e11d48', // Rose
    bgActive: '#fff1f2',
    borderActive: '#fb7185',
    bgBadge: '#ffe4e6',
    badgeColor: '#be123c'
  },
  {
    id: 'metas',
    label: 'Metas de Habitaciones',
    icon: Target,
    color: '#4f46e5', // Indigo
    bgActive: '#eef2ff',
    borderActive: '#818cf8',
    bgBadge: '#e0e7ff',
    badgeColor: '#4338ca'
  },
];

export default function SettingsHabitaciones({ inline, onBack }) {
  const [activeTab, setActiveTab] = useState('medios_contacto');
  const currentTab = TABS.find(t => t.id === activeTab) || TABS[0];
  const [catalogItems, setCatalogItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Modal / Edición de Catálogo
  const [isEditing, setIsEditing] = useState(false);
  const [editFormData, setEditFormData] = useState({
    id: null,
    nombre: '',
    descripcion: '',
    tarifa_base: 0,
    orden: 0,
    activo: 1,
    tipo_plantilla: 'confirmacion',
    plantilla_whatsapp: '',
    plantilla_correo_asunto: '',
    plantilla_correo_cuerpo: '',
    imagen_url: ''
  });

  // Modal de Eliminación con Verificación de Integridad
  const [deleteModal, setDeleteModal] = useState({
    isOpen: false,
    item: null,
    loading: false,
    checkingUsage: false,
    usageCount: 0
  });

  // Metas
  const today = new Date();
  const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [globalMonto, setGlobalMonto] = useState(0);
  const [vendedoresMetas, setVendedoresMetas] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [savingMetas, setSavingMetas] = useState(false);

  useEffect(() => {
    if (activeTab === 'metas') {
      loadMetasData();
    } else {
      loadCatalogData(activeTab);
    }
  }, [activeTab, selectedMonth]);

  const loadCatalogData = async (cat) => {
    setLoading(true);
    try {
      const data = await getCatalogosHabitacionesApi(cat);
      setCatalogItems(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Error cargando catálogo:', err);
      toast.error('Error al cargar elementos del catálogo');
    } finally {
      setLoading(false);
    }
  };

  const loadMetasData = async () => {
    setLoading(true);
    try {
      const [metasRes, stateData] = await Promise.all([
        getMetasHabitacionesApi(selectedMonth),
        loadState()
      ]);

      const users = (stateData?.users || []).filter(u => {
        const role = String(u.role || '').toLowerCase();
        return role === 'vendedor' || role === 'admin' || role === 'recepcionista';
      });
      setAllUsers(users);

      setGlobalMonto(Number(metasRes?.globalMonto || 0));

      const vMap = new Map();
      (metasRes?.vendedores || []).forEach(v => {
        vMap.set(String(v.id_usuario), Number(v.monto || 0));
      });

      const initialVendedores = users.map(u => ({
        id_usuario: String(u.id),
        nombre: u.name,
        monto: vMap.get(String(u.id)) || 0
      }));
      setVendedoresMetas(initialVendedores);
    } catch (err) {
      console.error('Error cargando metas:', err);
      toast.error('Error al cargar metas de habitaciones');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenAdd = () => {
    setEditFormData({
      id: null,
      nombre: '',
      descripcion: '',
      tarifa_base: 0,
      orden: (catalogItems.length + 1) * 10,
      activo: 1,
      tipo_plantilla: 'confirmacion',
      plantilla_whatsapp: '',
      plantilla_correo_asunto: '',
      plantilla_correo_cuerpo: '',
      imagen_url: ''
    });
    setIsEditing(true);
  };

  const handleOpenEdit = (item) => {
    setEditFormData({
      id: item.id,
      nombre: item.nombre || '',
      descripcion: item.descripcion || '',
      tarifa_base: Number(item.tarifa_base || 0),
      orden: Number(item.orden || 0),
      activo: item.activo !== 0 && item.activo !== false ? 1 : 0,
      tipo_plantilla: item.tipo_plantilla || 'confirmacion',
      plantilla_whatsapp: item.plantilla_whatsapp || '',
      plantilla_correo_asunto: item.plantilla_correo_asunto || '',
      plantilla_correo_cuerpo: item.plantilla_correo_cuerpo || '',
      imagen_url: item.imagen_url || ''
    });
    setIsEditing(true);
  };

  const handleUploadFlyer = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploadingImage(true);
      const res = await uploadPromocionImagenApi(file);
      const url = res?.url || res?.data?.url;
      if (url) {
        setEditFormData(prev => ({ ...prev, imagen_url: url }));
        toast.success('Flyer promocional cargado exitosamente ✓');
      }
    } catch (err) {
      console.error('Error subiendo imagen:', err);
      toast.error('Error al subir la imagen');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleSaveCatalogItem = async (e) => {
    e.preventDefault();
    if (!editFormData.nombre.trim()) {
      toast.error('El nombre es requerido');
      return;
    }

    try {
      const payload = {
        ...editFormData,
        tarifa_base: parseFloat(editFormData.tarifa_base) || 0,
        orden: parseInt(editFormData.orden, 10) || 0
      };
      if (editFormData.id) {
        await updateCatalogoHabitacionApi(activeTab, editFormData.id, payload);
        toast.success('Elemento actualizado correctamente');
      } else {
        await createCatalogoHabitacionApi(activeTab, payload);
        toast.success('Elemento agregado al catálogo');
      }
      setIsEditing(false);
      loadCatalogData(activeTab);
    } catch (err) {
      console.error('Error guardando elemento:', err);
      toast.error('Error al guardar el elemento');
    }
  };

  const handleOpenDeleteModal = async (item) => {
    const directUsage = Number(item.usage_count || 0);
    setDeleteModal({
      isOpen: true,
      item,
      loading: false,
      checkingUsage: true,
      usageCount: directUsage
    });

    try {
      const res = await getCatalogoItemUsageApi(activeTab, item.id);
      const usageRes = res?.data || res;
      const serverUsage = Number(usageRes?.usageCount !== undefined ? usageRes.usageCount : directUsage);
      setDeleteModal(prev => ({
        ...prev,
        checkingUsage: false,
        usageCount: serverUsage
      }));
    } catch {
      setDeleteModal(prev => ({
        ...prev,
        checkingUsage: false
      }));
    }
  };

  const handleCloseDeleteModal = () => {
    if (deleteModal.loading) return;
    setDeleteModal({
      isOpen: false,
      item: null,
      loading: false,
      checkingUsage: false,
      usageCount: 0
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteModal.item) return;
    setDeleteModal(prev => ({ ...prev, loading: true }));
    try {
      await deleteCatalogoHabitacionApi(activeTab, deleteModal.item.id);
      toast.success(`"${deleteModal.item.nombre}" eliminado exitosamente`);
      handleCloseDeleteModal();
      loadCatalogData(activeTab);
    } catch (err) {
      console.error('Error desactivando elemento:', err);
      const errMsg = err?.response?.data?.message || err?.message || 'Error al eliminar el elemento del catálogo';
      toast.error(errMsg);
      setDeleteModal(prev => ({ ...prev, loading: false }));
    }
  };

  const handleSaveMetas = async (e) => {
    e.preventDefault();
    setSavingMetas(true);
    try {
      await updateMetasHabitacionesApi({
        mes: selectedMonth,
        globalMonto: Number(globalMonto || 0),
        vendedoresMetas: vendedoresMetas.map(v => ({
          id_usuario: v.id_usuario,
          monto: Number(v.monto || 0)
        }))
      });
      toast.success('Metas de habitaciones guardadas exitosamente');
    } catch (err) {
      console.error('Error guardando metas:', err);
      toast.error('Error al guardar metas');
    } finally {
      setSavingMetas(false);
    }
  };

  const handleInsertVariable = (varName, field) => {
    setEditFormData(prev => ({
      ...prev,
      [field]: (prev[field] || '') + ' ' + varName
    }));
  };

  return (
    <div style={{ maxWidth: 960, margin: '0 auto', width: '100%' }}>
      <div style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: 16,
        padding: '24px 28px',
        boxShadow: '0 4px 20px -2px rgba(15,23,42,0.06)'
      }}>
        {/* Cabecera */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 18, borderBottom: '1px solid #f1f5f9' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: currentTab.bgActive,
              color: currentTab.color,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: `0 2px 8px ${currentTab.color}25`,
              transition: 'all 0.2s ease'
            }}>
              {React.createElement(currentTab.icon, { size: 22, strokeWidth: 2.4 })}
            </div>
            <div>
              <div style={{ fontSize: 16, fontWeight: 900, color: '#0f172a', letterSpacing: '-0.01em' }}>
                Centro de Configuración de Habitaciones
              </div>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                Administra los catálogos comerciales, tarifas, plantillas de contacto y metas mensuales de hospedaje
              </div>
            </div>
          </div>
          {inline && onBack && (
            <button
              type="button"
              onClick={onBack}
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                padding: '6px 14px',
                fontSize: 12,
                fontWeight: 700,
                color: '#475569',
                cursor: 'pointer'
              }}
            >
              Volver
            </button>
          )}
        </div>

        {/* Sub-Pestañas Bento con Colores Temáticos Diferenciados */}
        <div style={{
          display: 'flex',
          gap: 10,
          overflowX: 'auto',
          padding: '16px 4px 20px 4px',
          borderBottom: '1px solid #f1f5f9',
          scrollbarWidth: 'thin',
          WebkitOverflowScrolling: 'touch'
        }}>
          {TABS.map(tab => {
            const IconComp = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => { setActiveTab(tab.id); setIsEditing(false); }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 18px',
                  borderRadius: 12,
                  fontSize: 13,
                  fontWeight: 800,
                  letterSpacing: '-0.01em',
                  lineHeight: '1.2',
                  border: isActive ? `2px solid ${tab.color}` : '1px solid #e2e8f0',
                  background: isActive ? tab.bgActive : '#ffffff',
                  color: isActive ? tab.color : '#475569',
                  cursor: 'pointer',
                  transition: 'all 0.18s cubic-bezier(0.16, 1, 0.3, 1)',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  boxSizing: 'border-box',
                  boxShadow: isActive ? `0 3px 12px ${tab.color}25` : '0 1px 2px rgba(15,23,42,0.03)',
                  outline: 'none'
                }}
              >
                <div style={{
                  width: 26,
                  height: 26,
                  borderRadius: 8,
                  background: isActive ? tab.bgBadge : '#f1f5f9',
                  color: isActive ? tab.color : '#64748b',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  transition: 'all 0.18s ease'
                }}>
                  <IconComp size={15} strokeWidth={2.4} />
                </div>
                <span style={{ whiteSpace: 'nowrap', display: 'inline-block' }}>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Contenido Pestaña */}
        <div style={{ marginTop: 20 }}>
          {activeTab !== 'metas' ? (
            <div>
              {/* Barra de acción de catálogo */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <span style={{ fontSize: 13, fontWeight: 800, color: '#334155' }}>
                  {catalogItems.length} elementos registrados en {currentTab.label}
                </span>
                <button
                  type="button"
                  onClick={handleOpenAdd}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    background: currentTab.color,
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: 8,
                    padding: '9px 18px',
                    fontSize: 12,
                    fontWeight: 800,
                    cursor: 'pointer',
                    boxShadow: `0 2px 8px ${currentTab.color}35`
                  }}
                >
                  <Plus size={15} />
                  <span>+ Agregar a {currentTab.label}</span>
                </button>
              </div>


              <SettingsHabitacionesCatalogForm
                isEditing={isEditing}
                handleSaveCatalogItem={handleSaveCatalogItem}
                editFormData={editFormData}
                setEditFormData={setEditFormData}
                activeTab={activeTab}
                uploadingImage={uploadingImage}
                handleUploadFlyer={handleUploadFlyer}
                handleInsertVariable={handleInsertVariable}
                setIsEditing={setIsEditing}
                currentTab={currentTab}
              />

              {/* Tabla de Catálogos */}
              <div style={{ border: '1px solid #e2e8f0', borderRadius: 12, overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                      <th style={{ padding: '10px 14px', color: '#475569', fontWeight: 800 }}>Nombre</th>
                      {activeTab === 'tipos_habitacion' && (
                        <th style={{ padding: '10px 14px', color: '#475569', fontWeight: 800 }}>Tarifa Base</th>
                      )}
                      <th style={{ padding: '10px 14px', color: '#475569', fontWeight: 800 }}>Descripción</th>
                      <th style={{ padding: '10px 14px', color: '#475569', fontWeight: 800 }}>Orden</th>
                      <th style={{ padding: '10px 14px', color: '#475569', fontWeight: 800 }}>Estado</th>
                      <th style={{ padding: '10px 14px', color: '#475569', fontWeight: 800, textAlign: 'right' }}>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {catalogItems.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ padding: 24, textAlign: 'center', color: '#94a3b8' }}>
                          No hay elementos en este catálogo. Haz clic en "+ Agregar Elemento" para crear el primero.
                        </td>
                      </tr>
                    ) : (
                      catalogItems.map(item => (
                        <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '10px 14px', color: '#0f172a' }}>
                            <div style={{ fontWeight: 700, fontSize: 13 }}>{item.nombre}</div>
                            {activeTab === 'plantillas' && (
                              <div style={{ display: 'flex', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                                <span style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  fontSize: 10,
                                  fontWeight: 800,
                                  padding: '2px 7px',
                                  borderRadius: 5,
                                  background: item.tipo_plantilla === 'promocion' ? '#fff1f2' : '#eff6ff',
                                  color: item.tipo_plantilla === 'promocion' ? '#be123c' : '#2563eb',
                                  border: item.tipo_plantilla === 'promocion' ? '1px solid #fecdd3' : '1px solid #bfdbfe'
                                }}>
                                  {item.tipo_plantilla === 'promocion' ? <Megaphone size={10} /> : <Tag size={10} />}
                                  <span>{item.tipo_plantilla === 'promocion' ? 'Promoción / Marketing' : 'Confirmación'}</span>
                                </span>
                                {item.imagen_url && (
                                  <span style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    fontSize: 10,
                                    fontWeight: 800,
                                    padding: '2px 7px',
                                    borderRadius: 5,
                                    background: '#ecfdf5',
                                    color: '#059669',
                                    border: '1px solid #a7f3d0'
                                  }}>
                                    <ImageIcon size={10} />
                                    <span>Flyer Adjunto</span>
                                  </span>
                                )}
                              </div>
                            )}
                            {Number(item.usage_count) > 0 && (
                              <div style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                marginTop: 3,
                                fontSize: 10,
                                fontWeight: 800,
                                color: '#0369a1',
                                background: '#f0f9ff',
                                border: '1px solid #bae6fd',
                                padding: '1px 6px',
                                borderRadius: 4
                              }}>
                                <Lock size={10} strokeWidth={2.4} />
                                <span>{item.usage_count} reserva(s) vinculadas</span>
                              </div>
                            )}
                          </td>
                          {activeTab === 'tipos_habitacion' && (
                            <td style={{ padding: '10px 14px', fontWeight: 800, color: '#059669' }}>
                              Q {Number(item.tarifa_base || 0).toFixed(2)}
                            </td>
                          )}
                          <td style={{ padding: '10px 14px', color: '#64748b', fontSize: 12 }}>
                            {item.descripcion || '—'}
                          </td>
                          <td style={{ padding: '10px 14px', color: '#64748b', fontSize: 12 }}>
                            {item.orden || 0}
                          </td>
                          <td style={{ padding: '10px 14px' }}>
                            <span style={{
                              fontSize: 10,
                              fontWeight: 800,
                              padding: '2px 8px',
                              borderRadius: 999,
                              background: item.activo ? '#ecfdf5' : '#f1f5f9',
                              color: item.activo ? '#059669' : '#64748b'
                            }}>
                              {item.activo ? 'Activo' : 'Inactivo'}
                            </span>
                          </td>
                          <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(item)}
                              style={{ background: 'none', border: 'none', color: '#0284c7', cursor: 'pointer', marginRight: 8, padding: 4 }}
                              title="Editar"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenDeleteModal(item)}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: Number(item.usage_count) > 0 ? '#64748b' : '#ef4444',
                                cursor: 'pointer',
                                padding: 4
                              }}
                              title={Number(item.usage_count) > 0 ? `Protegido: utilizado en ${item.usage_count} reserva(s)` : 'Eliminar elemento'}
                            >
                              {Number(item.usage_count) > 0 ? <ShieldAlert size={15} /> : <Trash2 size={14} />}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <SettingsHabitacionesMetasTab
              handleSaveMetas={handleSaveMetas}
              selectedMonth={selectedMonth}
              setSelectedMonth={setSelectedMonth}
              globalMonto={globalMonto}
              setGlobalMonto={setGlobalMonto}
              vendedoresMetas={vendedoresMetas}
              setVendedoresMetas={setVendedoresMetas}
              savingMetas={savingMetas}
              currentTab={currentTab}
            />
          )}
        </div>
      </div>

      <SettingsHabitacionesDeleteModal
        deleteModal={deleteModal}
        tabLabel={currentTab.label}
        handleCloseDeleteModal={handleCloseDeleteModal}
        handleConfirmDelete={handleConfirmDelete}
      />
    </div>
  );
}
