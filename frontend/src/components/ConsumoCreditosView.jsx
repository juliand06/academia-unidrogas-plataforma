import React from 'react';
import { RefreshCw } from 'lucide-react';

export default function ConsumoCreditosView({ creditos, cargando, onRefrescar }) {
  const saldoEl = creditos?.saldos?.elevenlabs;
  const saldoHg = creditos?.saldos?.heygen;
  const totales = creditos?.totales || { caracteres: 0, segundosAvatar: 0, minutosRender: 0 };
  const videos = creditos?.videos || [];

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Consumo de créditos</h1>
          <p>Cuánto gasta cada video en ElevenLabs, HeyGen y render, para el informe a gerencia.</p>
        </div>
        <button type="button" className="btn btn-sm" onClick={onRefrescar} disabled={cargando}>
          <RefreshCw size={13} /> {cargando ? 'Actualizando...' : 'Actualizar saldos'}
        </button>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">ElevenLabs · voz</div>
          <div className="kpi-val">{totales.caracteres.toLocaleString('es-CO')}</div>
          <div className="kpi-sub">caracteres usados en el portal</div>
          <div className="kpi-saldo">
            {saldoEl?.conectado
              ? `Saldo disponible: ${Number(saldoEl.caracteresDisponibles || 0).toLocaleString('es-CO')} (${saldoEl.plan})`
              : `Modo: ${saldoEl?.plan || 'Simulación'}`}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">HeyGen · avatar</div>
          <div className="kpi-val">{totales.segundosAvatar}</div>
          <div className="kpi-sub">segundos de avatar estimados</div>
          <div className="kpi-saldo">
            {saldoHg?.conectado
              ? `Saldo disponible: ${saldoHg.creditosDisponibles} créditos`
              : saldoHg?.detalle || 'Pendiente de saldo API'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Motor de render</div>
          <div className="kpi-val">{totales.minutosRender}</div>
          <div className="kpi-sub">minutos renderizados (Remotion 1080p)</div>
          <div className="kpi-saldo">Motor local activo · US$0 y sin marca de agua</div>
        </div>
      </div>

      <div className="table-wrap" style={{ marginBottom: 16 }}>
        <table className="studio-table">
          <thead>
            <tr>
              <th>Video</th>
              <th>Versiones</th>
              <th>Voz (caracteres)</th>
              <th>Avatar (seg)</th>
              <th>Render (min)</th>
              <th>Creado por</th>
            </tr>
          </thead>
          <tbody>
            {videos.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', color: '#64748b', padding: 24 }}>
                  Aún no hay consumos registrados.
                </td>
              </tr>
            ) : (
              videos.map((v) => (
                <tr key={v.id}>
                  <td style={{ fontWeight: 600 }}>{v.titulo}</td>
                  <td>{v.version || 1}</td>
                  <td>{v.caracteres_elevenlabs ? Number(v.caracteres_elevenlabs).toLocaleString('es-CO') : '—'}</td>
                  <td>{v.segundos_avatar ? Math.round(v.segundos_avatar) : '—'}</td>
                  <td>{v.minutos_render ? Number(v.minutos_render).toFixed(1) : '—'}</td>
                  <td style={{ color: '#475569' }}>{v.creador_nombre || 'Equipo'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="info-banner" style={{ marginBottom: 0 }}>
        Alerta configurable: avisar al administrador cuando el saldo de HeyGen o ElevenLabs baje del umbral definido. Los re-renderizados por ajuste no consumen voz ni avatar.
      </div>
    </div>
  );
}
