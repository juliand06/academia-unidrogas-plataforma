import React, { useEffect } from 'react';

export default function Toast({ mensaje, onCerrar }) {
  useEffect(() => {
    if (!mensaje) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mensaje, onCerrar]);

  if (!mensaje) return null;
  return (
    <div className="toast" role="status" aria-live="polite">
      <span>{mensaje}</span>
      <button type="button" className="toast-close" aria-label="Cerrar notificación" onClick={onCerrar}>
        ×
      </button>
    </div>
  );
}
