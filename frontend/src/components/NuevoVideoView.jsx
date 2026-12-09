import React, { useEffect, useState } from 'react';
import { Check, Loader2, Sparkles, Download, RefreshCw, PlayCircle, Wand2 } from 'lucide-react';
import { api } from '../services/api';

const GUION_EJEMPLO = `[CORTINILLA_ENTRADA]
[AVATAR] Hola, bienvenidos al módulo 3 del curso de Atención al cliente.
[BANNER: "Módulo 3 · Atención al cliente"]
[AVATAR] Hoy veremos cómo atender una consulta en el mostrador, paso a paso.
[APOYO: mostrador_01.mp4] Primero, saluda y escucha con atención lo que necesita el cliente.
[TEXTO: "1. Saludar y escuchar"]
[APOYO: mostrador_02.mp4] Después, haz preguntas para identificar su necesidad.
[TEXTO: "2. Identificar la necesidad"]
[AVATAR] Recuerda: una buena atención empieza por escuchar. Nos vemos en el siguiente módulo.
[CORTINILLA_SALIDA]`;

const ETIQUETAS_GUIA = [
  { tag: '[CORTINILLA_ENTRADA]', desc: 'Cortinilla prediseñada de inicio, tal cual el manual.' },
  { tag: '[AVATAR] ', desc: 'Escena del avatar de HeyGen diciendo el texto con la voz de ElevenLabs.' },
  { tag: '[APOYO: mostrador_01.mp4] ', desc: 'Toma de apoyo de la biblioteca con la voz en off.' },
  { tag: '[BANNER: "Texto del módulo"]', desc: 'Banner de marca (V1 lateral o V2 inferior).' },
  { tag: '[CREDITO: "Nombre | Cargo"]', desc: 'Crédito del presentador en su primera intervención.' },
  { tag: '[TEXTO: "1. Paso clave"]', desc: 'Texto en pantalla con Poppins oficial.' },
  { tag: '[CORTINILLA_SALIDA]', desc: 'Cortinilla y outro con transición vertical.' },
];

export default function NuevoVideoView({
  usuario,
  catalogos,
  videoInicial = null,
  vozPreseleccionada = '',
  avatarPreseleccionado = '',
  onVideoActualizado,
  onRefrescarCreditos,
}) {
  const [paso, setPaso] = useState(videoInicial ? 3 : 1);
  const [titulo, setTitulo] = useState('Atención al cliente – Módulo 3');
  const [curso, setCurso] = useState('Atención al cliente');
  const [plantillaMarca, setPlantillaMarca] = useState('Academia · Institucional');
  const [voiceId, setVoiceId] = useState(vozPreseleccionada || catalogos.voces?.[0]?.voice_id || '');
  const [avatarId, setAvatarId] = useState(avatarPreseleccionado || catalogos.avatares?.[0]?.avatar_id || '');
  const [guion, setGuion] = useState(GUION_EJEMPLO);
  const [indicaciones, setIndicaciones] = useState('Deja el banner del módulo al inicio y usa disoluciones suaves entre escenas.');

  // Acabado del video y lineamientos del Manual / Catálogo
  const [formatoEntrega, setFormatoEntrega] = useState('capsula');
  const [estiloNarrativo, setEstiloNarrativo] = useState('presentador_caso');
  const [posicionLeccion, setPosicionLeccion] = useState('primera');
  const [tipoBanner, setTipoBanner] = useState('v1');
  const [cortinilla, setCortinilla] = useState('1');
  const [fmt169, setFmt169] = useState(true);
  const [fmt916, setFmt916] = useState(false);
  const [filtroColor, setFiltroColor] = useState('calido');
  const [posicionBanner, setPosicionBanner] = useState('abajo');
  const [subtitulos, setSubtitulos] = useState(true);
  const [analisisGuion, setAnalisisGuion] = useState(null);

  // Estado de ejecución / revisión
  const [videoActual, setVideoActual] = useState(videoInicial);
  const [cargando, setCargando] = useState(false);
  const [cargandoRag, setCargandoRag] = useState(false);
  const [error, setError] = useState('');
  const [mensajeOk, setMensajeOk] = useState('');

  // Paso 3: pedir ajuste
  const [ajusteTexto, setAjusteTexto] = useState('');
  const [nuevoBanner, setNuevoBanner] = useState('');
  const [enviandoAjuste, setEnviandoAjuste] = useState(false);
  const [aprobando, setAprobando] = useState(false);

  useEffect(() => {
    if (!voiceId && catalogos.voces?.length) setVoiceId(catalogos.voces[0].voice_id);
    if (!avatarId && catalogos.avatares?.length) setAvatarId(catalogos.avatares[0].avatar_id);
  }, [catalogos]);

  useEffect(() => {
    if (vozPreseleccionada) {
      setVoiceId(vozPreseleccionada);
      setPaso(1);
      const vozObj = (catalogos.voces || []).find((v) => v.voice_id === vozPreseleccionada);
      setMensajeOk(`Voz preseleccionada desde Biblioteca de marca: ${vozObj?.name || vozPreseleccionada}.`);
    }
  }, [vozPreseleccionada]);

  useEffect(() => {
    if (avatarPreseleccionado) {
      setAvatarId(avatarPreseleccionado);
      setPaso(1);
      const avObj = (catalogos.avatares || []).find((a) => a.avatar_id === avatarPreseleccionado);
      setMensajeOk(`Avatar preseleccionado desde Biblioteca de marca: ${avObj?.avatar_name || avatarPreseleccionado}.`);
    }
  }, [avatarPreseleccionado]);

  useEffect(() => {
    if (videoInicial) {
      setVideoActual(videoInicial);
      if (['en_cola', 'generando_audio', 'generando_avatar', 'renderizando'].includes(videoInicial.estado)) {
        setPaso(2);
      } else if (videoInicial.estado === 'borrador') {
        setTitulo(videoInicial.titulo || '');
        setCurso(videoInicial.curso || 'General');
        setGuion(videoInicial.guion || '');
        setIndicaciones(videoInicial.indicaciones || '');
        setPaso(1);
      } else {
        setPaso(3);
      }
    }
  }, [videoInicial]);

  // Polling automático mientras está generando en Paso 2
  useEffect(() => {
    if (!videoActual?.id) return undefined;
    const enProceso = ['en_cola', 'generando_audio', 'generando_avatar', 'renderizando'].includes(videoActual.estado);
    if (!enProceso) return undefined;

    const timer = setInterval(async () => {
      try {
        const res = await api.obtenerVideo(videoActual.id);
        setVideoActual(res.video);
        if (!['en_cola', 'generando_audio', 'generando_avatar', 'renderizando'].includes(res.video.estado)) {
          clearInterval(timer);
          if (res.video.estado === 'en_revision' || res.video.estado === 'aprobado') {
            setPaso(3);
          }
          if (onVideoActualizado) onVideoActualizado();
          if (onRefrescarCreditos) onRefrescarCreditos();
        }
      } catch {
        // reintentar en el próximo ciclo
      }
    }, 2500);
    return () => clearInterval(timer);
  }, [videoActual?.id, videoActual?.estado]);

  function resolverOrientacion() {
    if (fmt169 && fmt916) return 'ambas';
    if (fmt916) return 'vertical';
    return 'horizontal';
  }

  function insertarEtiqueta(tag) {
    setGuion((prev) => `${prev.trimEnd()}\n${tag}`);
  }

  async function sugerirDesdeManuales() {
    setError('');
    setCargandoRag(true);
    try {
      const res = await api.sugerirGuion({ tema: titulo || curso, topK: 3 });
      const textoBase = res.guionSugerido || '';
      const etiquetado = `[CORTINILLA_ENTRADA]\n[BANNER: "${titulo}"]\n[AVATAR] ${textoBase}\n[CORTINILLA_SALIDA]`;
      setGuion(etiquetado);
      setMensajeOk('Guion sugerido a partir de los manuales cargados.');
    } catch (err) {
      setError(err.message);
    } finally {
      setCargandoRag(false);
    }
  }

  async function revisarLecturaGuion() {
    setError('');
    try {
      const res = await api.validarGuion(guion);
      setAnalisisGuion(res.analisis);
    } catch (err) {
      setError(err.message);
    }
  }

  async function enviarProduccion(guardarBorrador = false) {
    setError('');
    setMensajeOk('');
    if (!fmt169 && !fmt916) {
      setError('Selecciona al menos un formato de salida (16:9 o 9:16).');
      return;
    }
    setCargando(true);
    try {
      const res = await api.crearVideo({
        titulo,
        curso,
        plantillaMarca,
        indicaciones,
        guardarBorrador,
        acabado: {
          filtroColor,
          posicionBanner,
          subtitulos,
          formatoEntrega,
          estiloNarrativo,
          posicionLeccion,
          tipoBanner,
          cortinilla,
        },
        guion,
        orientacion: resolverOrientacion(),
        voiceId: voiceId || undefined,
        avatarId: avatarId || undefined,
      });
      setVideoActual(res.video);
      if (onVideoActualizado) onVideoActualizado();
      if (guardarBorrador) {
        setMensajeOk('Borrador guardado en "Mis videos".');
      } else {
        setPaso(2);
      }
    } catch (err) {
      const det = err.detalles?.map((d) => d.mensaje).join(' · ');
      setError(det ? `${err.message} (${det})` : err.message);
    } finally {
      setCargando(false);
    }
  }

  async function solicitarAjuste(acabadoParcial = {}, textoPersonalizado = null) {
    if (!videoActual?.id) return;
    setError('');
    setMensajeOk('');
    setEnviandoAjuste(true);
    try {
      const texto = textoPersonalizado ?? ajusteTexto;
      const res = await api.reRenderVideo(videoActual.id, {
        ajusteTexto: texto,
        acabado: {
          ...acabadoParcial,
          ...(nuevoBanner.trim() ? { textoBanner: nuevoBanner.trim() } : {}),
        },
      });
      setVideoActual(res.video);
      setAjusteTexto('');
      setPaso(2);
      setMensajeOk('Re-renderizado encolado sin volver a consumir ElevenLabs ni HeyGen.');
      if (onVideoActualizado) onVideoActualizado();
    } catch (err) {
      setError(err.message);
    } finally {
      setEnviandoAjuste(false);
    }
  }

  async function aprobarVideo() {
    if (!videoActual?.id) return;
    setAprobando(true);
    setError('');
    try {
      const res = await api.revisarVideo(videoActual.id, {
        decision: 'aprobado',
        comentario: 'Aprobado desde Revisión y entrega.',
      });
      setVideoActual(res.video);
      setMensajeOk('Video aprobado y listo para entrega.');
      if (onVideoActualizado) onVideoActualizado();
    } catch (err) {
      setError(err.message);
    } finally {
      setAprobando(false);
    }
  }

  const renderH = videoActual?.renders?.find((r) => r.orientacion === 'horizontal');
  const renderV = videoActual?.renders?.find((r) => r.orientacion === 'vertical');
  const puedeAprobar = usuario?.rol_sistema === 'admin' || usuario?.rol_sistema === 'revisor';

  return (
    <div>
      {/* Stepper superior 1-2-3 */}
      <div className="stepper">
        <div
          className={`step-pill ${paso === 1 ? 'active' : paso > 1 ? 'done' : ''}`}
          onClick={() => setPaso(1)}
        >
          <span className="step-num">{paso > 1 ? <Check size={13} /> : '1'}</span>
          <span>Guion y acabado</span>
        </div>
        <div
          className={`step-pill ${paso === 2 ? 'active' : paso > 2 ? 'done' : ''}`}
          onClick={() => videoActual && setPaso(2)}
        >
          <span className="step-num">{paso > 2 ? <Check size={13} /> : '2'}</span>
          <span>Generación</span>
        </div>
        <div
          className={`step-pill ${paso === 3 ? 'active' : ''}`}
          onClick={() => videoActual && setPaso(3)}
        >
          <span className="step-num">3</span>
          <span>Revisión y entrega</span>
        </div>
      </div>

      {error && <div className="alert-err">{error}</div>}
      {mensajeOk && <div className="alert-ok">{mensajeOk}</div>}

      {/* ================================================================= */}
      {/* PASO 1: GUION Y ACABADO                                           */}
      {/* ================================================================= */}
      {paso === 1 && (
        <>
          <div className="page-head">
            <div>
              <h1>Nuevo video</h1>
              <p>Escribe el guion con etiquetas y define cómo debe quedar el video. El sistema lo arma y lo renderiza de una vez.</p>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={sugerirDesdeManuales}
              disabled={cargandoRag}
            >
              <Sparkles size={14} />
              {cargandoRag ? 'Consultando manuales...' : 'Sugerir desde manuales'}
            </button>
          </div>

          <div className="two-col">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="card">
                <div className="grid-2">
                  <div className="field">
                    <label>Título del video</label>
                    <input
                      className="input"
                      value={titulo}
                      onChange={(e) => setTitulo(e.target.value)}
                      placeholder="Ej: Atención al cliente – Módulo 3"
                    />
                  </div>
                  <div className="field">
                    <label>Curso / categoría</label>
                    <input
                      className="input"
                      value={curso}
                      onChange={(e) => setCurso(e.target.value)}
                      placeholder="Ej: Atención al cliente"
                    />
                  </div>
                </div>

                <div className="grid-3">
                  <div className="field">
                    <label>Plantilla de marca</label>
                    <select
                      className="select"
                      value={plantillaMarca}
                      onChange={(e) => setPlantillaMarca(e.target.value)}
                    >
                      <option value="Academia · Institucional">Academia · Institucional</option>
                      <option value="Academia · Protocolo Clínico">Academia · Protocolo Clínico</option>
                      <option value="Academia · Cápsula Rápida">Academia · Cápsula Rápida</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>Voz (ElevenLabs)</label>
                    <select className="select" value={voiceId} onChange={(e) => setVoiceId(e.target.value)}>
                      {(catalogos.voces || []).map((v) => (
                        <option key={v.voice_id} value={v.voice_id}>{v.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label>Avatar (HeyGen)</label>
                    <select className="select" value={avatarId} onChange={(e) => setAvatarId(e.target.value)}>
                      {(catalogos.avatares || []).map((a) => (
                        <option key={a.avatar_id} value={a.avatar_id}>{a.avatar_name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid-3">
                  <div className="field">
                    <label>Formato de entrega (Catálogo)</label>
                    <select className="select" value={formatoEntrega} onChange={(e) => setFormatoEntrega(e.target.value)}>
                      <option value="capsula">Cápsula de Aprendizaje (1–3 min)</option>
                      <option value="microcurso">Microcurso (2–5 min)</option>
                      <option value="curso">Curso estándar (3–5 min)</option>
                      <option value="sesion_vivo">Sesión en Vivo</option>
                      <option value="guia">Guía Descargable</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>Estilo narrativo</label>
                    <select className="select" value={estiloNarrativo} onChange={(e) => setEstiloNarrativo(e.target.value)}>
                      <option value="presentador_caso">Presentador + Caso de Ejemplo</option>
                      <option value="storytelling">Storytelling / Inspiracional (sin avatar)</option>
                      <option value="motion_graphics">Explicativo Motion Graphics</option>
                      <option value="dramatizacion">Dramatización</option>
                      <option value="documental">Documental / Testimonial</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>Posición de lección (Manual)</label>
                    <select className="select" value={posicionLeccion} onChange={(e) => setPosicionLeccion(e.target.value)}>
                      <option value="primera">Primera lección (incluye Aviso Legal)</option>
                      <option value="intermedia">Lección intermedia (sin Aviso)</option>
                      <option value="ultima">Última lección (incluye Aviso Legal)</option>
                    </select>
                  </div>
                </div>

                <div className="field">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                    <label style={{ margin: 0 }}>Guion con etiquetas</label>
                    <button type="button" className="btn btn-sm" onClick={revisarLecturaGuion}>
                      Revisar lectura y pronunciación (0 créd.)
                    </button>
                  </div>
                  <textarea
                    className="textarea mono"
                    value={guion}
                    onChange={(e) => setGuion(e.target.value)}
                  />
                  {analisisGuion && (
                    <div style={{ marginTop: 8, background: analisisGuion.aptoParaGenerar ? '#f0fdf4' : '#fffbeb', border: '1px solid #cbd5e1', borderRadius: 7, padding: '9px 12px', fontSize: 12 }}>
                      <strong>
                        Lectura estimada: {analisisGuion.caracteresHablados} caracteres (~{analisisGuion.duracionEstimadaSeg} s)
                      </strong>
                      {analisisGuion.aptoParaGenerar ? (
                        <div style={{ color: '#166534', marginTop: 3 }}>Sin siglas, porcentajes ni cifras ambiguas detectadas.</div>
                      ) : (
                        <ul style={{ margin: '6px 0 0', paddingLeft: 18, color: '#78350f' }}>
                          {analisisGuion.hallazgos.map((h) => (
                            <li key={h.tipo}>
                              <strong>{h.ejemplos.join(', ')}:</strong> {h.sugerencia}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>

                <div className="field" style={{ marginBottom: 0 }}>
                  <label>Indicaciones para el agente (opcional)</label>
                  <textarea
                    className="textarea"
                    rows={2}
                    value={indicaciones}
                    onChange={(e) => setIndicaciones(e.target.value)}
                    placeholder="Deja el banner del módulo al inicio y usa disoluciones suaves entre escenas."
                  />
                </div>
              </div>

              {/* Tarjeta Acabado del video */}
              <div className="card">
                <div className="card-title">Acabado del video</div>
                <p className="card-sub">Lo que hoy se hace a mano en Premiere. Queda en el plan y se aplica en el render.</p>

                <div className="grid-3">
                  <div className="field">
                    <label>Formatos de salida</label>
                    <div className="chip-group">
                      <button
                        type="button"
                        className={`chip-btn ${fmt169 ? 'active' : ''}`}
                        onClick={() => setFmt169(!fmt169)}
                      >
                        16:9
                      </button>
                      <button
                        type="button"
                        className={`chip-btn ${fmt916 ? 'active' : ''}`}
                        onClick={() => setFmt916(!fmt916)}
                      >
                        9:16
                      </button>
                    </div>
                  </div>

                  <div className="field">
                    <label>Filtro de color</label>
                    <div className="chip-group">
                      {[
                        ['calido', 'Academia cálido'],
                        ['neutro', 'Neutro'],
                        ['alto_contraste', 'Alto contraste'],
                        ['ninguno', 'Sin filtro'],
                      ].map(([val, lbl]) => (
                        <button
                          key={val}
                          type="button"
                          className={`chip-btn ${filtroColor === val ? 'active' : ''}`}
                          onClick={() => setFiltroColor(val)}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="field">
                    <label>Posición del banner</label>
                    <div className="chip-group">
                      {[
                        ['arriba', 'Arriba'],
                        ['centro', 'Centro'],
                        ['abajo', 'Abajo'],
                      ].map(([val, lbl]) => (
                        <button
                          key={val}
                          type="button"
                          className={`chip-btn ${posicionBanner === val ? 'active' : ''}`}
                          onClick={() => setPosicionBanner(val)}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid-3" style={{ marginBottom: 10 }}>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label>Subtítulos (Poppins · #001954 75%)</label>
                    <div className="chip-group">
                      <button
                        type="button"
                        className={`chip-btn ${subtitulos ? 'active' : ''}`}
                        onClick={() => setSubtitulos(true)}
                      >
                        Activados
                      </button>
                      <button
                        type="button"
                        className={`chip-btn ${!subtitulos ? 'active' : ''}`}
                        onClick={() => setSubtitulos(false)}
                      >
                        Desactivados
                      </button>
                    </div>
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label>Estilo de banner</label>
                    <div className="chip-group">
                      <button type="button" className={`chip-btn ${tipoBanner === 'v1' ? 'active' : ''}`} onClick={() => setTipoBanner('v1')}>
                        V1 · Izq. (con subt.)
                      </button>
                      <button type="button" className={`chip-btn ${tipoBanner === 'v2' ? 'active' : ''}`} onClick={() => setTipoBanner('v2')}>
                        V2 · Inf. (antes subt.)
                      </button>
                    </div>
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label>Cortinilla del manual</label>
                    <div className="chip-group">
                      {['1', '2', '3'].map((n) => (
                        <button key={n} type="button" className={`chip-btn ${cortinilla === n ? 'active' : ''}`} onClick={() => setCortinilla(n)}>
                          #{n}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 7, padding: '8px 11px', fontSize: 11.8, color: '#64748b' }}>
                  El filtro se aplica solo a las tomas del avatar y de apoyo; logo, textos y cortinillas no se tocan. Los subtítulos se sincronizan con las marcas de tiempo reales de ElevenLabs.
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  className="btn"
                  disabled={cargando}
                  onClick={() => enviarProduccion(true)}
                >
                  Guardar borrador
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={cargando}
                  onClick={() => enviarProduccion(false)}
                >
                  {cargando ? <Loader2 size={15} /> : <PlayCircle size={15} />}
                  Generar video
                </button>
              </div>
            </div>

            {/* Columna derecha: Etiquetas del guion + Cómo funciona */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="card">
                <div className="card-title" style={{ marginBottom: 10 }}>Etiquetas del guion</div>
                {ETIQUETAS_GUIA.map((item) => (
                  <div className="tag-doc" key={item.tag}>
                    <div>
                      <span
                        className="tag-code"
                        title="Clic para insertar en el guion"
                        onClick={() => insertarEtiqueta(item.tag)}
                      >
                        {item.tag}
                      </span>
                    </div>
                    <div>{item.desc}</div>
                  </div>
                ))}
              </div>

              <div className="card">
                <div className="card-title" style={{ marginBottom: 10 }}>Cómo funciona</div>
                <ul className="how-list">
                  <li><span className="how-badge">1</span><span>ElevenLabs genera la voz con marcas de tiempo por palabra.</span></li>
                  <li><span className="how-badge">2</span><span>HeyGen genera el avatar solo en las escenas <code>[AVATAR]</code>.</span></li>
                  <li><span className="how-badge">3</span><span>El sistema arma la edición: cortes, textos, subtítulos, filtro y cortinillas.</span></li>
                  <li><span className="how-badge">4</span><span>El motor de render exporta 16:9 y 9:16 con la marca intacta.</span></li>
                  <li><span className="how-badge">5</span><span>Se revisa el MP4 y pasa a aprobación.</span></li>
                </ul>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ================================================================= */}
      {/* PASO 2: GENERACIÓN EN VIVO                                        */}
      {/* ================================================================= */}
      {paso === 2 && videoActual && (
        <div className="card" style={{ maxWidth: 680, margin: '0 auto' }}>
          <div className="card-title" style={{ fontSize: 17, marginBottom: 4 }}>
            Generando: {videoActual.titulo}
          </div>
          <p className="card-sub">
            Versión {videoActual.version || 1} · Estado actual: <strong>{videoActual.estado}</strong>
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, margin: '16px 0' }}>
            {[
              { id: 'audio', label: '1. Locución en español y marcas de tiempo (ElevenLabs)', done: Boolean(videoActual.archivo_audio) },
              {
                id: 'avatar',
                label: '2. Generación de presentador con sincronía labial (HeyGen v3)',
                done: Boolean(videoActual.renders?.some((r) => r.archivo_heygen)) || videoActual.estado === 'renderizando' || videoActual.estado === 'en_revision' || videoActual.estado === 'aprobado',
              },
              { id: 'render', label: '3. Montaje 1080p con insumos oficiales EDICIÓN BASE (Remotion)', done: videoActual.estado === 'en_revision' || videoActual.estado === 'aprobado' },
              { id: 'listo', label: '4. Listo para revisión y entrega', done: videoActual.estado === 'en_revision' || videoActual.estado === 'aprobado' },
            ].map((et) => (
              <div
                key={et.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  borderRadius: 8,
                  border: '1px solid #e2e8f0',
                  background: et.done ? '#f0fdf4' : '#f8fafc',
                }}
              >
                <span style={{ fontWeight: 600, fontSize: 13 }}>{et.label}</span>
                {et.done ? <span className="badge badge-aprobado">Completado</span> : <span className="badge badge-proceso">En proceso...</span>}
              </div>
            ))}
          </div>

          {videoActual.estado === 'error' && (
            <div className="alert-err">
              Error en generación: {videoActual.error_mensaje}
              <div style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={async () => {
                    const r = await api.reintentarVideo(videoActual.id);
                    setVideoActual(r.video);
                  }}
                >
                  <RefreshCw size={13} /> Reintentar desde etapa fallida
                </button>
              </div>
            </div>
          )}

          {(videoActual.estado === 'en_revision' || videoActual.estado === 'aprobado') && (
            <button type="button" className="btn btn-primary" onClick={() => setPaso(3)}>
              Ir a Revisión y entrega
            </button>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* PASO 3: REVISIÓN Y ENTREGA                                        */}
      {/* ================================================================= */}
      {paso === 3 && videoActual && (
        <>
          <div className="page-head">
            <div>
              <h1>Revisión y entrega</h1>
              <p>Este es el MP4 ya renderizado. Se aprueba o se pide un ajuste y el sistema vuelve a renderizar.</p>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span className="badge badge-revision">Versión {videoActual.version || 1}</span>
              {videoActual.estado === 'aprobado' ? (
                <span className="badge badge-aprobado">Aprobado</span>
              ) : (
                puedeAprobar && (
                  <button type="button" className="btn btn-primary btn-sm" disabled={aprobando} onClick={aprobarVideo}>
                    <Check size={14} /> {aprobando ? 'Aprobando...' : 'Aprobar y entregar'}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="two-col">
            {/* Reproductores lado a lado 16:9 y 9:16 */}
            <div className="card">
              <div className="preview-pair">
                <div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 6 }}>
                    Horizontal 16:9 · MP4
                  </div>
                  {renderH?.archivo_final ? (
                    <>
                      <div className="video-frame">
                        <video
                          controls
                          preload="metadata"
                          src={`/api/produccion/videos/${videoActual.id}/archivo?tipo=video&orientacion=horizontal&v=${videoActual.version || 1}`}
                        />
                      </div>
                      <div style={{ marginTop: 8, display: 'flex', gap: 8 }}>
                        <a
                          className="btn btn-sm"
                          href={`/api/produccion/videos/${videoActual.id}/archivo?tipo=video&orientacion=horizontal`}
                          download
                        >
                          <Download size={13} /> Descargar 16:9
                        </a>
                        {videoActual.archivo_audio && (
                          <a
                            className="btn btn-sm"
                            href={`/api/produccion/videos/${videoActual.id}/archivo?tipo=audio`}
                            download
                          >
                            <Download size={13} /> Audio MP3
                          </a>
                        )}
                      </div>
                    </>
                  ) : (
                    <div style={{ padding: 28, textAlign: 'center', background: '#f8fafc', borderRadius: 8, color: '#64748b', fontSize: 12.5 }}>
                      No se solicitó formato 16:9 para este video.
                    </div>
                  )}
                </div>

                <div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 6 }}>
                    Vertical 9:16 · MP4
                  </div>
                  {renderV?.archivo_final ? (
                    <>
                      <div className="video-frame">
                        <video
                          controls
                          preload="metadata"
                          src={`/api/produccion/videos/${videoActual.id}/archivo?tipo=video&orientacion=vertical&v=${videoActual.version || 1}`}
                        />
                      </div>
                      <div style={{ marginTop: 8 }}>
                        <a
                          className="btn btn-sm"
                          href={`/api/produccion/videos/${videoActual.id}/archivo?tipo=video&orientacion=vertical`}
                          download
                        >
                          <Download size={13} /> Descargar 9:16
                        </a>
                      </div>
                    </>
                  ) : (
                    <div style={{ padding: 28, textAlign: 'center', background: '#f8fafc', borderRadius: 8, color: '#64748b', fontSize: 12.5 }}>
                      No se solicitó formato 9:16 para este video.
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Columna derecha: Control de marca + Pedir un ajuste */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="card">
                <div className="card-title" style={{ marginBottom: 10 }}>Control de marca</div>
                {[
                  'Logo original, sin alteraciones',
                  'Fuentes del manual de marca',
                  'Cortinillas y banners prediseñados',
                  'Filtro aplicado solo a las tomas de video',
                ].map((c) => (
                  <div key={c} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.8, color: '#334155', marginBottom: 6 }}>
                    <Check size={14} color="#0f766e" />
                    <span>{c}</span>
                  </div>
                ))}
              </div>

              <div className="card">
                <div className="card-title" style={{ marginBottom: 8 }}>Pedir un ajuste</div>
                <textarea
                  className="textarea"
                  rows={3}
                  value={ajusteTexto}
                  onChange={(e) => setAjusteTexto(e.target.value)}
                  placeholder="Ej.: muestra el banner 2 segundos después y usa el filtro neutro."
                  style={{ marginBottom: 8 }}
                />
                <input
                  className="input"
                  value={nuevoBanner}
                  onChange={(e) => setNuevoBanner(e.target.value)}
                  placeholder="Nuevo texto del banner (opcional)"
                  style={{ marginBottom: 10 }}
                />

                <div className="chip-group" style={{ marginBottom: 10 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={enviandoAjuste}
                    onClick={() => solicitarAjuste({ filtroColor: 'neutro' }, 'Usar el filtro neutro')}
                  >
                    Usar el filtro neutro
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={enviandoAjuste}
                    onClick={() => solicitarAjuste({ retrasoBannerSeg: 4.5 }, 'Mostrar banner más tarde')}
                  >
                    Banner más tarde
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={enviandoAjuste}
                    onClick={() => solicitarAjuste({ posicionBanner: 'arriba' }, 'Subir banner a parte superior')}
                  >
                    Banner arriba
                  </button>
                </div>

                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={enviandoAjuste || (!ajusteTexto.trim() && !nuevoBanner.trim())}
                  onClick={() => solicitarAjuste()}
                  style={{ width: '100%', justifyContent: 'center', marginBottom: 10 }}
                >
                  <Wand2 size={14} /> {enviandoAjuste ? 'Re-renderizando...' : 'Aplicar ajuste y volver a renderizar'}
                </button>

                <div style={{ fontSize: 11.5, color: '#64748b', lineHeight: 1.4 }}>
                  Si el ajuste no cambia el guion, solo se vuelve a renderizar: la voz y el avatar se reutilizan y no se gastan créditos de ElevenLabs ni HeyGen.
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
