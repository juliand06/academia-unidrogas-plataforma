import React from 'react';
import { Play } from 'lucide-react';
import { api } from '../services/api';

function formatoEstado(estado) {
  if (estado === 'aprobado') return { cls: 'badge-aprobado', texto: 'Aprobado' };
  if (estado === 'en_revision') return { cls: 'badge-revision', texto: 'En revisión' };
  if (estado === 'borrador') return { cls: 'badge-borrador', texto: 'Borrador' };
  if (estado === 'error' || estado === 'rechazado') return { cls: 'badge-error', texto: estado === 'error' ? 'Con error' : 'Rechazado' };
  return { cls: 'badge-proceso', texto: 'Renderizando' };
}

function formatoOrientacion(ori) {
  if (ori === 'ambas') return '16:9 · 9:16';
  if (ori === 'vertical') return '9:16';
  return '16:9';
}

function formatearFecha(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const hoy = new Date();
  if (d.toDateString() === hoy.toDateString()) return 'Hoy';
  return d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short' });
}

export default function MisVideosView({ videos = [], onAbrirVideo, onRefrescar }) {
  async function lanzarBorrador(e, id) {
    e.stopPropagation();
    await api.publicarBorrador(id);
    if (onRefrescar) onRefrescar();
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Mis videos</h1>
          <p>Todo el contenido de la Academia en un solo lugar, con su estado.</p>
        </div>
      </div>

      <div className="table-wrap">
        <table className="studio-table">
          <thead>
            <tr>
              <th>Título</th>
              <th>Curso</th>
              <th>Formatos</th>
              <th>Estado</th>
              <th>Creado por</th>
              <th>Actualizado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {videos.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', color: '#64748b', padding: 28 }}>
                  Aún no hay videos creados. Empieza desde "Nuevo video".
                </td>
              </tr>
            ) : (
              videos.map((v) => {
                const st = formatoEstado(v.estado);
                return (
                  <tr
                    key={v.id}
                    className="clickable"
                    onClick={async () => {
                      const res = await api.obtenerVideo(v.id);
                      if (onAbrirVideo) onAbrirVideo(res.video);
                    }}
                  >
                    <td style={{ fontWeight: 600 }}>{v.titulo}</td>
                    <td style={{ color: '#475569' }}>{v.curso || 'General'}</td>
                    <td style={{ color: '#475569' }}>{formatoOrientacion(v.orientacion)}</td>
                    <td><span className={`badge ${st.cls}`}>{st.texto}</span></td>
                    <td style={{ color: '#475569' }}>{v.creador_nombre || 'Equipo'}</td>
                    <td style={{ color: '#64748b' }}>{formatearFecha(v.creado_en)}</td>
                    <td style={{ textAlign: 'right' }}>
                      {v.estado === 'borrador' && (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={(e) => lanzarBorrador(e, v.id)}
                        >
                          <Play size={12} /> Generar
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
