import { calculateDueDate, emptyCompanyDraft, emptyManagerDraft } from '../../quoteModal/quoteModalUtils';
import { saveCompanyApi, saveQuickManagerApi } from '../../../../../services/stateService';
import toast from 'react-hot-toast';
import { useMemo } from 'react';

export default function useQuoteCompanyManagement({ companies, companyDraft, companyDraftActive, companyDraftId, companyManagersDraft, companySearchQuery, companySearchSubmitted, creatingCompany, editingManagerId, localSwal, managerDraft, quickManagerDraft, quote, setCompanies, setCompanyDraft, setCompanyDraftActive, setCompanyDraftId, setCompanyManagersDraft, setCompanySearchQuery, setCompanySearchSubmitted, setCreatingCompany, setEditingManagerId, setManagerDraft, setQuickManagerDraft, setQuote, setSavingQuickManager, setShowCompanyResults, setShowCreateCompanyModal, setShowQuickManagerModal }) {
  const filteredCompanies = useMemo(() => {
    const term = companySearchSubmitted.trim().toLowerCase();
    if (!term) return [];
    return companies.filter(c => c.name?.toLowerCase().includes(term) || c.nit?.toLowerCase().includes(term)).slice(0, 8);
  }, [companySearchSubmitted, companies]);
  const selectedQuoteCompany = useMemo(() => {
    if (quote.companyId) {
      const byId = companies.find(c => String(c.id || '').trim() === String(quote.companyId).trim());
      if (byId) {
        // Protección contra colisión de IDs heredados (ej. ID 10/100/1000 que pertenecía a otro cliente):
        // Si el evento ya tiene un quote.companyName explícito y difiere del nombre de la empresa del ID,
        // no forzar la empresa del ID colisionado sino buscar por nombre o devolver null.
        if (quote.companyName && String(byId.name || '').trim().toLowerCase() !== String(quote.companyName).trim().toLowerCase()) {
          const byName = companies.find(c => String(c.name || '').trim().toLowerCase() === String(quote.companyName).trim().toLowerCase());
          if (byName) return byName;
          return null;
        }
        return byId;
      }
    }
    if (quote.companyName) {
      const nameNorm = quote.companyName.trim().toLowerCase();
      const byName = companies.find(c => String(c.name || '').trim().toLowerCase() === nameNorm);
      if (byName) return byName;
    }
    return null;
  }, [companies, quote.companyId, quote.companyName]);

  const applyCompanyManager = (company, managerId) => {
    if (!company) return;
    const managers = Array.isArray(company.managers) ? company.managers : [];
    const targetId = String(managerId || '').trim();
    let manager = null;
    if (targetId && targetId !== '__current_custom__') {
      manager = managers.find(m => String(m.id || '').trim() === targetId)
        || managers.find(m => String(m.name || '').trim().toLowerCase() === targetId.toLowerCase())
        || null;
    }
    if (!manager && (!targetId || targetId === '__current_custom__') && (quote.managerId || quote.contact)) {
      manager = managers.find(m => String(m.id || '').trim() === String(quote.managerId || '').trim())
        || managers.find(m => String(m.name || '').trim().toLowerCase() === String(quote.contact || quote.managerName || '').trim().toLowerCase())
        || null;
    }
    if (!manager && managers.length > 0) {
      manager = managers[0] || null;
    }

    setQuote(prev => ({
      ...prev,
      companyId: company.id || prev.companyId,
      companyName: company.name || prev.companyName,
      contact: manager?.name || company.owner || prev.contact || '',
      email: manager?.email || company.email || prev.email || '',
      phone: manager?.phone || company.phone || prev.phone || '',
      nit: company.nit || prev.nit || '',
      billTo: company.businessName || company.billTo || company.name || prev.billTo || '',
      address: company.address || prev.address || '',
      eventType: company.eventType || prev.eventType || 'Social',
      managerId: manager?.id || (manager ? manager.name : (company.owner ? `mgr_${company.owner}` : '')),
      managerName: manager?.name || company.owner || (prev.managerName || ''),
      dueDate: prev.eventDate ? calculateDueDate(prev.eventDate) : prev.dueDate
    }));
  };

  const handleCompanySelect = (c) => {
    let targetMgrId = '';
    if (Array.isArray(c.managers) && c.managers.length > 0) {
      const matchByName = c.managers.find(m => String(m.name || '').trim().toLowerCase() === String(quote.contact || quote.managerName || '').trim().toLowerCase());
      targetMgrId = matchByName?.id || c.managers[0]?.id || '';
    }
    applyCompanyManager(c, targetMgrId);
    setCompanySearchQuery(c.name);
    setCompanySearchSubmitted('');
    setShowCompanyResults(false);
  };

  const executeCompanySearch = (customTerm) => {
    const term = typeof customTerm === 'string' ? customTerm.trim() : companySearchQuery.trim();
    if (term) {
      setCompanySearchSubmitted(term);
      setShowCompanyResults(true);
    } else {
      setCompanySearchSubmitted('');
      setShowCompanyResults(false);
    }
  };

  const handleCompanySearchKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      executeCompanySearch();
    }
  };

  const handleClearCompanySearch = () => {
    setCompanySearchQuery('');
    setCompanySearchSubmitted('');
    setShowCompanyResults(false);
  };

  const handleUnlinkCompany = () => {
    setQuote(prev => ({
      ...prev,
      companyId: '',
      companyName: '',
      managerId: '',
      managerName: ''
    }));
    setCompanySearchQuery('');
    setCompanySearchSubmitted('');
    setShowCompanyResults(false);
  };

  // Abre el modal para crear una NUEVA empresa (siempre con ID único nuevo)
  const openCreateCompanyModal = () => {
    resetCreateCompanyModal();
    setCompanyDraftId(''); // ID vacío garantiza generar nuevo ID único y no sobreescribir ninguna empresa existente
    const initialManagers = (quote.contact || quote.managerName) ? [{
      id: `mgr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: quote.contact || quote.managerName || '',
      phone: quote.phone || '',
      email: quote.email || '',
      address: quote.address || ''
    }] : [];
    const seedName = companySearchSubmitted.trim() || companySearchQuery.trim() || quote.companyName || '';
    setCompanyDraft({
      ...emptyCompanyDraft,
      name: seedName,
      businessName: seedName,
      owner: quote.contact || quote.managerName || '',
      email: quote.email || '',
      phone: quote.phone || '',
      nit: quote.nit || '',
      address: quote.address || '',
      eventType: quote.eventType || 'Social'
    });
    setCompanyManagersDraft(initialManagers);
    setManagerDraft(emptyManagerDraft);
    setEditingManagerId('');
    setCompanyDraftActive(true);
    setShowCreateCompanyModal(true);
  };

  // Abre el modal para EDITAR explícitamente la empresa actual seleccionada
  const openEditCompanyModal = (targetComp = null) => {
    const existing = targetComp || selectedQuoteCompany;
    if (!existing) return;
    setCompanyDraftId(existing.id || '');
    setCompanyDraft({
      name: existing.name || '',
      owner: existing.owner || '',
      email: existing.email || '',
      nit: existing.nit || '',
      businessName: existing.businessName || existing.billTo || existing.name || '',
      eventType: existing.eventType || 'Social',
      address: existing.address || '',
      phone: existing.phone || '',
      notes: existing.notes || ''
    });
    setCompanyDraftActive(existing.active !== false);
    setCompanyManagersDraft(Array.isArray(existing.managers) ? existing.managers.map(m => ({ ...m })) : []);
    setManagerDraft(emptyManagerDraft);
    setEditingManagerId('');
    setShowCreateCompanyModal(true);
  };

  // Agrega un encargado rápidamente a la empresa actualmente seleccionada
  const handleSaveQuickManager = async () => {
    const targetComp = selectedQuoteCompany;
    if (!targetComp) {
      toast.error('Primero selecciona o crea una empresa.');
      return;
    }
    const name = quickManagerDraft.name.trim();
    if (!name) {
      toast.error('El nombre del encargado es obligatorio.');
      return;
    }
    setSavingQuickManager(true);
    try {
      const newManager = {
        id: `mgr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        phone: quickManagerDraft.phone.trim(),
        email: quickManagerDraft.email.trim(),
        address: quickManagerDraft.address.trim()
      };
      const savedManager = await saveQuickManagerApi(targetComp.id, newManager);
      const existingManagers = Array.isArray(targetComp.managers) ? targetComp.managers : [];
      const updatedComp = {
        ...targetComp,
        owner: targetComp.owner || name,
        managers: [...existingManagers.filter(m => String(m.id) !== String(savedManager.id)), savedManager]
      };
      setCompanies(prev => prev.map(c => String(c.id).trim() === String(targetComp.id).trim() ? updatedComp : c));
      applyCompanyManager(updatedComp, savedManager.id);
      setShowQuickManagerModal(false);
      setQuickManagerDraft({ name: '', phone: '', email: '', address: '' });
      toast.success(`Encargado "${name}" agregado a ${updatedComp.name}`);
    } catch (err) {
      console.error('Error guardando encargado rápido:', err);
      toast.error('Error al guardar el encargado.');
    } finally {
      setSavingQuickManager(false);
    }
  };

  const resetCreateCompanyModal = () => {
    setShowCreateCompanyModal(false);
    setCompanyDraftId('');
    setCompanyDraft(emptyCompanyDraft);
    setCompanyDraftActive(true);
    setCompanyManagersDraft([]);
    setManagerDraft(emptyManagerDraft);
    setEditingManagerId('');
  };

  const handleCompanyDraftSelect = (companyId) => {
    setCompanyDraftId(companyId);
    const selected = companies.find(c => String(c.id || '') === String(companyId || ''));
    if (!selected) {
      setCompanyDraft(emptyCompanyDraft);
      setCompanyManagersDraft([]);
      setManagerDraft(emptyManagerDraft);
      setEditingManagerId('');
      setCompanyDraftActive(true);
      return;
    }
    setCompanyDraft({
      name: selected.name || '',
      owner: selected.owner || '',
      email: selected.email || '',
      nit: selected.nit || '',
      businessName: selected.businessName || selected.billTo || selected.name || '',
      eventType: selected.eventType || 'Social',
      address: selected.address || '',
      phone: selected.phone || '',
      notes: selected.notes || ''
    });
    setCompanyManagersDraft(Array.isArray(selected.managers) ? selected.managers : []);
    setManagerDraft(emptyManagerDraft);
    setEditingManagerId('');
    setCompanyDraftActive(true);
  };

  const handleAddOrUpdateManagerDraft = () => {
    const clean = {
      id: editingManagerId || `mgr_${Date.now()}`,
      name: managerDraft.name.trim(),
      phone: managerDraft.phone.trim(),
      email: managerDraft.email.trim(),
      address: managerDraft.address.trim()
    };
    if (!clean.name) {
      localSwal({ icon: 'warning', title: 'Falta encargado', text: 'Escriba el nombre del encargado.' });
      return;
    }
    setCompanyManagersDraft(prev => editingManagerId
      ? prev.map(item => String(item.id || '') === String(editingManagerId) ? clean : item)
      : [...prev, clean]);
    if (!companyDraft.owner) setCompanyDraft(prev => ({ ...prev, owner: clean.name }));
    setManagerDraft(emptyManagerDraft);
    setEditingManagerId('');
  };

  const handleEditManagerDraft = (manager) => {
    setEditingManagerId(String(manager.id || ''));
    setManagerDraft({
      id: manager.id || '',
      name: manager.name || '',
      phone: manager.phone || '',
      email: manager.email || '',
      address: manager.address || ''
    });
  };

  const handleRemoveManagerDraft = (managerId) => {
    setCompanyManagersDraft(prev => prev.filter(item => String(item.id || '') !== String(managerId || '')));
    if (String(editingManagerId) === String(managerId || '')) {
      setEditingManagerId('');
      setManagerDraft(emptyManagerDraft);
    }
  };

  const handleCreateCompany = async () => {
    if (creatingCompany) return;
    const clean = Object.fromEntries(Object.entries(companyDraft).map(([key, value]) => [key, String(value || '').trim()]));
    if (!clean.name) {
      localSwal({ icon: 'warning', title: 'Falta empresa', text: 'Escriba el nombre de la empresa.' });
      return;
    }

    // Recopilar managers del borrador con fallbacks automáticos
    let effectiveManagers = [...companyManagersDraft];

    // Fallback 1: Si hay algo escrito en los inputs de encargado borrador pero no hizo clic en "+ Encargado"
    if (managerDraft.name && managerDraft.name.trim()) {
      effectiveManagers.push({
        id: editingManagerId || `mgr_${Date.now()}`,
        name: managerDraft.name.trim(),
        phone: managerDraft.phone.trim(),
        email: managerDraft.email.trim(),
        address: managerDraft.address.trim()
      });
    }

    // Fallback 2: Si no hay encargados en la lista pero escribió "Encargado de la Organización" / "Encargado Principal"
    if (!effectiveManagers.length && clean.owner) {
      effectiveManagers.push({
        id: `mgr_${Date.now()}`,
        name: clean.owner,
        phone: clean.phone || '',
        email: clean.email || '',
        address: clean.address || ''
      });
    }

    if (!effectiveManagers.length) {
      localSwal({ icon: 'warning', title: 'Falta encargado', text: 'Escriba el nombre del encargado o contacto principal.' });
      return;
    }

    setCreatingCompany(true);
    try {
      const currentCompanies = Array.isArray(companies) ? companies : [];

      // 1. Coincidencia estricta por ID SOLO si existe companyDraftId explícito (edición)
      let existingIndex = -1;
      if (companyDraftId) {
        existingIndex = currentCompanies.findIndex(item => String(item.id || '').trim() === String(companyDraftId).trim());
      }
      // 2. Si no hay companyDraftId (creación), buscar si ya existe una empresa con ese MISMO NOMBRE exacto
      if (existingIndex < 0 && !companyDraftId) {
        const nameLower = clean.name.toLowerCase();
        existingIndex = currentCompanies.findIndex(item => String(item.name || '').trim().toLowerCase() === nameLower);
      }

      const baseCompany = existingIndex >= 0 ? currentCompanies[existingIndex] : null;
      // Generar SIEMPRE ID único nuevo si es empresa nueva para prevenir colisiones
      const targetCompanyId = baseCompany?.id || companyDraftId || `cmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const savedManagers = effectiveManagers.map((manager, index) => ({
        id: String(manager.id || `mgr_${Date.now()}_${index}`).trim(),
        name: String(manager.name || '').trim(),
        phone: String(manager.phone || '').trim(),
        email: String(manager.email || '').trim(),
        address: String(manager.address || '').trim()
      })).filter(manager => manager.name);

      const savedCompany = {
        ...(baseCompany || {}),
        id: targetCompanyId,
        name: clean.name,
        owner: clean.owner || savedManagers[0]?.name || '',
        email: clean.email,
        nit: clean.nit || 'CF',
        businessName: clean.businessName || clean.name,
        billTo: clean.businessName || clean.name,
        eventType: clean.eventType || 'Social',
        address: clean.address,
        phone: clean.phone,
        notes: clean.notes,
        managers: savedManagers,
        active: companyDraftActive
      };

      // Guardado atómico <1KB (Inmune a error 413)
      const persistedCompany = await saveCompanyApi(savedCompany);

      // Conservar el encargado que se estaba editando o el que ya estaba en la cotización
      const preferredManagerId = editingManagerId || quote.managerId;
      const matchedManager = savedManagers.find(m => String(m.id || '').trim() === String(preferredManagerId || '').trim())
        || savedManagers.find(m => String(m.name || '').trim().toLowerCase() === String(quote.contact || quote.managerName || '').trim().toLowerCase())
        || savedManagers[0]
        || null;

      const nextCompanies = existingIndex >= 0
        ? currentCompanies.map((item, idx) => idx === existingIndex ? persistedCompany : item)
        : [...currentCompanies, persistedCompany];

      setCompanies(nextCompanies);
      applyCompanyManager(persistedCompany, matchedManager?.id || matchedManager?.name || '');
      setCompanySearchQuery(persistedCompany.name);
      setCompanySearchSubmitted('');
      setShowCompanyResults(false);
      resetCreateCompanyModal();
      localSwal({
        icon: 'success',
        title: existingIndex >= 0 ? 'Empresa actualizada' : 'Empresa agregada',
        text: 'La empresa y su encargado quedaron asociados a esta cotización.',
        timer: 1800,
        showConfirmButton: false
      });
    } catch (err) {
      console.error('Error creando/actualizando empresa:', err);
      localSwal({ icon: 'error', title: 'Error', text: err.message || 'No se pudo guardar la empresa.' });
    } finally {
      setCreatingCompany(false);
    }
  };

  return { filteredCompanies, selectedQuoteCompany, applyCompanyManager, handleCompanySelect, executeCompanySearch, handleCompanySearchKeyDown, handleClearCompanySearch, handleUnlinkCompany, openCreateCompanyModal, openEditCompanyModal, handleSaveQuickManager, resetCreateCompanyModal, handleAddOrUpdateManagerDraft, handleEditManagerDraft, handleRemoveManagerDraft, handleCreateCompany };
}
