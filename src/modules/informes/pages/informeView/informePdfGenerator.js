import { PDF_AVOID_SPLIT_SELECTOR, measureSafeBreakPositions } from './informeViewUtils';

export async function generarPdfInformeDoc({ actionsBarRef, docRef }) {
    const { default: html2canvas } = await import('html2canvas');
    const { default: jsPDF } = await import('jspdf');
    const el = docRef.current;
    if (!el) return null;

    // Esperar a que se carguen todas las imágenes dentro del documento para
    // evitar ancho/alto de 0 en el canvas
    const imgs = Array.from(el.querySelectorAll('img')).filter(img => !img.complete);
    if (imgs.length > 0) {
      await Promise.race([
        Promise.all(imgs.map(img => new Promise(r => { img.onload = r; img.onerror = r; }))),
        new Promise(r => setTimeout(r, 5000)) // timeout de 5 segundos máximo
      ]);
    }

    // Ocultar elementos que no deben aparecer en el PDF (actions-bar,
    // .no-print, position:sticky/fixed que html2canvas renderiza raro).
    const previouslyHidden = [];
    const stickyElements = [];
    const restoreStyles = () => {
      previouslyHidden.forEach(({ el, prev }) => { el.style.display = prev; });
      stickyElements.forEach(({ el, prev }) => {
        el.style.position = prev.position;
        el.style.top = prev.top;
        el.style.zIndex = prev.zIndex;
        el.style.backdropFilter = prev.backdropFilter;
      });
    };
    try {
      if (actionsBarRef.current) {
        previouslyHidden.push({ el: actionsBarRef.current, prev: actionsBarRef.current.style.display });
        actionsBarRef.current.style.display = 'none';
      }
      el.querySelectorAll('.no-print').forEach((n) => {
        previouslyHidden.push({ el: n, prev: n.style.display });
        n.style.display = 'none';
      });
      el.querySelectorAll('*').forEach((n) => {
        const cs = window.getComputedStyle(n);
        if (cs.position === 'sticky' || cs.position === 'fixed') {
          stickyElements.push({
            el: n,
            prev: {
              position: n.style.position,
              top: n.style.top,
              zIndex: n.style.zIndex,
              backdropFilter: n.style.backdropFilter || n.style.webkitBackdropFilter,
            },
          });
          n.style.position = 'static';
          n.style.top = 'auto';
          n.style.zIndex = 'auto';
          n.style.backdropFilter = 'none';
          n.style.webkitBackdropFilter = 'none';
        }
      });
    } catch (e) {
      console.warn('Pre-capture cleanup failed:', e);
    }

    // Dimensiones de la página A4 y margen del PDF (1cm, alineado con el
    // padding-top del .iv-documento). Se calculan ANTES de la captura
    // porque el clon necesita el ancho útil de la página.
    const pdf = new jsPDF('p', 'mm', 'a4');
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const marginMm = 10; // 1 cm
    const usableW = pageW - marginMm * 2;
    const usableH = pageH - marginMm * 2;
    const targetWidthPx = (usableW / 25.4) * 96;

    // Intervalos de contenido (líneas de texto y elementos no-divisibles)
    // con los que se calculan cortes de página limpios. Se llenan dentro
    // de `onclone` (sobre el MISMO clon que captura html2canvas) para que
    // coincidan 1:1 con el canvas resultante.
    let safeBreakIntervals = [];
    let clonedDayRanges = [];
    let clonedImagesRange = null;

    // El logo del encabezado se muestra con filter: invert(1) porque es el
    // logo BLANCO de la marca (/logo.png = Oficial_JDL_blanco.png).
    // html2canvas NO aplica filtros CSS, así que en el PDF el logo saldría
    // blanco-sobre-blanco (invisible). Generamos la versión ya invertida
    // con un canvas del documento real (donde la imagen ya está cargada) y
    // la inyectamos en el clon que se va a capturar.
    let logoDataUrl = '';
    try {
      const headerLogo = el.querySelector('.iv-header-left img');
      if (headerLogo && headerLogo.naturalWidth > 0) {
        const logoCanvas = document.createElement('canvas');
        logoCanvas.width = headerLogo.naturalWidth;
        logoCanvas.height = headerLogo.naturalHeight;
        const logoCtx = logoCanvas.getContext('2d');
        logoCtx.drawImage(headerLogo, 0, 0);
        const imageData = logoCtx.getImageData(0, 0, logoCanvas.width, logoCanvas.height);
        const px = imageData.data;
        for (let i = 0; i < px.length; i += 4) {
          px[i] = 255 - px[i];
          px[i + 1] = 255 - px[i + 1];
          px[i + 2] = 255 - px[i + 2];
        }
        logoCtx.putImageData(imageData, 0, 0);
        logoDataUrl = logoCanvas.toDataURL('image/png');
      }
    } catch (e) {
      console.warn('No se pudo generar la versión invertida del logo:', e);
    }

    let canvas;
    try {
      canvas = await html2canvas(el, {
        scale: 2,
        backgroundColor: '#ffffff',
        logging: false,
        useCORS: true,
        // Viewport de escritorio fijo
        windowWidth: Math.max(el.scrollWidth, 1024),
        windowHeight: Math.max(el.scrollHeight, Math.ceil(targetWidthPx * 1.5)),
        onclone: (clonedDoc) => {
          try {
            clonedDoc.querySelectorAll('.no-print').forEach((n) => {
              n.style.display = 'none';
            });
            const colabSidebar = clonedDoc.querySelector('.colab-sidebar');
            if (colabSidebar) colabSidebar.style.display = 'none';

            const docEl = clonedDoc.querySelector('.iv-documento');
            if (docEl) {
              docEl.style.width = `${Math.ceil(targetWidthPx)}px`;
              docEl.style.maxWidth = 'none';
              docEl.style.margin = '0 auto';
              docEl.style.boxSizing = 'border-box';
              docEl.style.boxShadow = 'none';
              docEl.style.border = 'none';
            }
            const container = clonedDoc.querySelector('.informe-print-container');
            if (container) {
              container.style.width = '100%';
              container.style.maxWidth = 'none';
            }

            // Inyectar estilos optimizados para que cada día quepa completo en su hoja
            const pdfStyle = clonedDoc.createElement('style');
            pdfStyle.textContent = [
              '.iv-day-block { margin-bottom: 0 !important; padding: 0.8rem 1rem !important; border: none !important; box-shadow: none !important; }',
              '.iv-sheet-header { padding-bottom: 0.35rem !important; }',
              '.iv-meta-grid-full { margin-top: 0.4rem !important; padding: 0.35rem 0.6rem !important; }',
              '.iv-meta-bar-compact { margin-top: 0.3rem !important; padding: 0.25rem 0.6rem !important; }',
              '.iv-day-ribbon { margin-top: 0.35rem !important; margin-bottom: 0.45rem !important; padding: 0.25rem 0.6rem !important; }',
              '.iv-two-col-layout { gap: 0.5rem !important; }',
              '.iv-col-card { padding: 0.4rem 0.6rem !important; }',
              '.iv-day-block, .iv-two-col-layout, .iv-col-card { page-break-inside: auto !important; break-inside: auto !important; }',
              '.iv-menu-item-card, .iv-menu-grupo-pill, .iv-montaje-top-box, .iv-montaje-chips-box, .iv-montaje-mantel-box, .iv-montaje-subcard, .iv-montaje-obs-callout { page-break-inside: avoid !important; break-inside: avoid !important; }',
              '.iv-empty-service-box-wide { padding: 1.2rem 1rem !important; }',
              '.iv-imagenes { gap: 0.5rem !important; margin-top: 0 !important; }',
              '.iv-imagen-item { width: 200px !important; }',
              '.iv-imagen-thumb { width: 200px !important; height: 200px !important; }',
              '.iv-imagen-thumb img { max-width: 100% !important; max-height: 100% !important; }',
            ].join('\n');
            clonedDoc.head.appendChild(pdfStyle);

            if (logoDataUrl) {
              const headerLogos = clonedDoc.querySelectorAll('.iv-header-left img');
              headerLogos.forEach(logo => {
                logo.src = logoDataUrl;
                logo.removeAttribute('srcset');
                logo.style.filter = 'none';
              });
            }
            clonedDoc.querySelectorAll('.iv-sheet-logo').forEach(logo => {
              logo.style.filter = 'none';
            });

            // Medir las posiciones exactas de cada día sobre el clon
            if (docEl) {
              const rootRect = docEl.getBoundingClientRect();
              const rootTop = rootRect.top;

              const dayEls = Array.from(docEl.querySelectorAll('.iv-day-block'));
              clonedDayRanges = dayEls.map((db, idx) => {
                const r = db.getBoundingClientRect();
                return {
                  index: idx,
                  top: r.top - rootTop,
                  bottom: r.bottom - rootTop,
                  height: r.height,
                };
              });

              const imgsEl = docEl.querySelector('.iv-imagenes');
              if (imgsEl) {
                const ir = imgsEl.getBoundingClientRect();
                clonedImagesRange = {
                  top: ir.top - rootTop,
                  bottom: ir.bottom - rootTop,
                  height: ir.height,
                };
              }

              safeBreakIntervals = measureSafeBreakPositions(docEl, PDF_AVOID_SPLIT_SELECTOR);
            }
          } catch (e) { /* ignore */ }
        }
      });
    } finally {
      restoreStyles();
    }

    const mmPerPx = usableW / canvas.width;
    const pageContentPxH = usableH / mmPerPx;
    const canvasScale = canvas.width / targetWidthPx;

    if (!clonedDayRanges || clonedDayRanges.length === 0) {
      clonedDayRanges = [{ index: 0, top: 0, bottom: canvas.height / canvasScale, height: canvas.height / canvasScale }];
    }

    let isFirstPage = true;

    // Procesar cada día de forma independiente: cada día va en su propia(s) hoja(s)
    for (const dRange of clonedDayRanges) {
      const dayTopPx = Math.max(0, Math.round(dRange.top * canvasScale));
      const dayBottomPx = Math.min(canvas.height, Math.round(dRange.bottom * canvasScale));
      const dayHeightPx = dayBottomPx - dayTopPx;
      if (dayHeightPx <= 0) continue;

      // Si el día cabe en 1 hoja (hasta un 15% de tolerancia para que comentarios finales no se partan)
      if (dayHeightPx <= pageContentPxH * 1.15) {
        if (!isFirstPage) pdf.addPage();
        isFirstPage = false;

        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = canvas.width;
        pageCanvas.height = dayHeightPx;
        const pCtx = pageCanvas.getContext('2d');
        pCtx.fillStyle = '#ffffff';
        pCtx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
        pCtx.drawImage(
          canvas,
          0, dayTopPx, canvas.width, dayHeightPx,
          0, 0, pageCanvas.width, dayHeightPx
        );

        const sliceImg = pageCanvas.toDataURL('image/png');
        if (dayHeightPx <= pageContentPxH) {
          pdf.addImage(sliceImg, 'PNG', marginMm, marginMm, usableW, dayHeightPx * mmPerPx);
        } else {
          // Ajustar proporcionalmente para que todo el día quepa completo en la hoja sin cortarse
          const scale = pageContentPxH / dayHeightPx;
          const fitW = usableW * scale;
          const offsetX = marginMm + (usableW - fitW) / 2;
          pdf.addImage(sliceImg, 'PNG', offsetX, marginMm, fitW, usableH);
        }
      } else {
        // Si el día es excepcionalmente largo (más de 1.15 páginas), paginar SOLO este día
        let dayY = dayTopPx;
        const minH = pageContentPxH * 0.2;
        while (dayY < dayBottomPx) {
          const targetY = dayY + pageContentPxH;
          if (targetY >= dayBottomPx) {
            if (!isFirstPage) pdf.addPage();
            isFirstPage = false;
            const sliceH = dayBottomPx - dayY;
            const pageCanvas = document.createElement('canvas');
            pageCanvas.width = canvas.width;
            pageCanvas.height = sliceH;
            const pCtx = pageCanvas.getContext('2d');
            pCtx.fillStyle = '#ffffff';
            pCtx.fillRect(0, 0, pageCanvas.width, sliceH);
            pCtx.drawImage(canvas, 0, dayY, canvas.width, sliceH, 0, 0, pageCanvas.width, sliceH);
            pdf.addImage(pageCanvas.toDataURL('image/png'), 'PNG', marginMm, marginMm, usableW, sliceH * mmPerPx);
            break;
          }

          let cut = targetY;
          for (const it of safeBreakIntervals) {
            const itT = Math.round(it.t * canvasScale);
            const itB = Math.round(it.b * canvasScale);
            if (itT <= dayY) continue;
            if (itT >= targetY) break;
            if (itB > targetY) {
              const elemH = itB - itT;
              const fillRatio = (itT - dayY) / pageContentPxH;
              // Si el elemento es muy alto y cortar antes de él dejaría la página con menos del 55% de contenido,
              // no cortar aquí arriba para no dejar la hoja vacía debajo del encabezado:
              if (elemH > pageContentPxH * 0.35 && fillRatio < 0.55) {
                continue;
              }
              cut = itT;
              break;
            }
          }
          if (cut - dayY < minH) cut = targetY;

          if (!isFirstPage) pdf.addPage();
          isFirstPage = false;
          const sliceH = cut - dayY;
          const pageCanvas = document.createElement('canvas');
          pageCanvas.width = canvas.width;
          pageCanvas.height = sliceH;
          const pCtx = pageCanvas.getContext('2d');
          pCtx.fillStyle = '#ffffff';
          pCtx.fillRect(0, 0, pageCanvas.width, sliceH);
          pCtx.drawImage(canvas, 0, dayY, canvas.width, sliceH, 0, 0, pageCanvas.width, sliceH);
          pdf.addImage(pageCanvas.toDataURL('image/png'), 'PNG', marginMm, marginMm, usableW, sliceH * mmPerPx);
          dayY = cut;
        }
      }
    }

    // 2. Procesar imágenes si existen (siempre en hoja nueva independiente)
    if (clonedImagesRange && clonedImagesRange.height > 0) {
      const imgTopPx = Math.max(0, Math.round(clonedImagesRange.top * canvasScale));
      const imgBottomPx = Math.min(canvas.height, Math.round(clonedImagesRange.bottom * canvasScale));
      const imgHeightPx = imgBottomPx - imgTopPx;
      if (imgHeightPx > 0) {
        if (!isFirstPage) pdf.addPage();
        isFirstPage = false;
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = canvas.width;
        pageCanvas.height = Math.min(imgHeightPx, pageContentPxH);
        const pCtx = pageCanvas.getContext('2d');
        pCtx.fillStyle = '#ffffff';
        pCtx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
        pCtx.drawImage(canvas, 0, imgTopPx, canvas.width, pageCanvas.height, 0, 0, pageCanvas.width, pageCanvas.height);
        pdf.addImage(pageCanvas.toDataURL('image/png'), 'PNG', marginMm, marginMm, usableW, pageCanvas.height * mmPerPx);
      }
    }

    return pdf;
  }
