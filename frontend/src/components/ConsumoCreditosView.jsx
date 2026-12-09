import React from 'react';
import { RefreshCw, ExternalLink } from 'lucide-react';

export default function ConsumoCreditosView({ creditos, cargando, onRefrescar, onAbrirVideo }) {
  const saldoEl = creditos?.saldos?.elevenlabs;
  const saldoHg = creditos?.saldos?.heygen;
  const totales = creditos?.totales || { caracteres: 0, segundosAvatar: 0, minutosRender: 0 };
  const videos = creditos?.videos || [];

  const limiteEl = Number(saldoEl?.limiteCaracteres || 0);
  const usadosEl = Number(saldoEl?.caracteresUsados || 0);
  const porcentajeEl = limiteEl > 0 ? Math.min(100, Math.round((usadosEl / limiteEl) * 100)) : 0;
  const renovacionEl = saldoEl?.renovacion
    ? new Date(saldoEl.renovacion).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
    : null;

  const segRestantesHg = typeof saldoHg?.saldoUsd === 'number'
    ? Math.floor(saldoHg.saldoUsd / 0.09)
    : null;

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
          {saldoEl?.conectado && limiteEl > 0 && (
            <div style={{ marginTop: 8 }}>
              <div style={{ height: 6, background: '#e2e8f0', borderRadius: 999, overflow: 'hidden' }}>
                <div style={{ width: `${porcentajeEl}%`, height: '100%', background: porcentajeEl > 85 ? '#dc2626' : '#0f766e' }} />
              </div>
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
                {usadosEl.toLocaleString('es-CO')} / {limiteEl.toLocaleString('es-CO')} ({porcentajeEl}%)
                {renovacionEl ? ` · Renueva ${renovacionEl}` : ''}
              </div>
            </div>
          )}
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
              ? `Saldo disponible: ${saldoHg.creditosDisponibles}${segRestantesHg !== null ? ` (~${segRestantesHg} s Avatar VI Turbo)` : ''}`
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
              <th></th>
            </tr>
          </thead>
          <tbody>
            {videos.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', color: '#64748b', padding: 24 }}>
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
                  <td style={{ textAlign: 'right' }}>
                    {onAbrirVideo && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => onAbrirVideo(v.id)}
                      >
                        <ExternalLink size={12} /> Abrir
                      </button>
                    )}
                  </td>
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
