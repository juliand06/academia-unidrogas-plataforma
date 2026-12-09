import React, { useState, useEffect, useRef } from 'react';
import {
  BookOpen,
  Play,
  Download,
  RefreshCw,
  CheckCircle2,
  Clock,
  AlertCircle,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { api } from '../services/api';
import { Button, Card, Badge, Field, Stepper, Skeleton } from './ui';

const ESTADOS_ACTIVOS = new Set(['en_cola', 'generando_audio', 'generando_avatar', 'renderizando']);

const PASOS = [
  { title: 'Contenido', desc: 'Título y guion respaldado' },
  { title: 'Voz y presentador', desc: 'Tono, ritmo y figura' },
  { title: 'Formato y generación', desc: 'Encuadre 16:9 / 9:16' },
];

function estadoDeEtapa(video, etapa) {
  if (!video) return 'pendiente';
  const orden = ['en_cola', 'generando_audio', 'generando_avatar', 'renderizando', 'en_revision', 'aprobado'];
  const idxActual = orden.indexOf(video.estado);
  if (video.estado === 'error') {
    if (etapa === 'audio') return video.archivo_audio ? 'listo' : 'error';
    if (etapa === 'avatar') return video.archivo_video_heygen ? 'listo' : 'error';
    return 'error';
  }
  if (etapa === 'audio') return idxActual > 1 ? 'listo' : idxActual === 1 ? 'curso' : 'pendiente';
  if (etapa === 'avatar') return idxActual > 2 ? 'listo' : idxActual === 2 ? 'curso' : 'pendiente';
  return idxActual > 3 ? 'listo' : idxActual === 3 ? 'curso' : 'pendiente';
}

function porcentajeProgreso(video) {
  if (!video) return 0;
  const mapa = {
    en_cola: 12,
    generando_audio: 35,
    generando_avatar: 65,
    renderizando: 88,
    en_revision: 100,
    aprobado: 100,
    rechazado: 100,
    error: 50,
  };
  return mapa[video.estado] ?? 0;
}

export default function CrearVideoView({ usuario, voces, avatares, onActualizado, onNotificar }) {
  const [tema, setTema] = useState('');
  const [buscandoManual, setBuscandoManual] = useState(false);
  const [errorManual, setErrorManual] = useState('');
  const [advertenciaRag, setAdvertenciaRag] = useState('');
  const [fuentes, setFuentes] = useState([]);

  const [titulo, setTitulo] = useState('');
  const [guion, setGuion] = useState('');
  const [guionSugeridoOriginal, setGuionSugeridoOriginal] = useState('');
  const [guionOrigen, setGuionOrigen] = useState('manual');

  const [voiceId, setVoiceId] = useState('');
  const [avatarId, setAvatarId] = useState('');
  const [orientacion, setOrientacion] = useState('horizontal');
  const [estabilidad, setEstabilidad] = useState(0.6);
  const [velocidad, setVelocidad] = useState(1.0);

  const [enviando, setEnviando] = useState(false);
  const [errorForm, setErrorForm] = useState('');
  const [videoActual, setVideoActual] = useState(null);
  const pollRef = useRef(null);

  const vozSeleccionada = voiceId || voces[0]?.voice_id || '';
  const avatarSeleccionado = avatarId || avatares[0]?.avatar_id || '';

  const caracteres = guion.trim().length;
  const duracionEst = caracteres > 0 ? Number(((caracteres / 15) / (Number(velocidad) || 1)).toFixed(1)) : 0;
  const enRango = duracionEst >= 45 && duracionEst <= 90;
  const barraPct = Math.min(100, Math.round((duracionEst / 120) * 100));

  const pasoActual = titulo.trim().length >= 3 && caracteres >= 20 ? (vozSeleccionada && avatarSeleccionado ? 3 : 2) : 1;

  useEffect(() => {
    if (!videoActual || !ESTADOS_ACTIVOS.has(videoActual.estado)) return undefined;
    pollRef.current = setInterval(async () => {
      try {
        const res = await api.obtenerVideo(videoActual.id);
        if (res.ok && res.video) {
          setVideoActual(res.video);
          if (!ESTADOS_ACTIVOS.has(res.video.estado)) {
            clearInterval(pollRef.current);
            await onActualizado();
          }
        }
      } catch {
        // siguiente ciclo
      }
    }, 2500);
    return () => clearInterval(pollRef.current);
  }, [videoActual?.id, videoActual?.estado, onActualizado]);

  function handleCambiarGuion(nuevoTexto) {
    setGuion(nuevoTexto);
    if (guionOrigen === 'rag' && nuevoTexto.trim() !== guionSugeridoOriginal.trim()) {
      setGuionOrigen('rag_editado');
    }
  }

  async function handleSugerirGuion() {
    setErrorManual('');
    setAdvertenciaRag('');
    if (tema.trim().length < 3) {
      setErrorManual('Escribe al menos 3 caracteres para buscar en los manuales.');
      return;
    }
    setBuscandoManual(true);
    try {
      const res = await api.sugerirGuion({ tema: tema.trim() });
      if (res.advertencia) setAdvertenciaRag(res.advertencia);
      if (res.encontroContexto && res.guion) {
        setGuion(res.guion);
        setGuionSugeridoOriginal(res.guion);
        setGuionOrigen('rag');
        setFuentes(res.fuentes || []);
        if (!titulo.trim()) setTitulo(`Capacitación: ${tema.trim()}`);
        onNotificar('Guion sugerido a partir de los manuales oficiales.');
        await onActualizado();
      } else {
        setFuentes([]);
        setErrorManual('No se encontró respaldo documental para ese tema.');
      }
    } catch (err) {
      setErrorManual(err.message);
    } finally {
      setBuscandoManual(false);
    }
  }

  async function handleGenerarVideo(e) {
    e.preventDefault();
    if (enviando) return;
    setErrorForm('');
    setEnviando(true);
    try {
      const res = await api.crearVideo({
        titulo: titulo.trim(),
        guion: guion.trim(),
        guionOrigen,
        fuentes: fuentes.map((f) => ({
          documentoId: f.documentoId,
          fragmentoId: f.fragmentoId,
          relevancia: f.relevancia,
        })),
        orientacion,
        voiceId: vozSeleccionada,
        avatarId: avatarSeleccionado,
        estabilidad: Number(estabilidad),
        velocidad: Number(velocidad),
      });
      if (res.ok && res.video) {
        setVideoActual(res.video);
        onNotificar('Cápsula encolada. Sigue el avance en el panel derecho.');
        await onActualizado();
      }
    } catch (err) {
      const detalle = err.detalles?.map((d) => `${d.campo}: ${d.mensaje}`).join(' · ');
      setErrorForm(detalle ? `${err.message} (${detalle})` : err.message);
    } finally {
      setEnviando(false);
    }
  }

  async function handleReintentar() {
    if (!videoActual) return;
    try {
      const res = await api.reintentarVideo(videoActual.id);
      if (res.ok && res.video) {
        setVideoActual(res.video);
        onNotificar('Reintento iniciado reutilizando los artefactos ya listos.');
      }
    } catch (err) {
      setErrorForm(err.message);
    }
  }

  const renderBadgeEtapa = (est) => {
    if (est === 'listo') return <Badge tone="success" icon={CheckCircle2}>Listo</Badge>;
    if (est === 'curso') return <Badge tone="info" icon={Loader2}>En curso</Badge>;
    if (est === 'error') return <Badge tone="danger" icon={AlertCircle}>Error</Badge>;
    return <Badge tone="neutral" icon={Clock}>Pendiente</Badge>;
  };

  return (
    <>
      <Stepper steps={PASOS} currentStep={pasoActual} />

      <div className="create-grid">
        <form onSubmit={handleGenerarVideo}>
          {errorForm && (
            <div className="alert alert--error" role="alert">
              <span>{errorForm}</span>
            </div>
          )}

          {/* PASO 1: CONTENIDO */}
          <section className="step-section">
            <div className="step-section__head">
              <span className="step-section__badge">1</span>
              <div>
                <h2 className="step-section__title">Contenido y respaldo oficial</h2>
                <p className="step-section__help">Consulta los manuales de Unidrogas o redacta directamente el guion.</p>
              </div>
            </div>

            <div className="manual-assistant">
              <div className="manual-assistant__head">
                <BookOpen size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>Asistente de manuales oficiales</span>
              </div>
              <div className="manual-assistant__row">
                <input
                  id="temaManual"
                  type="text"
                  aria-label="Tema a consultar en manuales oficiales"
                  placeholder="Ej. cadena de frío, cinco correctos, protocolo de atención..."
                  value={tema}
                  onChange={(e) => setTema(e.target.value)}
                />
                <Button variant="secondary" icon={Sparkles} loading={buscandoManual} onClick={handleSugerirGuion}>
                  Sugerir guion
                </Button>
              </div>
              {buscandoManual && (
                <div style={{ marginTop: 12 }}>
                  <Skeleton lines={2} height={14} />
                </div>
              )}
              {errorManual && (
                <div className="alert alert--error" role="alert" style={{ marginTop: 10, marginBottom: 0 }}>
                  <span>{errorManual}</span>
                </div>
              )}
              {advertenciaRag && (
                <div className="alert alert--warn" style={{ marginTop: 10, marginBottom: 0 }}>
                  <span>{advertenciaRag}</span>
                </div>
              )}
              {fuentes.length > 0 && (
                <div className="source-chips">
                  {fuentes.map((f) => (
                    <span key={`${f.documentoId}-${f.fragmentoId}`} className="source-chip">
                      <strong>{f.titulo}</strong> v{f.documentoVersion || 1} · {Math.round((f.relevancia || 0) * 100)}%
                    </span>
                  ))}
                </div>
              )}
            </div>

            <Field label="Título de la capacitación" htmlFor="titulo" hint="Máximo 150 caracteres">
              <input
                id="titulo"
                type="text"
                placeholder="Ej. Protocolo de dispensación segura y cadena de frío"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                required
                minLength={3}
                maxLength={150}
              />
            </Field>

            <Field
              label="Guion de locución"
              htmlFor="guion"
              hint={`${caracteres} caracteres · ~${duracionEst} s`}
            >
              <textarea
                id="guion"
                placeholder="Redacta aquí el guion para la locución o utiliza el asistente superior para generarlo con base en los manuales..."
                value={guion}
                onChange={(e) => handleCambiarGuion(e.target.value)}
                required
                minLength={20}
                maxLength={5000}
              />
              <div className="duration-meter">
                <div className="duration-meter__bar" aria-label={`Duración estimada ${duracionEst} segundos`}>
                  <div className="duration-meter__zone" title="Zona objetivo: 45–90 segundos" />
                  <div
                    className={`duration-meter__fill ${enRango ? 'is-ok' : 'is-warn'}`}
                    style={{ width: `${barraPct}%` }}
                  />
                </div>
                <div className="duration-meter__meta">
                  <span>Objetivo de marca: 45–90 s</span>
                  <span>
                    {caracteres === 0
                      ? 'Sin texto aún'
                      : enRango
                        ? 'Duración óptima'
                        : duracionEst < 45
                          ? 'Guion corto (<45 s)'
                          : 'Guion extenso (>90 s)'}
                  </span>
                </div>
              </div>
            </Field>
          </section>

          {/* PASO 2: VOZ Y PRESENTADOR */}
          <section className="step-section">
            <div className="step-section__head">
              <span className="step-section__badge">2</span>
              <div>
                <h2 className="step-section__title">Voz institucional y presentador</h2>
                <p className="step-section__help">Ajusta el tono de locución y el avatar que acompañará la cápsula.</p>
              </div>
            </div>

            <div className="field-row">
              <Field label="Voz institucional" htmlFor="voiceId">
                <select id="voiceId" value={vozSeleccionada} onChange={(e) => setVoiceId(e.target.value)}>
                  {voces.map((v) => (
                    <option key={v.voice_id} value={v.voice_id}>{v.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Presentador" htmlFor="avatarId">
                <select id="avatarId" value={avatarSeleccionado} onChange={(e) => setAvatarId(e.target.value)}>
                  {avatares.map((a) => (
                    <option key={a.avatar_id} value={a.avatar_id}>{a.avatar_name}</option>
                  ))}
                </select>
              </Field>
            </div>

            <div className="field-row">
              <Field label="Estabilidad de voz" htmlFor="estabilidad" hint={Number(estabilidad).toFixed(2)}>
                <input
                  id="estabilidad"
                  type="range"
                  step="0.05"
                  min="0"
                  max="1"
                  value={estabilidad}
                  onChange={(e) => setEstabilidad(e.target.value)}
                />
              </Field>
              <Field label="Ritmo de narración" htmlFor="velocidad" hint={`${Number(velocidad).toFixed(2)}x`}>
                <input
                  id="velocidad"
                  type="range"
                  step="0.05"
                  min="0.7"
                  max="1.2"
                  value={velocidad}
                  onChange={(e) => setVelocidad(e.target.value)}
                />
              </Field>
            </div>
          </section>

          {/* PASO 3: FORMATO Y GENERACIÓN */}
          <section className="step-section">
            <div className="step-section__head">
              <span className="step-section__badge">3</span>
              <div>
                <h2 className="step-section__title">Formato y generación</h2>
                <p className="step-section__help">Elige el encuadre de publicación. Toda cápsula pasa por revisión clínica.</p>
              </div>
            </div>

            <div className="format-cards" role="radiogroup" aria-label="Formato de publicación">
              {[
                { id: 'horizontal', title: 'Horizontal 16:9', sub: 'LMS y pantallas' },
                { id: 'vertical', title: 'Vertical 9:16', sub: 'Móvil y grupos' },
                { id: 'ambas', title: 'Ambos (H + V)', sub: 'Doble salida' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={orientacion === opt.id}
                  className={`format-card ${orientacion === opt.id ? 'is-selected' : ''}`}
                  onClick={() => setOrientacion(opt.id)}
                >
                  <div className="format-thumb" aria-hidden="true">
                    {(opt.id === 'horizontal' || opt.id === 'ambas') && <div className="format-box format-box--h" />}
                    {(opt.id === 'vertical' || opt.id === 'ambas') && <div className="format-box format-box--v" />}
                  </div>
                  <div className="format-card__title">{opt.title}</div>
                  <div className="format-card__sub">{opt.sub}</div>
                </button>
              ))}
            </div>

            <div style={{ marginTop: 18 }}>
              <Button type="submit" variant="primary" size="lg" icon={Play} loading={enviando}>
                {enviando ? 'Enviando a cola de producción...' : 'Generar video'}
              </Button>
            </div>
          </section>
        </form>

        {/* COLUMNA DERECHA STICKY: VISTA PREVIA Y RESUMEN */}
        <div className="sticky-col">
          <Card
            title="Vista previa y resumen"
            subtitle={videoActual ? `Trabajo ${videoActual.job_id.slice(0, 12)}` : 'Simulación del encuadre final'}
            actions={
              <Badge tone={guionOrigen === 'rag' ? 'success' : guionOrigen === 'rag_editado' ? 'warning' : 'neutral'}>
                {guionOrigen === 'rag' ? 'Respaldo oficial' : guionOrigen === 'rag_editado' ? 'Manual editado' : 'Guion propio'}
              </Badge>
            }
          >
            <div className="preview-stage">
              <div className={`preview-frame ${orientacion === 'vertical' ? 'preview-frame--v' : ''}`}>
                <div className="preview-frame__top">
                  <span>{orientacion === 'vertical' ? '9:16' : '16:9'}</span>
                  <span className="preview-frame__logo">AU</span>
                </div>
                <div className="preview-frame__banner">
                  {titulo.trim() || 'Título de la cápsula formativa'}
                </div>
              </div>
            </div>

            <div className="summary-kv">
              <span>Responsable</span>
              <strong>{usuario?.nombre}</strong>
            </div>
            <div className="summary-kv">
              <span>Duración estimada</span>
              <strong>{duracionEst > 0 ? `${duracionEst} s` : '—'}</strong>
            </div>
            <div className="summary-kv">
              <span>Fuentes vinculadas</span>
              <strong>{fuentes.length} manual(es)</strong>
            </div>

            <div className="progress-track" aria-label="Progreso del pipeline">
              <div className="progress-fill" style={{ width: `${porcentajeProgreso(videoActual)}%` }} />
            </div>

            <div className="stage-list">
              <div className="stage-row">
                <span>1. Audio de locución</span>
                {renderBadgeEtapa(estadoDeEtapa(videoActual, 'audio'))}
              </div>
              <div className="stage-row">
                <span>2. Video de presentador</span>
                {renderBadgeEtapa(estadoDeEtapa(videoActual, 'avatar'))}
              </div>
              <div className="stage-row">
                <span>3. Marca institucional</span>
                {renderBadgeEtapa(estadoDeEtapa(videoActual, 'marca'))}
              </div>
            </div>

            {videoActual?.error_mensaje && (
              <div className="alert alert--error" role="alert">
                <div>
                  <div>{videoActual.error_mensaje}</div>
                  <div style={{ marginTop: 8 }}>
                    <Button variant="secondary" size="sm" icon={RefreshCw} onClick={handleReintentar}>
                      Reintentar
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {videoActual?.archivo_audio && (
              <div style={{ marginTop: 12 }}>
                <audio
                  controls
                  src={`/api/produccion/videos/${videoActual.id}/archivo?tipo=audio`}
                  style={{ width: '100%' }}
                />
              </div>
            )}

            {videoActual?.renders?.some((r) => r.archivo_final) && (
              <div style={{ marginTop: 14 }}>
                <video
                  controls
                  preload="metadata"
                  src={`/api/produccion/videos/${videoActual.id}/archivo?tipo=video`}
                  style={{ width: '100%', borderRadius: 10, background: '#0f172a', marginBottom: 10 }}
                />
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {videoActual.renders
                    .filter((r) => r.archivo_final)
                    .map((r) => (
                      <a
                        key={r.id}
                        className="ui-btn ui-btn--secondary ui-btn--sm"
                        href={`/api/produccion/videos/${videoActual.id}/archivo?tipo=video&orientacion=${r.orientacion}`}
                        download
                      >
                        <Download size={14} strokeWidth={1.75} />
                        <span>Descargar {r.orientacion}</span>
                      </a>
                    ))}
                </div>
              </div>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
