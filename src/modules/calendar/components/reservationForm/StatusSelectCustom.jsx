import { createPortal } from 'react-dom';
import { isAutoStatus } from '../../constants';
import { useEffect, useRef, useState } from 'react';

export default function StatusSelectCustom({ value, options, onChange, disabled, size = 'sm' }) {
  const [isOpen, setIsOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState(null);
  const containerRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      const insideButton = containerRef.current && containerRef.current.contains(event.target);
      const insideMenu = menuRef.current && menuRef.current.contains(event.target);
      if (!insideButton && !insideMenu) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const closeMenu = (event) => {
      const insideMenu = menuRef.current && menuRef.current.contains(event.target);
      if (!insideMenu) setIsOpen(false);
    };
    window.addEventListener('resize', closeMenu);
    window.addEventListener('scroll', closeMenu, true);
    return () => {
      window.removeEventListener('resize', closeMenu);
      window.removeEventListener('scroll', closeMenu, true);
    };
  }, [isOpen]);

  const selectedOption = options.find(o => o.key === value) || options[0];
  const isSm = size === 'sm';
  const fontSize = isSm ? '12.5px' : '15px';
  const padding = isSm ? '6px 8px' : '10px 14px';
  const dotSize = isSm ? '8px' : '12px';
  const openMenu = () => {
    if (disabled) return;
    if (isOpen) {
      setIsOpen(false);
      return;
    }

    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const menuWidth = Math.max(rect.width, 220);
    const estimatedHeight = Math.min(260, Math.max(148, options.length * 38 + 12));
    const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 1024;
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 768;
    const spaceBelow = viewportHeight - rect.bottom;
    const shouldOpenAbove = spaceBelow < estimatedHeight && rect.top > spaceBelow;
    const maxHeight = shouldOpenAbove
      ? Math.min(260, Math.max(140, rect.top - 12))
      : Math.min(260, Math.max(140, viewportHeight - rect.bottom - 12));

    setMenuPosition({
      width: menuWidth,
      left: Math.max(8, Math.min(rect.left, viewportWidth - menuWidth - 8)),
      top: shouldOpenAbove
        ? Math.max(8, rect.top - maxHeight - 6)
        : Math.min(rect.bottom + 6, viewportHeight - maxHeight - 8),
      maxHeight
    });
    setIsOpen(true);
  };

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%', fontSize, userSelect: 'none' }}>
      <div
        onClick={openMenu}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: isSm ? '6px' : '10px',
          padding: isSm ? '4px 10px' : padding,
          background: disabled ? '#f1f5f9' : `${selectedOption?.color || '#cbd5e1'}14`,
          border: '1.5px solid',
          borderColor: disabled ? '#cbd5e1' : `${selectedOption?.color || '#cbd5e1'}55`,
          borderRadius: isSm ? '20px' : '9px',
          cursor: disabled ? 'not-allowed' : 'pointer',
          color: disabled ? '#94a3b8' : (selectedOption?.color || '#0f172a'),
          fontWeight: '700'
        }}
      >
        <span style={{
          width: dotSize,
          height: dotSize,
          borderRadius: '50%',
          background: selectedOption?.color || '#cbd5e1',
          boxShadow: `0 0 0 2px white, 0 0 0 3px ${selectedOption?.color || '#cbd5e1'}80`
        }} />
        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {selectedOption?.key}
        </span>
        <span style={{ opacity: 0.7, fontSize: isSm ? '9px' : '11px', color: selectedOption?.color || '#0f172a' }}>▼</span>
      </div>

      {isOpen && menuPosition && createPortal(
        <div
          ref={menuRef}
          onWheel={(event) => event.stopPropagation()}
          style={{
          position: 'fixed',
          top: menuPosition.top,
          left: menuPosition.left,
          width: menuPosition.width,
          background: 'white',
          border: '1px solid #cbd5e1',
          borderRadius: '8px',
          boxShadow: '0 18px 40px rgba(15, 23, 42, 0.22)',
          zIndex: 9999999,
          maxHeight: menuPosition.maxHeight,
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          padding: '6px'
        }}>
          {options.map(option => {
            const isAuto = isAutoStatus(option.key);
            const isSelected = value === option.key;
            return (
              <div
                key={option.key}
                onMouseDown={(event) => {
                  event.preventDefault();
                  if (!isAuto) {
                    onChange(option.key);
                    setIsOpen(false);
                  }
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '8px 10px',
                  borderRadius: '6px',
                  cursor: isAuto ? 'not-allowed' : 'pointer',
                  background: isSelected ? '#eff6ff' : 'transparent',
                  opacity: isAuto ? 0.5 : 1,
                  transition: 'background 0.15s'
                }}
                onMouseOver={(e) => {
                  if (!isAuto && !isSelected) e.currentTarget.style.background = '#f8fafc';
                }}
                onMouseOut={(e) => {
                  if (!isAuto && !isSelected) e.currentTarget.style.background = 'transparent';
                }}
              >
                <span style={{
                  width: dotSize,
                  height: dotSize,
                  borderRadius: '50%',
                  background: option.color,
                  boxShadow: `0 0 0 2px ${isSelected ? '#eff6ff' : 'white'}, 0 0 0 3px ${option.color}60`,
                  flexShrink: 0
                }} />
                <span style={{ fontWeight: '600', color: '#334155', fontSize: '12px' }}>
                  {option.key}
                </span>
              </div>
            );
          })}
        </div>,
        document.body
      )}
    </div>
  );
}
