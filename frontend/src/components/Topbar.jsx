import React from 'react';

export default function Topbar({ titulo, subtitulo, onExportCsv }) {
  return (
    <header className="topbar">
      <div>
        <h1>{titulo}</h1>
        <p>{subtitulo}</p>
      </div>
      <button type="button" className="btn-secondary" onClick={onExportCsv}>
        Descargar reporte CSV
      </button>
    </header>
  );
}
