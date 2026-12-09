import React, { useEffect, useState } from 'react';
import {
  Upload,
  X,
  Play,
  Volume2,
  UserCheck,
  Coins,
  RefreshCw,
  ArrowRight,
  Sparkles,
  Film,
  Music,
  Type,
  Image as ImageIcon,
} from 'lucide-react';
import { api } from '../services/api';

export default function BibliotecaMarcaView({ onSeleccionarAvatar, onSeleccionarVoz }) {
  const [tab, setTab] = useState('insumos'); // insumos | avatares | voces | creditos
  const [datos, setDatos] = useState({
    recursos: [],
    archivosReales: [],
    avatares: [],
    voces: [],
    saldos: null,
  });
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  // Filtros
  const [filtroCat, setFiltroCat] = useState('Todas');
  const [filtroVoz, setFiltroVoz] = useState('colombianas');
  const [busquedaVoz, setBusquedaVoz] = useState('');
  const [busquedaAvatar, setBusquedaAvatar] = useState('');

  // Modal de previsualización de video/imagen
  const [previewMedia, setPreviewMedia] = useState(null);

  // Modal de subir recurso
  const [mostrarModal, setMostrarModal] = useState(false);
  const [nombre, setNombre] = useState('');
  const [tipo, setTipo] = useState('apoyo');
  const [subtitulo, setSubtitulo] = useState('');
  const [archivo, setArchivo] = useState('');
  const [guardando, setGuardando] = useState(false);

  // Calculadora rápida de créditos
  const [duracionCalcSeg, setDuracionCalcSeg] = useState(60);

  async function cargar() {
    setCargando(true);
    setError('');
    try {
      const res = await api.listarMarcaCompleto();
      setDatos({
        recursos: res.recursos || [],
        archivosReales: res.archivosReales || [],
        avatares: res.avatares || [],
        voces: res.voces || [],
        saldos: res.saldos || null,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => { cargar(); }, []);

  async function guardarRecurso(e) {
    e.preventDefault();
    setError('');
    setGuardando(true);
    try {
      await api.crearRecursoMarca({ nombre, tipo, subtitulo, archivo });
      setNombre('');
      setSubtitulo('');
      setArchivo('');
      setMostrarModal(false);
      await cargar();
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  }

  const categorias = ['Todas', ...Array.from(new Set(datos.archivosReales.map((a) => a.categoria)))];
  const archivosFiltrados = datos.archivosReales.filter(
    (a) => filtroCat === 'Todas' || a.categoria === filtroCat
  );

  const avataresFiltrados = datos.avatares.filter((a) =>
    String(a.avatar_name || '').toLowerCase().includes(busquedaAvatar.toLowerCase())
  );

  const vocesFiltradas = datos.voces.filter((v) => {
    const matchTxt = String(v.name || '').toLowerCase().includes(busquedaVoz.toLowerCase());
    if (!matchTxt) return false;
    if (filtroVoz === 'clonadas') return v.category === 'cloned';
    if (filtroVoz === 'colombianas') return v.category === 'cloned' || String(v.accent || '').includes('colombian');
    if (filtroVoz === 'educativas') return v.use_case === 'informative_educational';
    return true;
  });

  const saldoEl = datos.saldos?.elevenlabs;
  const saldoHg = datos.saldos?.heygen;
  const remotionSt = datos.saldos?.remotion;

  const pctElUsado = saldoEl?.caracteresLimite
    ? Math.min(100, Math.round((saldoEl.caracteresUsados / saldoEl.caracteresLimite) * 100))
    : 0;

  // Estimación calculadora: ~15 chars/s en ElevenLabs (~900/min), ~US$0.09/s en HeyGen Avatar 6 Turbo (~$5.4/min), US$0 en Remotion
  const charsCalc = Math.round(duracionCalcSeg * 15);
  const usdHeygenCalc = Number((duracionCalcSeg * 0.09).toFixed(2));

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Biblioteca de marca y activos conectados</h1>
          <p>
            Insumos reales de <code>EDICIÓN BASE</code>, avatares conectados de HeyGen API, voces de ElevenLabs y saldos en vivo.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-sm" onClick={cargar} disabled={cargando}>
            <RefreshCw size={13} /> {cargando ? 'Sincronizando...' : 'Sincronizar APIs'}
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setMostrarModal(true)}>
            <Upload size={14} /> Subir recurso
          </button>
        </div>
      </div>

      {/* Sub-pestañas conectadas */}
      <div className="tabs-bar">
        <button type="button" className={`tab-btn ${tab === 'insumos' ? 'active' : ''}`} onClick={() => setTab('insumos')}>
          Insumos de marca ({datos.archivosReales.length})
        </button>
        <button type="button" className={`tab-btn ${tab === 'avatares' ? 'active' : ''}`} onClick={() => setTab('avatares')}>
          Avatares HeyGen ({datos.avatares.length})
        </button>
        <button type="button" className={`tab-btn ${tab === 'voces' ? 'active' : ''}`} onClick={() => setTab('voces')}>
          Voces ElevenLabs ({datos.voces.length})
        </button>
        <button type="button" className={`tab-btn ${tab === 'creditos' ? 'active' : ''}`} onClick={() => setTab('creditos')}>
          Créditos y calculadora
        </button>
      </div>

      {error && <div className="alert-err">{error}</div>}

      {/* ================================================================= */}
      {/* TAB 1: INSUMOS REALES DE EDICIÓN BASE                             */}
      {/* ================================================================= */}
      {tab === 'insumos' && (
        <div>
          <div className="info-banner" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <span>
              Archivos oficiales de <strong>EDICIÓN BASE</strong> listos en el motor <strong>Remotion 1080p</strong> (logos PNG, cortinillas 1–3, fondos animados, aviso legal, música y fuentes Poppins).
            </span>
            <div className="chip-group">
              {categorias.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`chip-btn ${filtroCat === c ? 'active' : ''}`}
                  style={{ padding: '4px 10px', fontSize: 11.5 }}
                  onClick={() => setFiltroCat(c)}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="brand-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(215px, 1fr))' }}>
            {archivosFiltrados.map((item) => (
              <div className="brand-card" key={item.nombre}>
                <div
                  className="brand-preview"
                  style={{
                    height: 118,
                    background: /blanco/i.test(item.nombre) ? '#001954' : item.tipoMedia === 'imagen' ? '#f8fafc' : '#0f172a',
                    color: '#fff',
                    position: 'relative',
                    overflow: 'hidden',
                    cursor: item.tipoMedia === 'imagen' || item.tipoMedia === 'video' ? 'pointer' : 'default',
                  }}
                  onClick={() => (item.tipoMedia === 'imagen' || item.tipoMedia === 'video') && setPreviewMedia(item)}
                >
                  {item.tipoMedia === 'imagen' && (
                    <img
                      src={item.url}
                      alt={item.nombre}
                      style={{ maxWidth: '88%', maxHeight: '88%', objectFit: 'contain' }}
                    />
                  )}
                  {item.tipoMedia === 'video' && (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                      <Film size={28} color="#00E5B0" />
                      <span style={{ fontSize: 11, opacity: 0.9 }}>Clic para reproducir</span>
                    </div>
                  )}
                  {item.tipoMedia === 'audio' && (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, width: '90%' }}>
                      <Music size={22} color="#00E5B0" />
                      <audio controls preload="none" src={item.url} style={{ width: '100%', height: 30 }} />
                    </div>
                  )}
                  {item.tipoMedia === 'fuente' && (
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: 32, fontWeight: /Bold/i.test(item.nombre) ? 700 : 400 }}>Aa</div>
                      <div style={{ fontSize: 11, opacity: 0.8 }}>Poppins oficial</div>
                    </div>
                  )}
                </div>
                <div className="brand-card-body">
                  <div className="brand-card-name" title={item.nombre} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {item.nombre}
                  </div>
                  <div className="brand-card-sub">
                    {item.categoria} · {item.pesoMB} MB
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
                    <span className="brand-card-tag">Conectado en Remotion</span>
                    {(item.tipoMedia === 'video' || item.tipoMedia === 'imagen') && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ padding: '3px 8px', fontSize: 11 }}
                        onClick={() => setPreviewMedia(item)}
                      >
                        <Play size={11} /> Ver
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: AVATARES REALES DE HEYGEN API                              */}
      {/* ================================================================= */}
      {tab === 'avatares' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 12, flexWrap: 'wrap' }}>
            <input
              className="input"
              style={{ maxWidth: 320 }}
              placeholder="Buscar avatar (ej. Camila, Uni, Annie...)"
              value={busquedaAvatar}
              onChange={(e) => setBusquedaAvatar(e.target.value)}
            />
            <span className="badge badge-aprobado">
              <UserCheck size={12} style={{ marginRight: 5 }} />
              Conectado a HeyGen API v3 · Wallet {saldoHg?.creditosDisponibles || '—'}
            </span>
          </div>

          <div className="brand-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))' }}>
            {avataresFiltrados.map((av) => (
              <div
                className="brand-card"
                key={av.avatar_id}
                style={av.oficial ? { borderColor: '#0f766e', boxShadow: '0 0 0 1px #0f766e' } : undefined}
              >
                <div
                  className="brand-preview"
                  style={{ height: 155, background: '#0f172a', position: 'relative', overflow: 'hidden' }}
                >
                  {av.preview_image_url ? (
                    <img
                      src={av.preview_image_url}
                      alt={av.avatar_name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <ImageIcon size={28} color="#94a3b8" />
                  )}
                  {av.oficial && (
                    <span
                      style={{
                        position: 'absolute',
                        top: 8,
                        left: 8,
                        background: '#0f766e',
                        color: '#fff',
                        fontSize: 10.5,
                        fontWeight: 700,
                        padding: '3px 8px',
                        borderRadius: 999,
                      }}
                    >
                      Oficial Unidrogas
                    </span>
                  )}
                </div>
                <div className="brand-card-body">
                  <div className="brand-card-name">{av.avatar_name}</div>
                  <div className="brand-card-sub" style={{ fontFamily: 'Consolas, monospace', fontSize: 10.5 }}>
                    {av.avatar_id.slice(0, 18)}…
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ marginTop: 8, justifyContent: 'center' }}
                    onClick={() => onSeleccionarAvatar && onSeleccionarAvatar(av.avatar_id)}
                  >
                    Usar en Nuevo video <ArrowRight size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: VOCES REALES DE ELEVENLABS API                             */}
      {/* ================================================================= */}
      {tab === 'voces' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
            <div className="chip-group">
              {[
                ['colombianas', 'Colombianas y Clonadas'],
                ['clonadas', 'Solo Clonadas Unidrogas'],
                ['educativas', 'Educativas'],
                ['todas', `Todas (${datos.voces.length})`],
              ].map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  className={`chip-btn ${filtroVoz === k ? 'active' : ''}`}
                  onClick={() => setFiltroVoz(k)}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <input
              className="input"
              style={{ maxWidth: 260 }}
              placeholder="Buscar voz (Daniela, Lúminā, Sofía...)"
              value={busquedaVoz}
              onChange={(e) => setBusquedaVoz(e.target.value)}
            />
          </div>

          <div className="table-wrap">
            <table className="studio-table">
              <thead>
                <tr>
                  <th>Voz en ElevenLabs</th>
                  <th>Tipo</th>
                  <th>Acento / Uso</th>
                  <th>Escuchar muestra (0 créd.)</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {vocesFiltradas.map((v) => (
                  <tr key={v.voice_id}>
                    <td style={{ fontWeight: 600 }}>{v.name}</td>
                    <td>
                      <span className={`badge ${v.category === 'cloned' ? 'badge-aprobado' : v.category === 'professional' ? 'badge-revision' : 'badge-borrador'}`}>
                        {v.category === 'cloned' ? 'Clonada Unidrogas' : v.category === 'professional' ? 'Profesional' : 'Base'}
                      </span>
                    </td>
                    <td style={{ color: '#475569', fontSize: 12.5 }}>
                      {[v.accent, v.use_case].filter(Boolean).join(' · ') || 'Multilingüe v2'}
                    </td>
                    <td>
                      {v.preview_url ? (
                        <audio controls preload="none" src={v.preview_url} style={{ height: 32, width: 230 }} />
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: 12 }}>Sin muestra</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => onSeleccionarVoz && onSeleccionarVoz(v.voice_id)}
                      >
                        <Volume2 size={12} /> Usar voz
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: CRÉDITOS EN VIVO Y CALCULADORA                             */}
      {/* ================================================================= */}
      {tab === 'creditos' && (
        <div>
          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="kpi-label">ElevenLabs · Plan {saldoEl?.plan || 'Creator'}</div>
              <div className="kpi-val">
                {saldoEl?.conectado ? Number(saldoEl.caracteresDisponibles || 0).toLocaleString('es-CO') : '—'}
              </div>
              <div className="kpi-sub">
                caracteres disponibles de {Number(saldoEl?.caracteresLimite || 0).toLocaleString('es-CO')} ({pctElUsado}% usado)
              </div>
              <div style={{ height: 7, background: '#e2e8f0', borderRadius: 99, overflow: 'hidden', marginTop: 10 }}>
                <div style={{ width: `${pctElUsado}%`, height: '100%', background: '#0f766e' }} />
              </div>
            </div>

            <div className="kpi-card">
              <div className="kpi-label">HeyGen API v3 · Wallet prepago</div>
              <div className="kpi-val">{saldoHg?.creditosDisponibles || '—'}</div>
              <div className="kpi-sub">
                {saldoHg?.cuenta || 'Cuenta API conectada'} · Avatar 6 Turbo 1080p
              </div>
              <div className="kpi-saldo">
                ~{saldoHg?.saldoUsd ? Math.floor(saldoHg.saldoUsd / 0.09) : 0} segundos estimados de avatar restantes
              </div>
            </div>

            <div className="kpi-card">
              <div className="kpi-label">Motor de render · Remotion 1080p</div>
              <div className="kpi-val">US$0</div>
              <div className="kpi-sub">{remotionSt?.mensaje || 'Activo local en 16:9 y 9:16'}</div>
              <div className="kpi-saldo">Re-renders ilimitados sin marca de agua</div>
            </div>
          </div>

          <div className="card">
            <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Coins size={16} color="#0f766e" /> Calculadora previa antes de generar
            </div>
            <p className="card-sub">
              Ajusta la duración hablada del bloque con avatar para estimar el gasto real antes de consumir saldo.
            </p>
            <div className="field">
              <label>
                Duración hablada estimada: <strong>{duracionCalcSeg} segundos</strong> ({(duracionCalcSeg / 60).toFixed(1)} min)
              </label>
              <input
                type="range"
                min={6}
                max={300}
                step={2}
                value={duracionCalcSeg}
                onChange={(e) => setDuracionCalcSeg(Number(e.target.value))}
                style={{ width: '100%', accentColor: '#0f766e' }}
              />
            </div>
            <div className="grid-3">
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: 12 }}>
                <div style={{ fontSize: 12, color: '#64748b' }}>ElevenLabs (voz + timestamps)</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: '#0f172a' }}>{charsCalc.toLocaleString('es-CO')} caracteres</div>
              </div>
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: 12 }}>
                <div style={{ fontSize: 12, color: '#64748b' }}>HeyGen Avatar 6 Turbo (si todo es avatar)</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: '#0f172a' }}>~US${usdHeygenCalc.toFixed(2)}</div>
              </div>
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: 12 }}>
                <div style={{ fontSize: 12, color: '#166534' }}>Remotion 1080p (16:9 + 9:16 + ajustes)</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: '#166534' }}>US$0.00</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de previsualización de video o imagen */}
      {previewMedia && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.72)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 70,
            padding: 20,
          }}
          onClick={() => setPreviewMedia(null)}
        >
          <div className="card" style={{ width: '100%', maxWidth: 820 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <div className="card-title" style={{ margin: 0 }}>{previewMedia.nombre}</div>
                <div style={{ fontSize: 12, color: '#64748b' }}>{previewMedia.categoria} · {previewMedia.pesoMB} MB</div>
              </div>
              <button type="button" className="btn btn-sm" onClick={() => setPreviewMedia(null)}>
                <X size={14} /> Cerrar
              </button>
            </div>
            {previewMedia.tipoMedia === 'video' ? (
              <div className="video-frame">
                <video controls autoPlay src={previewMedia.url} style={{ width: '100%', maxHeight: 460 }} />
              </div>
            ) : (
              <div style={{ background: '#001954', borderRadius: 8, padding: 24, textAlign: 'center' }}>
                <img src={previewMedia.url} alt={previewMedia.nombre} style={{ maxWidth: '100%', maxHeight: 440, objectFit: 'contain' }} />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Subir recurso */}
      {mostrarModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 60,
            padding: 16,
          }}
        >
          <form className="card" style={{ width: '100%', maxWidth: 440 }} onSubmit={guardarRecurso}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div className="card-title" style={{ margin: 0 }}>Registrar recurso de marca</div>
              <button type="button" className="btn btn-sm" onClick={() => setMostrarModal(false)}>
                <X size={14} />
              </button>
            </div>

            <div className="field">
              <label>Nombre del recurso</label>
              <input className="input" required value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej: Toma mostrador farmacia 03" />
            </div>

            <div className="field">
              <label>Tipo</label>
              <select className="select" value={tipo} onChange={(e) => setTipo(e.target.value)}>
                <option value="apoyo">Toma de apoyo (MP4)</option>
                <option value="logo">Logo (PNG/SVG)</option>
                <option value="cortinilla">Cortinilla (MOV/MP4)</option>
                <option value="plantilla">Plantilla de texto / banner</option>
                <option value="fuente">Fuente tipográfica (OTF/TTF)</option>
                <option value="color">Preset de color</option>
              </select>
            </div>

            <div className="field">
              <label>Nombre de archivo en assets/edicion-base/</label>
              <input className="input" value={archivo} onChange={(e) => setArchivo(e.target.value)} placeholder="Ej: fondo-3.mp4" />
            </div>

            <div className="field">
              <label>Descripción corta</label>
              <input className="input" value={subtitulo} onChange={(e) => setSubtitulo(e.target.value)} placeholder="Ej: MP4 16:9 · Fondo corporativo" />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn" onClick={() => setMostrarModal(false)}>Cancelar</button>
              <button type="submit" className="btn btn-primary" disabled={guardando}>
                {guardando ? 'Guardando...' : 'Guardar recurso'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
