import React, { useEffect, useState } from 'react';
import {
  Video,
  PlusSquare,
  Film,
  Palette,
  Coins,
  Settings,
  LogOut,
} from 'lucide-react';
import { api, setOnUnauthorized } from './services/api';
import NuevoVideoView from './components/NuevoVideoView';
import MisVideosView from './components/MisVideosView';
import BibliotecaMarcaView from './components/BibliotecaMarcaView';
import ConsumoCreditosView from './components/ConsumoCreditosView';
import ConfiguracionView from './components/ConfiguracionView';

function iniciales(nombre) {
  return String(nombre || 'AU')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export default function App() {
  const [usuario, setUsuario] = useState(null);
  const [verificando, setVerificando] = useState(true);
  const [estadoSistema, setEstadoSistema] = useState({ modoSimulacion: true, modoHibrido: false });

  // Login
  const [correo, setCorreo] = useState('admin@academia.local');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [entrando, setEntrando] = useState(false);

  // Navegación
  const [vista, setVista] = useState('nuevo');
  const [videoSeleccionado, setVideoSeleccionado] = useState(null);
  const [vozPreseleccionada, setVozPreseleccionada] = useState('');
  const [avatarPreseleccionado, setAvatarPreseleccionado] = useState('');

  // Datos compartidos
  const [catalogos, setCatalogos] = useState({ voces: [], avatares: [] });
  const [videos, setVideos] = useState([]);
  const [creditos, setCreditos] = useState(null);
  const [cargandoCreditos, setCargandoCreditos] = useState(false);

  useEffect(() => {
    setOnUnauthorized(() => setUsuario(null));
    Promise.all([
      api.obtenerEstado().catch(() => null),
      api.me().catch(() => null),
    ]).then(([est, me]) => {
      if (est) setEstadoSistema(est);
      if (me?.usuario) setUsuario(me.usuario);
      setVerificando(false);
    });
  }, []);

  async function cargarDatosEstudio() {
    try {
      const [cat, vid] = await Promise.all([
        api.obtenerCatalogos(),
        api.listarVideos({ limite: 50 }),
      ]);
      setCatalogos({ voces: cat.voces || [], avatares: cat.avatares || [] });
      setVideos(vid.videos || []);
    } catch {
      // mantener estado previo
    }
  }

  async function cargarCreditos() {
    setCargandoCreditos(true);
    try {
      const res = await api.obtenerCreditos();
      setCreditos(res);
    } catch {
      // mantener estado previo
    } finally {
      setCargandoCreditos(false);
    }
  }

  useEffect(() => {
    if (usuario) {
      cargarDatosEstudio();
      cargarCreditos();
    }
  }, [usuario]);

  async function iniciarSesion(e) {
    e.preventDefault();
    setLoginError('');
    setEntrando(true);
    try {
      const res = await api.login({ correo, password });
      setUsuario(res.usuario);
      setPassword('');
    } catch (err) {
      setLoginError(err.message);
    } finally {
      setEntrando(false);
    }
  }

  async function cerrarSesion() {
    await api.logout().catch(() => {});
    setUsuario(null);
  }

  if (verificando) {
    return <div className="login-page">Cargando Estudio de Video...</div>;
  }

  if (!usuario) {
    return (
      <div className="login-page">
        <form className="login-card" onSubmit={iniciarSesion}>
          <div className="topbar-brand" style={{ marginBottom: 20 }}>
            <div className="brand-icon"><Video size={18} /></div>
            <div>
              <div className="brand-title">Estudio de Video</div>
              <div className="brand-sub">Academia Unidrogas · Aprendizaje y Desarrollo</div>
            </div>
          </div>

          {loginError && <div className="alert-err">{loginError}</div>}

          <div className="field">
            <label>Correo corporativo</label>
            <input className="input" type="email" required value={correo} onChange={(e) => setCorreo(e.target.value)} />
          </div>
          <div className="field">
            <label>Contraseña</label>
            <input className="input" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
          </div>
          <button type="submit" className="btn btn-primary" disabled={entrando} style={{ width: '100%', justifyContent: 'center' }}>
            {entrando ? 'Ingresando...' : 'Ingresar al Estudio'}
          </button>
        </form>
      </div>
    );
  }

  const saldoEl = creditos?.saldos?.elevenlabs;
  const saldoHg = creditos?.saldos?.heygen;

  return (
    <div className="studio-shell">
      {/* TOPBAR */}
      <header className="studio-topbar">
        <div className="topbar-brand">
          <div className="brand-icon"><Video size={17} /></div>
          <div>
            <div className="brand-title">Estudio de Video</div>
            <div className="brand-sub">Academia Unidrogas · Aprendizaje y Desarrollo</div>
          </div>
        </div>

        <div className="topbar-right">
          <div className="credit-pill">
            <span>Créditos ElevenLabs:</span>
            <strong>
              {saldoEl?.conectado
                ? Number(saldoEl.caracteresDisponibles || 0).toLocaleString('es-CO')
                : 'Simulación'}
            </strong>
          </div>
          <div className="credit-pill">
            <span>Créditos HeyGen API:</span>
            <strong>
              {saldoHg?.conectado ? saldoHg.creditosDisponibles : '0'}
            </strong>
          </div>
          <span className={`mode-pill ${estadoSistema.modoHibrido || !estadoSistema.modoSimulacion ? 'real' : ''}`}>
            {estadoSistema.modoHibrido
              ? 'Modo híbrido real'
              : estadoSistema.modoSimulacion
                ? 'Modo prueba'
                : 'Producción real'}
          </span>

          <div className="user-chip">
            <div className="user-avatar">{iniciales(usuario.nombre)}</div>
            <div className="user-meta">
              <div className="u-name">{usuario.nombre}</div>
              <div className="u-role">{usuario.rol || usuario.rol_sistema}</div>
            </div>
          </div>

          <button type="button" className="btn btn-sm" onClick={cerrarSesion}>
            <LogOut size={13} /> Cerrar sesión
          </button>
        </div>
      </header>

      {/* BODY: SIDEBAR + MAIN */}
      <div className="studio-body">
        <aside className="studio-sidebar">
          <div>
            <div className="nav-section-label">Contenido</div>
            <div className="nav-list">
              <button
                type="button"
                className={`nav-item ${vista === 'nuevo' ? 'active' : ''}`}
                onClick={() => { setVideoSeleccionado(null); setVista('nuevo'); }}
              >
                <PlusSquare size={16} /> Nuevo video
              </button>
              <button
                type="button"
                className={`nav-item ${vista === 'videos' ? 'active' : ''}`}
                onClick={() => setVista('videos')}
              >
                <Film size={16} /> Mis videos
              </button>
              <button
                type="button"
                className={`nav-item ${vista === 'marca' ? 'active' : ''}`}
                onClick={() => setVista('marca')}
              >
                <Palette size={16} /> Biblioteca de marca
              </button>
            </div>
          </div>

          <div>
            <div className="nav-section-label">Administración</div>
            <div className="nav-list">
              <button
                type="button"
                className={`nav-item ${vista === 'creditos' ? 'active' : ''}`}
                onClick={() => { setVista('creditos'); cargarCreditos(); }}
              >
                <Coins size={16} /> Consumo de créditos
              </button>
              <button
                type="button"
                className={`nav-item ${vista === 'config' ? 'active' : ''}`}
                onClick={() => setVista('config')}
              >
                <Settings size={16} /> Configuración
              </button>
            </div>
          </div>

          <div className="sidebar-replace-card">
            <strong>Reemplaza a</strong>
            Descargar audio de ElevenLabs, subirlo a HeyGen y editar en Premiere.
          </div>
        </aside>

        <main className="studio-main">
          {vista === 'nuevo' && (
            <NuevoVideoView
              usuario={usuario}
              catalogos={catalogos}
              videoInicial={videoSeleccionado}
              vozPreseleccionada={vozPreseleccionada}
              avatarPreseleccionado={avatarPreseleccionado}
              onVideoActualizado={cargarDatosEstudio}
              onRefrescarCreditos={cargarCreditos}
            />
          )}
          {vista === 'videos' && (
            <MisVideosView
              videos={videos}
              onAbrirVideo={(v) => { setVideoSeleccionado(v); setVista('nuevo'); }}
              onRefrescar={cargarDatosEstudio}
            />
          )}
          {vista === 'marca' && (
            <BibliotecaMarcaView
              onSeleccionarAvatar={(id) => {
                setAvatarPreseleccionado(id);
                setVideoSeleccionado(null);
                setVista('nuevo');
              }}
              onSeleccionarVoz={(id) => {
                setVozPreseleccionada(id);
                setVideoSeleccionado(null);
                setVista('nuevo');
              }}
            />
          )}
          {vista === 'creditos' && (
            <ConsumoCreditosView
              creditos={creditos}
              cargando={cargandoCreditos}
              onRefrescar={cargarCreditos}
              onAbrirVideo={async (videoId) => {
                try {
                  const res = await api.obtenerVideo(videoId);
                  if (res?.video) {
                    setVideoSeleccionado(res.video);
                    setVista('nuevo');
                  }
                } catch {
                  // mantener vista actual si el video no existe
                }
              }}
            />
          )}
          {vista === 'config' && (
            <ConfiguracionView usuario={usuario} catalogos={catalogos} />
          )}
        </main>
      </div>
    </div>
  );
}
