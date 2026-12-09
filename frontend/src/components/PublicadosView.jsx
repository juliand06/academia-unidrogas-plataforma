import React, { useState, useEffect, useCallback } from 'react';
import {
  Film,
  CheckCircle2,
  Clock,
  BookOpen,
  Eye,
  Download,
  RefreshCw,
} from 'lucide-react';
import { api } from '../services/api';
import {
  formatearFechaBogota,
  formatearTiempoRelativo,
  descargarCsvVideos,
} from '../utils/format';
import { Button, Card, Badge, KpiCard, EmptyState, Skeleton, Drawer } from './ui';

const ETIQUETAS_ACCION = {
  LOGIN: 'Inició sesión',
  CREAR_VIDEO: 'Encoló una nueva cápsula de video',
  VIDEO_LISTO_REVISION: 'Cápsula lista para revisión clínica',
  APROBAR_VIDEO: 'Aprobó una cápsula para publicación',
  RECHAZAR_VIDEO: 'Rechazó una cápsula con observaciones',
  ERROR_PIPELINE_VIDEO: 'Error en la producción de video',
  CONSULTAR_RAG: 'Consultó manuales oficiales',
  CARGAR_DOCUMENTO_RAG: 'Agregó un manual a la biblioteca',
  DESACTIVAR_DOCUMENTO_RAG: 'Archivó un manual de la biblioteca',
  CREAR_USUARIO: 'Creó una cuenta de integrante',
  DESACTIVAR_USUARIO: 'Desactivó una cuenta de usuario',
};

function tonoEstado(estado) {
  if (estado === 'aprobado') return 'success';
  if (estado === 'en_revision') return 'info';
  if (estado === 'error' || estado === 'rechazado') return 'danger';
  return 'warning';
}

export default function PublicadosView({ estadisticas, onNotificar }) {
  const [busqueda, setBusqueda] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState('');
  const [pagina, setPagina] = useState(1);
  const [videos, setVideos] = useState([]);
  const [total, setTotal] = useState(0);
  const [auditoria, setAuditoria] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [videoDetalle, setVideoDetalle] = useState(null);

  const cargar = useCallback(async (q, est, pag) => {
    setCargando(true);
    setError('');
    try {
      const [vidRes, audRes] = await Promise.all([
        api.listarVideos({ busqueda: q, estado: est, pagina: pag, limite: 10 }),
        api.listarAuditoria({ pagina: 1, limite: 12 }),
      ]);
      setVideos(vidRes.videos || []);
      setTotal(vidRes.total || 0);
      setAuditoria(audRes.registros || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => cargar(busqueda, estadoFiltro, pagina), 300);
    return () => clearTimeout(t);
  }, [busqueda, estadoFiltro, pagina, cargar]);

  async function abrirDetalle(id) {
    try {
      const res = await api.obtenerVideo(id);
      if (res.ok) setVideoDetalle(res.video);
    } catch (err) {
      onNotificar(err.message);
    }
  }

  async function exportarFiltrado() {
    try {
      const res = await api.listarVideos({ busqueda, estado: estadoFiltro, pagina: 1, limite: 200 });
      if (!res.videos?.length) {
        onNotificar('No hay videos con los filtros actuales.');
        return;
      }
      descargarCsvVideos(res.videos);
      onNotificar('Reporte CSV filtrado descargado.');
    } catch (err) {
      onNotificar(err.message);
    }
  }

  const resGlobal = estadisticas?.resumen || {};
  const porSemana = estadisticas?.porSemana || [];
  const porIntegrante = estadisticas?.porIntegrante || [];
  const pctManual = resGlobal.total_videos
    ? Math.round(((resGlobal.videos_con_rag_pleno || 0) / resGlobal.total_videos) * 100)
    : 0;
  const maxSemana = Math.max(1, ...porSemana.map((s) => s.total));
  const maxIntegrante = Math.max(1, ...porIntegrante.map((p) => p.videos));
  const totalPaginas = Math.max(1, Math.ceil(total / 10));

  return (
    <>
      <div className="kpi-grid">
        <KpiCard label="Videos totales" value={resGlobal.total_videos || 0} meta="Producción acumulada" icon={Film} tone="brand" />
        <KpiCard label="Aprobados" value={resGlobal.videos_aprobados || 0} meta="Listos para publicar" icon={CheckCircle2} tone="green" />
        <KpiCard label="En revisión" value={resGlobal.videos_en_revision || 0} meta="Pendientes de aval clínico" icon={Clock} tone="warn" />
        <KpiCard label="Con respaldo oficial" value={`${pctManual}%`} meta="Basados en manuales vigentes" icon={BookOpen} tone="brand" />
      </div>

      <div className="charts-grid">
        <Card title="Videos por semana" subtitle="Evolución de producción semanal">
          {porSemana.length === 0 ? (
            <p className="ui-field__hint">Aún no hay suficientes semanas registradas.</p>
          ) : (
            <svg viewBox="0 0 380 145" className="chart-svg" role="img" aria-label="Gráfica de videos por semana">
              {porSemana.map((s, i) => {
                const barW = Math.min(38, 300 / porSemana.length - 8);
                const x = 26 + i * (barW + 16);
                const h = Math.max(10, Math.round((s.total / maxSemana) * 90));
                return (
                  <g key={s.semana}>
                    <rect x={x} y={108 - h} width={barW} height={h} rx="5" fill="#004b8d" />
                    <text x={x + barW / 2} y={100 - h} textAnchor="middle" fontSize="11" fontWeight="600" fill="#0f172a">
                      {s.total}
                    </text>
                    <text x={x + barW / 2} y={128} textAnchor="middle" fontSize="10" fill="#64748b">
                      {s.semana.slice(-3)}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
        </Card>

        <Card title="Producción por integrante" subtitle="Cápsulas creadas por persona">
          {porIntegrante.length === 0 ? (
            <p className="ui-field__hint">Sin registros de producción todavía.</p>
          ) : (
            <div className="bars-list">
              {porIntegrante.slice(0, 5).map((p) => (
                <div key={p.nombre} className="bar-row">
                  <span className="cell-truncate" title={p.nombre}>{p.nombre}</span>
                  <div className="bar-track">
                    <div className="bar-fill bar-fill--green" style={{ width: `${Math.round((p.videos / maxIntegrante) * 100)}%` }} />
                  </div>
                  <strong style={{ textAlign: 'right' }}>{p.videos}</strong>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card
        title={`Catálogo de cápsulas (${total})`}
        bodyClassName="ui-card__body--flush"
        actions={
          <>
            <select
              aria-label="Filtrar por estado"
              style={{ width: 160, padding: '7px 10px', fontSize: 13 }}
              value={estadoFiltro}
              onChange={(e) => {
                setPagina(1);
                setEstadoFiltro(e.target.value);
              }}
            >
              <option value="">Todos los estados</option>
              <option value="en_revision">En revisión</option>
              <option value="aprobado">Aprobados</option>
              <option value="rechazado">Rechazados</option>
              <option value="error">Con error</option>
            </select>
            <input
              type="search"
              aria-label="Buscar cápsulas"
              placeholder="Buscar título o autor..."
              style={{ width: 200, padding: '7px 10px', fontSize: 13 }}
              value={busqueda}
              onChange={(e) => {
                setPagina(1);
                setBusqueda(e.target.value);
              }}
            />
            <Button variant="secondary" size="sm" icon={Download} onClick={exportarFiltrado}>
              Exportar CSV
            </Button>
          </>
        }
      >
        {error && (
          <div style={{ padding: '16px 20px 0' }}>
            <div className="alert alert--error" role="alert">
              <span>{error}</span>
              <Button variant="ghost" size="sm" icon={RefreshCw} onClick={() => cargar(busqueda, estadoFiltro, pagina)}>
                Reintentar
              </Button>
            </div>
          </div>
        )}

        {cargando ? (
          <div style={{ padding: 20 }}><Skeleton lines={4} height={20} /></div>
        ) : videos.length === 0 ? (
          <EmptyState icon={Film} title="Sin cápsulas encontradas" description="Ajusta los filtros o crea tu primera cápsula." />
        ) : (
          <div className="table-wrap">
            <table>
              <caption className="sr-only">Catálogo de cápsulas de video</caption>
              <thead>
                <tr>
                  <th>Título</th>
                  <th>Autor</th>
                  <th>Formato</th>
                  <th>Respaldo</th>
                  <th>Estado</th>
                  <th>Fecha</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {videos.map((v) => (
                  <tr key={v.id}>
                    <td className="cell-truncate" title={v.titulo}><strong>{v.titulo}</strong></td>
                    <td>{v.creador_nombre}</td>
                    <td>{v.orientacion}</td>
                    <td>
                      <Badge tone={v.guion_origen === 'rag' ? 'success' : v.guion_origen === 'rag_editado' ? 'warning' : 'neutral'}>
                        {v.guion_origen === 'rag' ? 'Manual oficial' : v.guion_origen === 'rag_editado' ? 'Editado' : 'Propio'}
                      </Badge>
                    </td>
                    <td><Badge tone={tonoEstado(v.estado)}>{v.estado}</Badge></td>
                    <td title={formatearFechaBogota(v.creado_en)}>{formatearTiempoRelativo(v.creado_en)}</td>
                    <td>
                      <Button variant="ghost" size="sm" icon={Eye} onClick={() => abrirDetalle(v.id)}>
                        Ver
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPaginas > 1 && (
          <div className="pagination">
            <Button variant="secondary" size="sm" disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)}>Anterior</Button>
            <span className="ui-field__hint">Página {pagina} de {totalPaginas}</span>
            <Button variant="secondary" size="sm" disabled={pagina >= totalPaginas} onClick={() => setPagina((p) => p + 1)}>Siguiente</Button>
          </div>
        )}
      </Card>

      <Card title="Actividad reciente del equipo" bodyClassName="ui-card__body--flush">
        <div className="table-wrap">
          <table>
            <caption className="sr-only">Actividad reciente</caption>
            <thead>
              <tr>
                <th>Cuándo</th>
                <th>Integrante</th>
                <th>Movimiento</th>
              </tr>
            </thead>
            <tbody>
              {auditoria.map((a) => (
                <tr key={a.id}>
                  <td title={formatearFechaBogota(a.creado_en)}>{formatearTiempoRelativo(a.creado_en)}</td>
                  <td><strong>{a.usuario_nombre || 'Academia Unidrogas'}</strong></td>
                  <td>{ETIQUETAS_ACCION[a.accion] || a.accion}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Drawer
        open={Boolean(videoDetalle)}
        onClose={() => setVideoDetalle(null)}
        title={videoDetalle?.titulo || 'Detalle de cápsula'}
        subtitle={videoDetalle ? `Autor: ${videoDetalle.creador_nombre} · ${formatearFechaBogota(videoDetalle.creado_en)}` : ''}
      >
        {videoDetalle && (
          <>
            <div style={{ marginBottom: 14 }}>
              <Badge tone={tonoEstado(videoDetalle.estado)}>{videoDetalle.estado}</Badge>
            </div>
            <p className="review-card__script">{videoDetalle.guion}</p>
            {videoDetalle.fuentes?.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <strong style={{ fontSize: 13 }}>Fuentes oficiales vinculadas:</strong>
                <div className="source-chips">
                  {videoDetalle.fuentes.map((f) => (
                    <span key={f.fragmento_id} className="source-chip">
                      {f.documento_titulo} v{f.documento_version}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {videoDetalle.archivo_audio && (
              <audio
                controls
                src={`/api/produccion/videos/${videoDetalle.id}/archivo?tipo=audio`}
                style={{ width: '100%', marginBottom: 14 }}
              />
            )}
            {videoDetalle.renders?.some((r) => r.archivo_final) && (
              <div style={{ marginBottom: 14 }}>
                <video
                  controls
                  preload="metadata"
                  src={`/api/produccion/videos/${videoDetalle.id}/archivo?tipo=video`}
                  style={{ width: '100%', borderRadius: 10, background: '#0f172a', marginBottom: 10 }}
                />
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {videoDetalle.renders
                    .filter((r) => r.archivo_final)
                    .map((r) => (
                      <a
                        key={r.id}
                        className="ui-btn ui-btn--secondary ui-btn--sm"
                        href={`/api/produccion/videos/${videoDetalle.id}/archivo?tipo=video&orientacion=${r.orientacion}`}
                        download
                      >
                        <Download size={14} strokeWidth={1.75} />
                        <span>Descargar {r.orientacion}</span>
                      </a>
                    ))}
                </div>
              </div>
            )}
          </>
        )}
      </Drawer>
    </>
  );
}
