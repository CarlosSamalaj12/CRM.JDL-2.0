import Swal from 'sweetalert2';

export function buildPrintableQuoteData(sourceQuote, totalsObj, availableServiceDates) {
  const cleanItems = Array.isArray(sourceQuote?.items) ? sourceQuote.items : [];
  return {
    ...sourceQuote,
    items: cleanItems,
    subtotal: totalsObj?.subtotal ?? sourceQuote.subtotal,
    discountAmount: totalsObj?.discountAmount ?? 0,
    isDiscountApproved: totalsObj?.isDiscountApproved ?? false,
    discountPendingNotice: totalsObj?.discountPendingNotice || '',
    proposedDiscountAmount: totalsObj?.proposedDiscountAmount || 0,
    tipType: sourceQuote.tipType || 'PERCENT',
    tipValue: sourceQuote.tipValue || 0,
    tipAmount: totalsObj?.tipAmount ?? sourceQuote.tipAmount ?? 0,
    netSubtotal: totalsObj?.netSubtotal ?? ((totalsObj?.subtotal || 0) - (totalsObj?.discountAmount || 0)),
    total: totalsObj?.total ?? sourceQuote.total,
    printValidDates: availableServiceDates
  };
}

export function showPrintFormatModal({ localSwal }) {
    return new Promise((resolve) => {
      let chosen = null;
      localSwal({
        icon: null,
        title: '',
        html: `
          <div class="qformat-dialog-wrapper">
            <div class="qformat-header">
              <div class="qformat-header-icon-box">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M6 9V2h12v7"/>
                  <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/>
                  <rect x="6" y="14" width="12" height="8"/>
                </svg>
              </div>
              <h3 class="qformat-title">Selecciona el formato</h3>
              <p class="qformat-subtitle">Elige el tipo de documento PDF que deseas exportar o imprimir</p>
            </div>

            <div class="qformat-cards-grid">
              <div class="qformat-card is-standard" data-format="standard" role="button" tabindex="0">
                <div class="qformat-card-icon-box is-blue">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                    <polyline points="14 2 14 8 20 8"/>
                    <line x1="16" y1="13" x2="8" y2="13"/>
                    <line x1="16" y1="17" x2="8" y2="17"/>
                    <line x1="10" y1="9" x2="8" y2="9"/>
                  </svg>
                </div>
                <div class="qformat-card-content">
                  <div class="qformat-card-top-row">
                    <span class="qformat-card-title">Cotización</span>
                    <span class="qformat-pill is-blue">Comercial</span>
                  </div>
                  <div class="qformat-card-desc">Cotización + Contrato</div>
                </div>
                <div class="qformat-card-arrow">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M5 12h14M12 5l7 7-7 7"/>
                  </svg>
                </div>
              </div>

              <div class="qformat-card is-completa" data-format="completa" role="button" tabindex="0">
                <div class="qformat-card-icon-box is-emerald">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>
                    <rect x="8" y="2" width="8" height="4" rx="1" ry="1"/>
                    <path d="m9 14 2 2 4-4"/>
                  </svg>
                </div>
                <div class="qformat-card-content">
                  <div class="qformat-card-top-row">
                    <span class="qformat-card-title">Contrato</span>
                    <span class="qformat-pill is-emerald">Operativo</span>
                  </div>
                  <div class="qformat-card-desc">Cotización + Menú Montaje + Contrato</div>
                </div>
                <div class="qformat-card-arrow">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M5 12h14M12 5l7 7-7 7"/>
                  </svg>
                </div>
              </div>

              <div class="qformat-card is-sin-precios" data-format="sin_precios" role="button" tabindex="0">
                <div class="qformat-card-icon-box is-purple">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <rect width="18" height="11" x="3" y="11" rx="2" ry="2"/>
                    <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                    <circle cx="12" cy="16" r="1.5"/>
                  </svg>
                </div>
                <div class="qformat-card-content">
                  <div class="qformat-card-top-row">
                    <span class="qformat-card-title">Sin Precios / Informe</span>
                    <span class="qformat-pill is-purple">Cocina / Staff</span>
                  </div>
                  <div class="qformat-card-desc">Cotización (Q0) + Menú Montaje</div>
                </div>
                <div class="qformat-card-arrow">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M5 12h14M12 5l7 7-7 7"/>
                  </svg>
                </div>
              </div>
            </div>
          </div>
        `,
        showCancelButton: true,
        showConfirmButton: false,
        cancelButtonText: 'Cancelar',
        width: '520px',
        customClass: {
          popup: 'qformat-swal-popup',
          cancelButton: 'qformat-cancel-btn'
        },
        didOpen: (popup) => {
          const cards = popup.querySelectorAll('.qformat-card');
          cards.forEach(card => {
            const selectCard = () => {
              chosen = card.getAttribute('data-format');
              Swal.close();
            };
            card.addEventListener('click', selectCard);
            card.addEventListener('keydown', (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                selectCard();
              }
            });
          });
        }
      }).then(() => {
        resolve(chosen);
      });
    });
  };

export function showQuoteSavedModal({ localSwal, finalQuote }) {
    return new Promise((resolve) => {
      let chosen = null;
      localSwal({
        icon: null,
        title: '',
        html: `
          <div class="qsave-dialog-wrapper">
            <div class="qsave-header">
              <div class="qsave-badge-container">
                <div class="qsave-badge-icon">
                  <svg class="qsave-check-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
                    <polyline class="qsave-check-path" points="20 6 9 17 4 12"/>
                  </svg>
                </div>
              </div>
              <div class="qsave-status-pill">
                <span class="qsave-status-dot"></span>
                Guardado exitoso
              </div>
              <h3 class="qsave-title">¡Cotización guardada!</h3>
              <div class="qsave-code-chip">
                <span class="qsave-code-label">Código</span>
                <span class="qsave-code-val">${finalQuote.code || 'COT'}</span>
              </div>
              <p class="qsave-subtitle">¿Qué deseas hacer ahora?</p>
            </div>

            <div class="qsave-cards-grid">
              <div class="qsave-card is-print" data-action="print" role="button" tabindex="0">
                <div class="qsave-card-icon-box is-blue">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M6 9V2h12v7"/>
                    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/>
                    <rect x="6" y="14" width="12" height="8"/>
                  </svg>
                </div>
                <div class="qsave-card-content">
                  <div class="qsave-card-top-row">
                    <span class="qsave-card-title">Imprimir / PDF</span>
                    <span class="qsave-pill is-blue">Documento</span>
                  </div>
                  <div class="qsave-card-desc">Generar o imprimir cotización, contrato o formato sin precios</div>
                </div>
                <div class="qsave-card-arrow">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M5 12h14M12 5l7 7-7 7"/>
                  </svg>
                </div>
              </div>

              <div class="qsave-card is-whatsapp" data-action="whatsapp" role="button" tabindex="0">
                <div class="qsave-card-icon-box is-emerald">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
                  </svg>
                </div>
                <div class="qsave-card-content">
                  <div class="qsave-card-top-row">
                    <span class="qsave-card-title">WhatsApp</span>
                    <span class="qsave-pill is-emerald">Chat Directo</span>
                  </div>
                  <div class="qsave-card-desc">Enviar resumen de cotización pre-cargado al cliente</div>
                </div>
                <div class="qsave-card-arrow">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M5 12h14M12 5l7 7-7 7"/>
                  </svg>
                </div>
              </div>
            </div>
          </div>
        `,
        showCancelButton: true,
        showConfirmButton: false,
        cancelButtonText: 'Cerrar',
        width: '520px',
        customClass: {
          popup: 'qsave-swal-popup',
          cancelButton: 'qsave-cancel-btn'
        },
        didOpen: (popup) => {
          const cards = popup.querySelectorAll('.qsave-card');
          cards.forEach(card => {
            const selectCard = () => {
              chosen = card.getAttribute('data-action');
              Swal.close();
            };
            card.addEventListener('click', selectCard);
            card.addEventListener('keydown', (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                selectCard();
              }
            });
          });
        }
      }).then(() => {
        resolve(chosen);
      });
    });
  };
