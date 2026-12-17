import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { getCachedStateSnapshot } from '../../../services/stateService';
import { fetchEventReservation, reassignInformeSlot } from '../services/api';
import { useToast } from '../context/ToastContext';
import {
  IconRefreshCw,
  IconX,
  IconCheck,
  IconCalendar,
  IconClock,
  IconUsers,
  IconBuilding,
  IconFileText,
  IconTag,
  IconLayers,
  IconAlertCircle
} from './Icons';

export default function ReassignSalonModal({
  isOpen,
  informeId,
  currentSalon = '',
  currentOcupacionId = '',
  dias = [],
  onClose,
  onReassigned,
}) {
  const toast = useToast();
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [saving, setSaving] = useState(false);
  const [availableSlots, setAvailableSlots] = useState([]);
  const [selectedSlotIndex, setSelectedSlotIndex] = useState(0);
  const [updateDayContent, setUpdateDayContent] = useState(true);

  // Fechas actuales del informe para detectar desfases
  const currentDates = (Array.isArray(dias) ? dias : [])
    .map(d => String(d.fecha || d.fecha_evento || '').slice(0, 10))
    .filter(Boolean);

  useEffect(() => {
    if (!isOpen || !currentOcupacionId) return;

    let mounted = true;
    setLoadingSlots(true);

    const cleanId = (id) => String(id || '').replace(/^#/, '').trim();
    const normId = cleanId(currentOcupacionId);
    const baseId = normId.replace(/_(s|slot)\d+.*$/, '');

    const loadSeries = async () => {
      try {
        const res = await fetchEventReservation(normId);
        if (Array.isArray(res?.expandedEvents) && res.expandedEvents.length > 0) {
          return res.expandedEvents;
        }
      } catch (_) { /* Intentar con baseId o caché local en memoria */ }

      if (baseId && baseId !== normId) {
        try {
          const baseRes = await fetchEventReservation(baseId);
          if (Array.isArray(baseRes?.expandedEvents) && baseRes.expandedEvents.length > 0) {
            return baseRes.expandedEvents;
          }
        } catch (_) { /* Fallback a snapshot en memoria sin pedir /api/state */ }
      }

      const state = getCachedStateSnapshot();
      const allEvts = Array.isArray(state?.events) ? state.events : [];
      const targetEv = allEvts.find(e => {
        const eId = cleanId(e.id || e.Idocupacion);
        const egId = cleanId(e.groupId);
        return eId === normId || egId === normId || eId === baseId || egId === baseId;
      });
      const gId = cleanId(targetEv?.groupId || baseId || normId);
      return allEvts.filter(e => {
        const eId = cleanId(e.id || e.Idocupacion || '');
        const egId = cleanId(e.groupId || '');
        return egId === gId || eId === gId || (baseId && eId.startsWith(baseId));
      });
    };

    loadSeries()
      .then(series => {
        if (!mounted) return;

        const slots = [];
        series.forEach(ev => {
          const sId = cleanId(ev.id || ev.Idocupacion || '');
          const sDate = String(ev.date || ev.eventDateStart || ev.FechaEvento || '').slice(0, 10);
          const sSalon = String(ev.salon || ev.nombre_salon || ev.Salon || '').trim();
          const sHorario = (ev.startTime && ev.endTime)
            ? `${ev.startTime} - ${ev.endTime}`
            : (ev.HoraI && ev.HoraF ? `${ev.HoraI} - ${ev.HoraF}` : '');
          const sPax = ev.slotPax || ev.pax || ev.Pax || '';

          if (sSalon && sDate) {
            const isSameSlot = sId === normId;
            const isSameDate = currentDates.includes(sDate);
            const isSameSalon = currentSalon ? (currentSalon.trim().toLowerCase() === sSalon.toLowerCase()) : false;
            // Solo es "actual" (sin cambios pendientes) si coincide en slot, fecha y salón
            const isCurrent = isSameSlot && isSameDate && isSameSalon;
            // Es un cambio de fecha si coincide el slot o el grupo pero la fecha cambió
            const isDateShift = !isSameDate;

            slots.push({
              id: sId,
              salon: sSalon,
              fecha: sDate,
              horario: sHorario,
              pax: sPax,
              isCurrent,
              isDateShift
            });
          }
        });

        // Ordenar por fecha cronológica
        slots.sort((a, b) => a.fecha.localeCompare(b.fecha));
        setAvailableSlots(slots);

        // Preseleccionar preferentemente un slot con fecha cambiada (reprogramación) o diferente al actual
        const shiftIdx = slots.findIndex(s => s.isDateShift);
        const diffIdx = slots.findIndex(s => !s.isCurrent);
        setSelectedSlotIndex(shiftIdx !== -1 ? shiftIdx : (diffIdx !== -1 ? diffIdx : 0));
      })
      .catch(err => {
        console.warn('Error al cargar salones del CRM:', err);
      })
      .finally(() => {
        if (mounted) setLoadingSlots(false);
      });

    return () => { mounted = false; };
  }, [isOpen, currentOcupacionId, currentSalon, dias.length]);

  if (!isOpen) return null;

  const handleApply = async () => {
    const chosenSlot = availableSlots[selectedSlotIndex];
    if (!chosenSlot) {
      toast.error('Selecciona un salón o fecha destino');
      return;
    }

    if (chosenSlot.isCurrent) {
      toast.error('El informe ya está asignado a este salón en esta misma fecha. Selecciona otra opción.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        targetSlotId: chosenSlot.id,
        targetSalon: updateDayContent ? chosenSlot.salon : undefined,
        targetHorario: updateDayContent ? chosenSlot.horario : undefined,
        targetFecha: updateDayContent ? chosenSlot.fecha : undefined,
      };

      await reassignInformeSlot(informeId, payload);
      const actionMsg = chosenSlot.isDateShift
        ? `Informe trasladado exitosamente a la fecha ${chosenSlot.fecha} (${chosenSlot.salon})`
        : `Informe transferido exitosamente a ${chosenSlot.salon}`;
      toast.success(actionMsg);

      if (typeof onReassigned === 'function') {
        onReassigned({
          targetSlotId: chosenSlot.id,
          targetSalon: chosenSlot.salon,
          targetHorario: chosenSlot.horario,
          targetFecha: chosenSlot.fecha,
        });
      }
      if (typeof onClose === 'function') onClose();
    } catch (err) {
      toast.error(err.message || 'Error al reasignar salón');
    } finally {
      setSaving(false);
    }
  };

  const selectedSlot = availableSlots[selectedSlotIndex];
  const canApply = Boolean(selectedSlot && !selectedSlot.isCurrent && !saving);

  const modalContent = (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        background: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999999,
        padding: '16px',
        boxSizing: 'border-box'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && typeof onClose === 'function') onClose();
      }}
    >
      <div
        style={{
          background: '#ffffff',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '520px',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2), 0 10px 10px -5px rgba(0, 0, 0, 0.1)',
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
          animation: 'fadeIn 0.2s ease-out'
        }}
      >
        {/* Cabecera */}
        <div style={{
          padding: '18px 24px',
          borderBottom: '1px solid #f1f5f9',
          background: '#f8fafc',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
              <span style={{
                background: '#e0f2fe',
                color: '#0284c7',
                fontSize: '11px',
                fontWeight: '800',
                padding: '3px 8px',
                borderRadius: '6px',
                letterSpacing: '0.04em',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px'
              }}>
                <IconLayers size={11} strokeWidth={2.5} />
                LOGÍSTICA Y REUBICACIÓN
              </span>
            </div>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
              Reasignar Fecha o Salón
            </h2>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: '#94a3b8',
              padding: '6px',
              borderRadius: '6px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <IconX size={18} />
          </button>
        </div>

        {/* Cuerpo */}
        <div style={{ padding: '20px 24px', maxHeight: '380px', overflowY: 'auto' }}>
          <div style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '12px 16px',
            marginBottom: '16px',
            fontSize: '12.5px',
            color: '#475569',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
              <IconFileText size={13} strokeWidth={2} style={{ color: '#0284c7' }} />
              <span><strong>Informe actual:</strong> #{informeId}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
              <IconBuilding size={13} strokeWidth={2} style={{ color: '#0284c7' }} />
              <span><strong>Salón actual:</strong> <span style={{ color: '#0284c7', fontWeight: '800' }}>{currentSalon || 'No asignado'}</span></span>
            </div>
            {currentDates.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                <IconCalendar size={13} strokeWidth={2} style={{ color: '#8b5cf6' }} />
                <span><strong>Fecha actual en informe:</strong> <span style={{ color: '#7c3aed', fontWeight: '800' }}>{currentDates.join(', ')}</span></span>
              </div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
              <IconTag size={13} strokeWidth={2} style={{ color: '#64748b' }} />
              <span><strong>Ocupación:</strong> <code style={{ background: '#e2e8f0', padding: '1px 6px', borderRadius: '4px', fontSize: '11.5px', color: '#334155' }}>#{currentOcupacionId}</code></span>
            </div>
          </div>

          <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', color: '#1e293b', marginBottom: '8px' }}>
            Selecciona la fecha y salón de la reserva a donde trasladar el informe:
          </label>

          {loadingSlots ? (
            <div style={{ textAlign: 'center', padding: '24px', color: '#64748b', fontSize: '13px' }}>
              Cargando salones y fechas del evento...
            </div>
          ) : availableSlots.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '24px', color: '#94a3b8', fontSize: '13px' }}>
              No se encontraron fechas o salones disponibles en esta reserva.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
              {availableSlots.map((slot, idx) => {
                const isSelected = selectedSlotIndex === idx;
                return (
                  <div
                    key={slot.id || idx}
                    onClick={() => setSelectedSlotIndex(idx)}
                    style={{
                      border: isSelected ? '2px solid #0284c7' : '1px solid #cbd5e1',
                      background: isSelected ? '#f0f9ff' : '#ffffff',
                      borderRadius: '10px',
                      padding: '12px 14px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '14px', fontWeight: '800', color: isSelected ? '#0369a1' : '#1e293b' }}>
                          {slot.salon}
                        </span>
                        {slot.isCurrent ? (
                          <span style={{ fontSize: '11px', fontWeight: '700', background: '#f1f5f9', color: '#64748b', padding: '2px 8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                            ● Asignación Actual
                          </span>
                        ) : slot.isDateShift ? (
                          <span style={{ fontSize: '11px', fontWeight: '800', background: '#ecfdf5', color: '#047857', padding: '2px 8px', borderRadius: '6px', border: '1px solid #a7f3d0' }}>
                            ★ Nueva Fecha de Reserva
                          </span>
                        ) : (
                          <span style={{ fontSize: '11px', fontWeight: '600', background: '#f1f5f9', color: '#64748b', padding: '2px 8px', borderRadius: '6px' }}>
                            Disponible
                          </span>
                        )}
                      </div>
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '12px',
                        fontSize: '12px',
                        color: '#64748b',
                        marginTop: '4px'
                      }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: slot.isDateShift ? 700 : 500, color: slot.isDateShift ? '#047857' : '#0284c7' }}>
                          <IconCalendar size={13} strokeWidth={2} />
                          <span>{slot.fecha}</span>
                        </span>
                        {slot.horario && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <IconClock size={13} strokeWidth={2} style={{ color: '#64748b' }} />
                            <span>{slot.horario}</span>
                          </span>
                        )}
                        {slot.pax && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <IconUsers size={13} strokeWidth={2} style={{ color: '#64748b' }} />
                            <span>{slot.pax} pax</span>
                          </span>
                        )}
                      </div>
                    </div>
                    <div style={{
                      width: '20px',
                      height: '20px',
                      borderRadius: '50%',
                      border: isSelected ? '6px solid #0284c7' : '2px solid #cbd5e1',
                      background: '#ffffff',
                      boxSizing: 'border-box'
                    }} />
                  </div>
                );
              })}
            </div>
          )}

          <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px dashed #e2e8f0' }}>
            <label
              onClick={(e) => {
                e.preventDefault();
                setUpdateDayContent(prev => !prev);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '10px',
                cursor: 'pointer',
                userSelect: 'none',
              }}
            >
              {/* Checkbox ejecutivo personalizado con IconCheck visible */}
              <div
                style={{
                  width: '20px',
                  minWidth: '20px',
                  height: '20px',
                  borderRadius: '6px',
                  border: updateDayContent ? '2px solid #0284c7' : '2px solid #94a3b8',
                  background: updateDayContent ? '#0284c7' : '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'all 0.15s ease',
                  boxShadow: updateDayContent ? '0 2px 6px rgba(2, 132, 199, 0.25)' : 'none',
                  flexShrink: 0,
                  boxSizing: 'border-box'
                }}
              >
                {updateDayContent && (
                  <IconCheck size={13} color="#ffffff" strokeWidth={3} />
                )}
              </div>
              <span style={{ fontSize: '13px', fontWeight: '600', color: '#334155', lineHeight: 1.3 }}>
                Actualizar automáticamente fecha, salón y horario en el informe
              </span>
            </label>
          </div>
        </div>

        {/* Pie de acciones */}
        <div style={{
          padding: '14px 24px',
          borderTop: '1px solid #e2e8f0',
          background: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          gap: '10px'
        }}>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            style={{
              padding: '8px 16px',
              fontSize: '13px',
              fontWeight: '700',
              color: '#475569',
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              cursor: 'pointer'
            }}
          >
            Cancelar
          </button>

          <button
            type="button"
            onClick={handleApply}
            disabled={!canApply}
            style={{
              padding: '8px 18px',
              fontSize: '13px',
              fontWeight: '700',
              color: '#ffffff',
              background: !canApply ? '#94a3b8' : 'linear-gradient(135deg, #005954 0%, #0284c7 100%)',
              border: 'none',
              borderRadius: '8px',
              cursor: !canApply ? 'not-allowed' : 'pointer',
              opacity: !canApply ? 0.6 : 1,
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <IconRefreshCw size={14} />
            {saving
              ? 'Trasladando...'
              : (selectedSlot?.isCurrent
                  ? 'Salón y Fecha Ya Asignados'
                  : (selectedSlot?.isDateShift
                      ? `Trasladar a ${selectedSlot.fecha}`
                      : 'Aplicar Reasignación'))}
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
