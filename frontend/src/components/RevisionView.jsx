import React, { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle2,
  XCircle,
  Download,
  RefreshCw,
  ClipboardCheck,
  Clock,
  BookOpen,
} from 'lucide-react';
import { api } from '../services/api';
import { formatearTiempoRelativo, formatearFechaBogota } from '../utils/format';
import { Button, Card, Badge, Field, EmptyState, Skeleton } from './ui';

export default function RevisionView({ onActualizado, onNotificar }) {
  const [pendientes, setPendientes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [comentarios, setComentarios] = useState({});
  const [procesandoId, setProcesandoId] = useState(null);

  const cargarPendientes = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const res = await api.listarVideos({ estado: 'en_revision', limite: 50 });
      setPendientes(res.videos || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarPendientes();
  }, [cargarPendientes]);

  async function decidir(videoId, decision) {
    setProcesandoId(videoId);
    setError('');
    try {
      await api.revisarVideo(videoId, {
        decision,
        comentario: comentarios[videoId] || '',
      });
      onNotificar(decision === 'aprobado' ? 'Cápsula aprobada para publicación.' : 'Cápsula rechazada con observaciones.');
      await cargarPendientes();
      await onActualizado();
    } catch (err) {
      setError(err.message);
    } finally {
      setProcesandoId(null);
    }
  }

  return (
    <Card
      title={`Cola de revisión clínica (${pendientes.length})`}
      subtitle="Ninguna cápsula de salud se publica sin validación humana explícita."
      actions={
        <Button variant="secondary" size="sm" icon={RefreshCw} onClick={cargarPendientes}>
          Actualizar
        </Button>
      }
    >
      {error && (
        <div className="alert alert--error" role="alert">
          <span>{error}</span>
          <Button variant="ghost" size="sm" onClick={cargarPendientes}>Reintentar</Button>
        </div>
      )}

      {cargando ? (
        <Skeleton lines={4} height={22} />
      ) : pendientes.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="Todo al día"
          description="No hay cápsulas pendientes de revisión clínica en este momento."
        />
      ) : (
        <div className="review-grid">
          {pendientes.map((v) => (
            <article key={v.id} className="review-card">
              <div className="review-card__head">
                <div>
                  <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>{v.titulo}</h3>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                    <Badge tone="neutral">{v.creador_nombre}</Badge>
                    <Badge tone="info" icon={Clock} title={formatearFechaBogota(v.creado_en)}>
                      {formatearTiempoRelativo(v.creado_en)}
                    </Badge>
                    <Badge
                      tone={v.guion_origen === 'rag' ? 'success' : v.guion_origen === 'rag_editado' ? 'warning' : 'neutral'}
                      icon={BookOpen}
                    >
                      {v.guion_origen === 'rag'
                        ? `Manual oficial (${v.total_fuentes || 0})`
                        : v.guion_origen === 'rag_editado'
                          ? `Manual editado (${v.total_fuentes || 0})`
                          : 'Guion propio'}
                    </Badge>
                  </div>
                </div>

                <a
                  className="ui-btn ui-btn--secondary ui-btn--sm"
                  href={`/api/produccion/videos/${v.id}/archivo?tipo=video`}
                  download
                >
                  <Download size={14} strokeWidth={1.75} />
                  <span>Descargar borrador</span>
                </a>
              </div>

              <video
                controls
                preload="metadata"
                src={`/api/produccion/videos/${v.id}/archivo?tipo=video`}
                style={{ width: '100%', maxHeight: 320, borderRadius: 10, background: '#0f172a', marginBottom: 14 }}
              />

              <p className="review-card__script">{v.guion}</p>

              <Field label="Observaciones de revisión" htmlFor={`com-${v.id}`}>
                <input
                  id={`com-${v.id}`}
                  type="text"
                  placeholder="Anota observaciones clínicas o editoriales (recomendado al rechazar)..."
                  value={comentarios[v.id] || ''}
                  onChange={(e) => setComentarios((prev) => ({ ...prev, [v.id]: e.target.value }))}
                />
              </Field>

              <div className="review-card__actions">
                <Button
                  variant="success"
                  icon={CheckCircle2}
                  loading={procesandoId === v.id}
                  onClick={() => decidir(v.id, 'aprobado')}
                >
                  Aprobar publicación
                </Button>
                <Button
                  variant="danger"
                  icon={XCircle}
                  loading={procesandoId === v.id}
                  onClick={() => decidir(v.id, 'rechazado')}
                >
                  Rechazar
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </Card>
  );
}
