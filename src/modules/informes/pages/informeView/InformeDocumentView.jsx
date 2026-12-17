import { IconAlertCircle, IconArmchair, IconCheckCircle, IconClock, IconEdit, IconLayers, IconLayoutGrid, IconMessageCircle, IconUtensils, IconWrench, IconX } from '../../components/Icons.jsx';
import { imagenUrl } from '../../services/api.js';
import { ALERTAS_PREDEFINIDAS, agruparItemsPorTiempoComida, formatQty, isProteina } from './informeViewUtils';

export default function InformeDocumentView({ cancelEditNota, cancelEditQty, customTiempoComidaOrder, diasFiltrados, docRef, editingNotaId, editingNotaValue, editingQtyId, editingQtyValue, fechaCreacion, formatFechaDia, imagenes, informe, notaInputRef, qtyInputRef, saveNotaEdit, saveQtyEdit, savingNotaId, savingQtyId, setEditingNotaValue, setEditingQtyValue, setLightboxIndex, setLightboxOpen, startEditNota, startEditQty, user }) {
  return (
        <div className="iv-documento" ref={docRef}>
          {/* ─── DÍAS (cada uno con diseño compacto en 2 columnas para ahorro de papel) ─── */}
          {diasFiltrados.length > 0 ? (
            diasFiltrados.map((itemDia, pageIndex) => {
              const {
                dia,
                numeroDiaOriginal,
                parsed,
                montajesList,
                alertas,
                alertaCustom,
                tieneMenu,
                tieneMontaje,
              } = itemDia;

              const todasAlertas = [...alertas, ...(alertaCustom ? [alertaCustom] : [])];

              // 1. Salón del día (montaje > slot > informe)
              const montajesSalones = Array.from(new Set(
                [
                  ...(Array.isArray(montajesList) ? montajesList.map(m => m.salon) : []),
                  parsed?.salon
                ].filter(s => s && String(s).trim())
              ));
              const diaSalon = montajesSalones.length > 0 
                ? montajesSalones.join(', ')
                : (dia.slot_salon || dia.salon || informe.Salon || '-');

              // 2. Pax del día (prioriza el PAX sincronizado de la reserva para el salón de esta fecha)
              let diaPax = null;
              if (dia.slot_pax && Number(dia.slot_pax) > 0) {
                diaPax = dia.slot_pax;
              }
              const personasMontaje = montajesList.find(m => m.num_personas && Number(m.num_personas) > 0)?.num_personas;
              if (!diaPax && personasMontaje) {
                diaPax = personasMontaje;
              } else if (!diaPax && dia.items && dia.items.length > 0) {
                const maxQty = Math.max(...dia.items.map(it => Number(it.cantidad_total) || 0));
                if (maxQty > 0) diaPax = maxQty;
              }
              if (!diaPax) {
                diaPax = informe.Pax || '-';
              }

              // 3. Horario del día
              const diaHorario = parsed?.horario || montajesList.find(m => m.horario)?.horario || dia.slot_horario || (informe.HoraI ? `${informe.HoraI}${informe.HoraF ? ` - ${informe.HoraF}` : ''}` : '-');

              // 4. No Cotización del día
              const diaNoDoc = dia.slot_nodoc || informe.NoDoc || '-';

              // Items de menú agrupados por tiempo de comida
              let itemsTc = [];
              try {
                if (parsed && parsed._v === 2) itemsTc = parsed.items_tiempo_comida || [];
              } catch {}
              const gruposMenu = tieneMenu ? agruparItemsPorTiempoComida(dia.items, itemsTc, customTiempoComidaOrder) : [];

              return (
                <div key={dia.id || `dia-${numeroDiaOriginal}`} className="iv-day-block iv-paper-sheet">
                  {/* ═══ ENCABEZADO DE HOJA (Logo, Título Serif, Folio/Cotización, Fecha Emisión) ═══ */}
                  <header className="iv-sheet-header">
                    <div className="iv-sheet-brand">
                      <div className="iv-sheet-logo-circle">
                        <img src="/logo.png" alt="JDL" className="iv-sheet-logo" />
                      </div>
                      <div className="iv-sheet-title-group">
                        <h1 className="iv-sheet-main-title">INFORME DE EVENTO</h1>
                        <p className="iv-sheet-sub-title">ORDEN DE SERVICIO Y LOGÍSTICA • PÁGINA {pageIndex + 1}</p>
                      </div>
                    </div>
                    <div className="iv-sheet-meta-badge">
                      <div className="iv-cotizacion-pill">COTIZACIÓN: {diaNoDoc}</div>
                      <div className="iv-emision-date">Emitido: {fechaCreacion}</div>
                    </div>
                  </header>

                  {/* ═══ DATOS DEL EVENTO: PÁGINA 1 FULL (2x4) vs PÁGINAS 2+ COMPACT (1 fila) ═══ */}
                  {pageIndex === 0 ? (
                    <div className="iv-meta-grid-full">
                      <div className="iv-mg-cell">
                        <span className="iv-mg-label">INSTITUCIÓN / CLIENTE</span>
                        <span className="iv-mg-val iv-mg-val-strong">{informe.Institucion || '-'}</span>
                      </div>
                      <div className="iv-mg-cell">
                        <span className="iv-mg-label">ENCARGADO EVENTO</span>
                        <span className="iv-mg-val">{informe.EncargadoEvento || '-'}</span>
                      </div>
                      <div className="iv-mg-cell">
                        <span className="iv-mg-label">{informe.dias?.length > 1 ? `FECHA DEL DÍA ${numeroDiaOriginal}` : 'FECHA DEL DÍA 1'}</span>
                        <span className="iv-mg-val iv-mg-val-blue">{formatFechaDia(dia.fecha_evento)}</span>
                      </div>
                      <div className="iv-mg-cell">
                        <span className="iv-mg-label">HORARIO RESERVADO</span>
                        <span className="iv-mg-val">{diaHorario}</span>
                      </div>
                      <div className="iv-mg-cell">
                        <span className="iv-mg-label">SALÓN / ÁREA</span>
                        <span className="iv-mg-val">{diaSalon}</span>
                      </div>
                      <div className="iv-mg-cell">
                        <span className="iv-mg-label">PERSONAS (NO. PAX)</span>
                        <span className="iv-mg-val">
                          <span className="iv-pax-tag">{(diaPax && diaPax !== '-') ? diaPax : (informe.Pax || '-')} Pax</span>
                        </span>
                      </div>
                      <div className="iv-mg-cell">
                        <span className="iv-mg-label">NO. FOLIO</span>
                        <span className="iv-mg-val">{informe.folio || '0'}</span>
                      </div>
                      <div className="iv-mg-cell">
                        <span className="iv-mg-label">VENDEDOR ASIGNADO</span>
                        <span className="iv-mg-val">{informe.Vendedor || '-'}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="iv-meta-bar-compact">
                      <div className="iv-mb-item">
                        <span className="iv-mb-label">CLIENTE:</span>
                        <span className="iv-mb-val">{informe.Institucion || '-'}</span>
                      </div>
                      <div className="iv-mb-item">
                        <span className="iv-mb-label">ENCARGADO:</span>
                        <span className="iv-mb-val">{informe.EncargadoEvento || '-'}</span>
                      </div>
                      <div className="iv-mb-item">
                        <span className="iv-mb-label">FECHA EVENTO:</span>
                        <span className="iv-mb-val iv-mg-val-blue">{formatFechaDia(dia.fecha_evento)}</span>
                      </div>
                      <div className="iv-mb-item">
                        <span className="iv-mb-label">VENDEDOR:</span>
                        <span className="iv-mb-val">{informe.Vendedor || '-'}</span>
                      </div>
                    </div>
                  )}

                  {/* ═══ BARRA DEL DÍA (Navy Blue Ribbon) ═══ */}
                  <div className="iv-day-ribbon">
                    <div className="iv-dr-left">
                      <span className="iv-dr-pill">DÍA {numeroDiaOriginal}</span>
                      <span className="iv-dr-salon">
                        {diaSalon && diaSalon !== '-' ? `Salón: ${diaSalon}` : 'Área de Habitaciones / General'}
                      </span>
                    </div>
                    <div className="iv-dr-right">
                      {diaHorario && diaHorario !== '-' && (
                        <span className="iv-dr-time">
                          <IconClock size={12} className="iv-inline-icon" /> {diaHorario}
                        </span>
                      )}
                      {diaPax && diaPax !== '-' && (
                        <span className="iv-dr-pax-badge">
                          {diaPax} PERSONAS
                        </span>
                      )}
                    </div>
                  </div>

                  {/* ═══ CONTENIDO DEL DÍA: CASO ESPECIAL SIN MENÚ NI MONTAJE ═══ */}
                  {!tieneMenu && !tieneMontaje ? (
                    <div className="iv-empty-service-box-wide">
                      <div className="iv-empty-icon"><IconUtensils size={30} strokeWidth={1.5} /></div>
                      <h4 className="iv-empty-title">SIN PLATILLO ASIGNADO PARA ESTA FECHA</h4>
                      <p className="iv-empty-desc">
                        Recepción de huéspedes en área de habitaciones • Sin requerimientos de montaje especial.
                      </p>
                    </div>
                  ) : (
                    /* ═══ CUADRÍCULA DE 2 COLUMNAS (MENÚ PROGRAMADO / MONTAJE Y LOGÍSTICA) ═══ */
                    <div className="iv-two-col-layout">
                      {/* ─── COLUMNA IZQUIERDA: MENÚ PROGRAMADO ─── */}
                      {tieneMenu ? (
                        <div className="iv-col-card iv-menu-col">
                          <div className="iv-col-header">
                            <span className="iv-col-title">
                              <IconUtensils size={14} className="iv-title-icon" /> MENÚ PROGRAMADO
                            </span>
                            <span className="iv-col-subtitle">
                              {dia.nombre_menu || 'Servicio Banquete'}
                            </span>
                          </div>

                          {/* Alertas alimentarias */}
                          {todasAlertas.length > 0 && (
                            <div className="iv-card-alertas">
                              {todasAlertas.map((a, i) => {
                                const def = ALERTAS_PREDEFINIDAS.find(p => p.label === a);
                                return (
                                  <span key={i} className="iv-alerta-chip-sm">
                                    {def ? `${def.emoji} ${def.label}` : `⚠️ ${a}`}
                                  </span>
                                );
                              })}
                            </div>
                          )}

                          {/* Grupos por tiempo de comida */}
                          {gruposMenu.map((grupo, gi) => (
                            <div key={gi} className="iv-menu-grupo-block">
                              <div
                                className="iv-menu-grupo-pill"
                                style={{
                                  background: `${grupo.grupoColor}15`,
                                  color: grupo.grupoColor,
                                  border: `1px solid ${grupo.grupoColor}35`
                                }}
                              >
                                {grupo.grupoLabel}
                              </div>
                              <div className="iv-menu-grupo-items">
                                {grupo.items.map((item, ii) => {
                                  const cat = (item.categoria_nombre || '').toLowerCase();
                                  const esPostre = cat.includes('postre') || (item.ingrediente_nombre || '').toLowerCase().includes('postre') || (item.opcion_nombre || '').toLowerCase().includes('postre');
                                  const esProt = isProteina(item);
                                  const qtyNum = Number(item.cantidad_total);
                                  const hasValidQty = !isNaN(qtyNum) && qtyNum > 0;
                                  // Solo mostrar cantidad si es proteína, o si tiene una cantidad personalizada mayor a 1
                                  // (Evita que guarniciones, salsas, etc. salgan con "Cant: 1.00")
                                  const showQtyBadge = esProt ? hasValidQty : (hasValidQty && qtyNum > 1);
                                  const canEdit = user && ['Admin', 'Vendedor', 'FrontOffice', 'Eventos'].includes(user.rol);

                                  return (
                                    <div key={ii} className="iv-menu-item-card">
                                      <div className="iv-mic-row">
                                        <span className="iv-mic-nombre">{item.ingrediente_nombre}</span>

                                        {editingQtyId === item.id ? (
                                          <span className="iv-item-qty-editing" onClick={e => e.stopPropagation()}>
                                            <input
                                              ref={qtyInputRef}
                                              type="number"
                                              step="any"
                                              min="0"
                                              className="iv-qty-input"
                                              value={editingQtyValue}
                                              onChange={e => setEditingQtyValue(e.target.value)}
                                              onKeyDown={e => {
                                                if (e.key === 'Enter') { e.preventDefault(); saveQtyEdit(item.id); }
                                                if (e.key === 'Escape') cancelEditQty();
                                              }}
                                              onBlur={() => saveQtyEdit(item.id)}
                                              disabled={savingQtyId === item.id}
                                              placeholder="Cant..."
                                            />
                                            {savingQtyId === item.id ? (
                                              <span className="iv-qty-saving">…</span>
                                            ) : (
                                              <>
                                                <button className="iv-qty-btn" onMouseDown={e => { e.preventDefault(); saveQtyEdit(item.id); }} data-tooltip="Guardar">
                                                  <IconCheckCircle size={12} />
                                                </button>
                                                <button className="iv-qty-btn iv-qty-btn-cancel" onMouseDown={e => { e.preventDefault(); cancelEditQty(); }} data-tooltip="Cancelar">
                                                  <IconX size={12} />
                                                </button>
                                              </>
                                            )}
                                          </span>
                                        ) : showQtyBadge ? (
                                          <span
                                            className={`iv-mic-badge ${canEdit ? 'iv-mic-badge-editable' : ''}`}
                                            onClick={() => { if (canEdit) startEditQty(item.id, item.cantidad_total); }}
                                            title={canEdit ? 'Clic para editar cantidad' : ''}
                                          >
                                            Cant: {formatQty(item.cantidad_total)}
                                            {canEdit && <IconEdit size={10} className="iv-badge-edit-icon" />}
                                          </span>
                                        ) : (esProt && canEdit) ? (
                                          <span
                                            className="iv-mic-badge iv-mic-badge-placeholder"
                                            onClick={() => startEditQty(item.id, '')}
                                            title="Clic para definir cantidad de proteína"
                                          >
                                            + Cant
                                          </span>
                                        ) : esPostre ? (
                                          <span className="iv-mic-badge iv-mic-badge-postre">Postre</span>
                                        ) : null}
                                      </div>
                                      {item.metodo_preparacion && (
                                        <div className="iv-mic-sub">
                                          • {item.metodo_preparacion}
                                        </div>
                                      )}
                                      {item.opcion_nombre && (
                                        <div className="iv-mic-tags">
                                          <span className="iv-mic-tag">{item.opcion_nombre}</span>
                                        </div>
                                      )}
                                      {editingNotaId === item.id ? (
                                        <span className="iv-item-notes iv-item-notes-editing">
                                          <input
                                            ref={notaInputRef}
                                            type="text"
                                            className="iv-nota-input"
                                            value={editingNotaValue}
                                            onChange={e => setEditingNotaValue(e.target.value)}
                                            onKeyDown={e => {
                                              if (e.key === 'Enter') { e.preventDefault(); saveNotaEdit(item.id); }
                                              if (e.key === 'Escape') cancelEditNota();
                                            }}
                                            onBlur={() => saveNotaEdit(item.id)}
                                            placeholder="Escribe una nota..."
                                            disabled={savingNotaId === item.id}
                                          />
                                          {savingNotaId === item.id ? (
                                            <span className="iv-nota-saving">…</span>
                                          ) : (
                                            <>
                                              <button className="iv-nota-btn" onMouseDown={e => { e.preventDefault(); saveNotaEdit(item.id); }} data-tooltip="Guardar">
                                                <IconCheckCircle size={12} />
                                              </button>
                                              <button className="iv-nota-btn iv-nota-btn-cancel" onMouseDown={e => { e.preventDefault(); cancelEditNota(); }} data-tooltip="Cancelar">
                                                <IconX size={12} />
                                              </button>
                                            </>
                                          )}
                                        </span>
                                      ) : item.notas ? (
                                        <span
                                          className={`iv-item-notes ${user && ['Admin','Vendedor','FrontOffice'].includes(user.rol) ? 'iv-item-notes-editable' : ''}`}
                                          onClick={() => {
                                            if (user && ['Admin','Vendedor','FrontOffice'].includes(user.rol)) {
                                              startEditNota(item.id, item.notas || '');
                                            }
                                          }}
                                          title={user && ['Admin','Vendedor','FrontOffice'].includes(user.rol) ? 'Click para editar' : ''}
                                        >
                                          <IconEdit size={11} className="iv-item-notes-icon" /> {item.notas}
                                        </span>
                                      ) : user && ['Admin','Vendedor','FrontOffice'].includes(user.rol) ? (
                                        <span
                                          className="iv-item-notes iv-item-notes-editable"
                                          onClick={() => startEditNota(item.id, '')}
                                          style={{ opacity: 0.5, fontStyle: 'italic', fontSize: '0.68rem', cursor: 'pointer' }}
                                        >
                                          + Agregar nota
                                        </span>
                                      ) : null}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}

                          {dia.comentario_menu && (
                            <div className="iv-montaje-obs-callout" style={{ borderLeftColor: '#6366f1', background: '#f5f3ff' }}>
                              <div className="iv-moc-title" style={{ color: '#4338ca' }}>
                                <IconMessageCircle size={12} className="iv-inline-icon" /> Comentarios del Menú
                              </div>
                              <div className="iv-moc-text" style={{ color: '#312e81' }}>
                                {dia.comentario_menu}
                              </div>
                            </div>
                          )}

                          <div className="iv-col-footer">
                            <span>Servicio a tiempo y temperatura adecuada</span>
                            <span className="iv-col-footer-bold">Total Comensales: {diaPax}</span>
                          </div>
                        </div>
                      ) : (
                        <div className="iv-col-card iv-empty-col">
                          <div className="iv-empty-service-box">
                            <span className="iv-empty-icon"><IconUtensils size={26} strokeWidth={1.5} /></span>
                            <h4 className="iv-empty-title">SIN PLATILLO ASIGNADO</h4>
                            <p className="iv-empty-desc">Sin servicio de alimentación o banquete programado para este día.</p>
                          </div>
                        </div>
                      )}

                      {/* ─── COLUMNA DERECHA: MONTAJE Y LOGÍSTICA ─── */}
                      {tieneMontaje ? (
                        <div className="iv-col-card iv-montaje-col">
                          <div className="iv-col-header">
                            <span className="iv-col-title">
                              <IconLayers size={14} className="iv-title-icon" /> MONTAJE Y LOGÍSTICA
                            </span>
                            {diaSalon && diaSalon !== '-' && (
                              <span className="iv-col-badge">
                                {diaSalon}
                              </span>
                            )}
                          </div>

                          {montajesList.map((m, mi) => (
                            <div key={mi} className="iv-montaje-sub-block">
                              {montajesList.length > 1 && (
                                <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#312e81', marginBottom: '4px', textTransform: 'uppercase' }}>
                                  <IconLayers size={11} className="iv-inline-icon" /> {m.salon || `Montaje ${mi + 1}`}
                                </div>
                              )}

                              {/* Caja Tipo Montaje & Capacidad */}
                              <div className="iv-montaje-top-box">
                                <div className="iv-mtb-tipo">
                                  <span className="iv-msc-label">TIPO MONTAJE:</span>{' '}
                                  <IconLayoutGrid size={11} className="iv-inline-icon" /> {m.tipo_montaje || 'Banquete'}
                                </div>
                                <div className="iv-mtb-cap">
                                  <span className="iv-msc-label">CAPACIDAD / PERSONAS:</span>{' '}
                                  {m.num_personas || diaPax} Asistentes
                                </div>
                              </div>

                              {/* Equipo Audiovisual & Mobiliario */}
                              {m.equipo_necesario && (
                                <>
                                  <span className="iv-montaje-sec-label"><IconWrench size={11} className="iv-inline-icon" /> EQUIPO AUDIOVISUAL & MOBILIARIO</span>
                                  <div className="iv-montaje-chips-box">
                                    {m.equipo_necesario.split(',').map(s => s.trim()).filter(Boolean).map((eq, i) => (
                                      <span key={i} className="iv-montaje-chip-pill"><IconWrench size={9} className="iv-inline-icon" /> {eq}</span>
                                    ))}
                                  </div>
                                </>
                              )}

                              {/* Mantelería */}
                              {m.manteleria && (
                                <>
                                  <span className="iv-montaje-sec-label">MANTELERÍA</span>
                                  <div className="iv-montaje-mantel-box">
                                    {m.manteleria}
                                  </div>
                                </>
                              )}

                              {/* Mesas y Sillas */}
                              {(m.mesas || m.sillas) && (
                                <div className="iv-montaje-subcard">
                                  <div className="iv-msc-col">
                                    <span className="iv-msc-label">MESAS</span>
                                    <span className="iv-msc-val">{m.mesas || 'Estándar'}</span>
                                  </div>
                                  <div className="iv-msc-col">
                                    <span className="iv-msc-label">SILLAS</span>
                                    <span className="iv-msc-val"><IconArmchair size={11} className="iv-inline-icon" /> {m.sillas || 'Estándar'}</span>
                                  </div>
                                </div>
                              )}

                              {/* Cristalería */}
                              {m.cristaleria && (
                                <div style={{ fontSize: '0.72rem', color: '#475569', marginBottom: '0.35rem' }}>
                                  <span className="iv-msc-label">CRISTALERÍA:</span> <b>{m.cristaleria}</b>
                                </div>
                              )}

                              {/* Comentarios / Observaciones de Montaje */}
                              {m.observaciones && (
                                <div className="iv-montaje-obs-callout">
                                  <div className="iv-moc-title">
                                    <IconAlertCircle size={12} className="iv-inline-icon" /> Comentarios e Instrucciones de Montaje
                                  </div>
                                  <div className="iv-moc-text">
                                    “{m.observaciones}”
                                  </div>
                                </div>
                              )}
                            </div>
                          ))}

                          <div className="iv-col-footer">
                            <span>Revisión técnica: {diaSalon}</span>
                            <span className="iv-col-footer-ready">✓ Listo para montaje</span>
                          </div>
                        </div>
                      ) : (
                        <div className="iv-col-card iv-empty-col">
                          <div className="iv-empty-service-box">
                            <span className="iv-empty-icon"><IconLayers size={26} strokeWidth={1.5} /></span>
                            <h4 className="iv-empty-title">SIN REQUERIMIENTOS DE MONTAJE</h4>
                            <p className="iv-empty-desc">Sin especificaciones de mobiliario o equipo audiovisual para este día.</p>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <p className="iv-empty-msg">No hay detalles de días registrados.</p>
          )}

          {/* ─── IMÁGENES DE REFERENCIA (al final de todos los días) ─── */}
          {imagenes.length > 0 && (
            <section className="iv-imagenes" style={{marginTop:'1.5rem'}}>
              {imagenes.map((img, idx) => (
                <div
                  key={img.id}
                  className="iv-imagen-item"
                  onClick={() => {
                    setLightboxIndex(idx);
                    setLightboxOpen(true);
                  }}
                  title="Toca para ver en grande"
                  style={{ cursor: 'pointer' }}
                >
                  <div className="iv-imagen-thumb">
                    <img src={imagenUrl(img.url)} alt={img.descripcion || ''} />
                  </div>
                  {img.descripcion && <div className="iv-imagen-desc">{img.descripcion}</div>}
                </div>
              ))}
            </section>
          )}
        </div>
  );
}
