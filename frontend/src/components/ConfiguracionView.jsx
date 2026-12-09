import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Upload, Trash2 } from 'lucide-react';
import { api } from '../services/api';

export default function ConfiguracionView({ usuario, catalogos }) {
  const [tab, setTab] = useState('integraciones');
  const [integraciones, setIntegraciones] = useState(null);
  const [usuarios, setUsuarios] = useState([]);
  const [documentos, setDocumentos] = useState([]);
  const [resultadosPrueba, setResultadosPrueba] = useState({});
  const [probando, setProbando] = useState({});

  // Form manual rápido (base de conocimiento)
  const [docTitulo, setDocTitulo] = useState('');
  const [docCategoria, setDocCategoria] = useState('Protocolo');
  const [docContenido, setDocContenido] = useState('');
  const [msgDoc, setMsgDoc] = useState('');

  // Form usuario rápido
  const [uNombre, setUNombre] = useState('');
  const [uCorreo, setUCorreo] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uRolSistema, setURolSistema] = useState('productor');
  const [msgUser, setMsgUser] = useState('');

  const esAdmin = usuario?.rol_sistema === 'admin';

  async function cargarTodo() {
    try {
      const [resInt, resDocs] = await Promise.all([
        api.obtenerIntegraciones(),
        api.listarDocumentos({ limite: 50 }),
      ]);
      setIntegraciones(resInt.integraciones);
      setDocumentos(resDocs.documentos || []);
      if (esAdmin) {
        const resU = await api.listarUsuarios({ limite: 50 });
        setUsuarios(resU.usuarios || []);
      }
    } catch {
      // ignorar silenciosamente si falta permiso en alguna pestaña
    }
  }

  useEffect(() => { cargarTodo(); }, []);

  async function probarProveedor(prov) {
    setProbando((p) => ({ ...p, [prov]: true }));
    try {
      const r = await api.probarIntegracion(prov);
      setResultadosPrueba((prev) => ({ ...prev, [prov]: r }));
    } catch (err) {
      setResultadosPrueba((prev) => ({ ...prev, [prov]: { ok: false, mensaje: err.message } }));
    } finally {
      setProbando((p) => ({ ...p, [prov]: false }));
    }
  }

  async function subirManual(e) {
    e.preventDefault();
    setMsgDoc('');
    try {
      await api.cargarDocumento({ titulo: docTitulo, categoria: docCategoria, contenido: docContenido });
      setDocTitulo('');
      setDocContenido('');
      setMsgDoc('Manual indexado correctamente.');
      cargarTodo();
    } catch (err) {
      setMsgDoc(`Error: ${err.message}`);
    }
  }

  async function leerArchivoTexto(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const texto = await file.text();
    if (!docTitulo) setDocTitulo(file.name.replace(/\.(txt|md)$/i, ''));
    setDocContenido(texto);
  }

  async function crearUsuario(e) {
    e.preventDefault();
    setMsgUser('');
    try {
      await api.crearUsuario({
        nombre: uNombre,
        correo: uCorreo,
        password: uPassword,
        rol_sistema: uRolSistema,
        rol: uRolSistema === 'admin' ? 'Administrador' : uRolSistema === 'revisor' ? 'Revisor' : 'Productor',
      });
      setUNombre('');
      setUCorreo('');
      setUPassword('');
      setMsgUser('Usuario creado correctamente.');
      cargarTodo();
    } catch (err) {
      setMsgUser(`Error: ${err.message}`);
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Configuración</h1>
          <p>Usuarios, voces, avatares, conexiones y manuales de referencia.</p>
        </div>
      </div>

      <div className="tabs-bar">
        {esAdmin && (
          <button type="button" className={`tab-btn ${tab === 'usuarios' ? 'active' : ''}`} onClick={() => setTab('usuarios')}>
            Usuarios
          </button>
        )}
        <button type="button" className={`tab-btn ${tab === 'voces' ? 'active' : ''}`} onClick={() => setTab('voces')}>
          Voces · ElevenLabs
        </button>
        <button type="button" className={`tab-btn ${tab === 'avatares' ? 'active' : ''}`} onClick={() => setTab('avatares')}>
          Avatares · HeyGen
        </button>
        <button type="button" className={`tab-btn ${tab === 'integraciones' ? 'active' : ''}`} onClick={() => setTab('integraciones')}>
          Integraciones
        </button>
        <button type="button" className={`tab-btn ${tab === 'manuales' ? 'active' : ''}`} onClick={() => setTab('manuales')}>
          Manuales
        </button>
      </div>

      {/* ---- INTEGRACIONES ---- */}
      {tab === 'integraciones' && (
        <div>
          <p style={{ fontSize: 12.5, color: '#64748b', marginTop: 0, marginBottom: 14 }}>
            Las API keys se guardan en el servidor (<code>.env</code>), nunca en el navegador.
          </p>

          <div className="int-grid">
            {/* ElevenLabs */}
            <div className="int-card">
              <div className="int-head">
                <strong>ElevenLabs</strong>
                <span className={`badge ${integraciones?.elevenlabs?.conectado ? 'badge-aprobado' : 'badge-proceso'}`}>
                  {integraciones?.elevenlabs?.conectado ? 'Conectado' : 'Por configurar'}
                </span>
              </div>
              <div style={{ fontSize: 12, color: '#64748b' }}>Voz</div>
              <p style={{ fontSize: 12.5, color: '#475569', margin: 0 }}>
                {integraciones?.elevenlabs?.descripcion || 'Voces institucionales con marcas de tiempo para subtítulos.'}
              </p>
              <div className="key-box">
                API key: {integraciones?.elevenlabs?.claveMascara || 'Sin configurar'}
              </div>
              <button
                type="button"
                className="btn btn-sm"
                disabled={probando.elevenlabs}
                onClick={() => probarProveedor('elevenlabs')}
              >
                {probando.elevenlabs ? 'Probando...' : 'Probar conexión'}
              </button>
              {resultadosPrueba.elevenlabs && (
                <div style={{ fontSize: 11.8, color: resultadosPrueba.elevenlabs.ok ? '#166534' : '#991b1b', display: 'flex', gap: 5, alignItems: 'flex-start' }}>
                  {resultadosPrueba.elevenlabs.ok ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                  <span>{resultadosPrueba.elevenlabs.mensaje}</span>
                </div>
              )}
            </div>

            {/* HeyGen */}
            <div className="int-card">
              <div className="int-head">
                <strong>HeyGen</strong>
                <span className={`badge ${integraciones?.heygen?.conectado ? 'badge-aprobado' : 'badge-proceso'}`}>
                  {integraciones?.heygen?.conectado ? 'Conectado' : 'Por configurar'}
                </span>
              </div>
              <div style={{ fontSize: 12, color: '#64748b' }}>Avatar</div>
              <p style={{ fontSize: 12.5, color: '#475569', margin: 0 }}>
                {integraciones?.heygen?.descripcion || 'Avatares vía API v3 (créditos prepago separados del plan web).'}
              </p>
              <div className="key-box">
                API key: {integraciones?.heygen?.claveMascara || 'Sin configurar'}
              </div>
              <button
                type="button"
                className="btn btn-sm"
                disabled={probando.heygen}
                onClick={() => probarProveedor('heygen')}
              >
                {probando.heygen ? 'Probando...' : 'Probar conexión'}
              </button>
              {resultadosPrueba.heygen && (
                <div style={{ fontSize: 11.8, color: resultadosPrueba.heygen.ok ? '#166534' : '#991b1b', display: 'flex', gap: 5, alignItems: 'flex-start' }}>
                  {resultadosPrueba.heygen.ok ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                  <span>{resultadosPrueba.heygen.mensaje}</span>
                </div>
              )}
            </div>

            {/* Motor de render (Remotion principal) */}
            <div className="int-card">
              <div className="int-head">
                <strong>Motor de render</strong>
                <span className={`badge ${integraciones?.remotion?.conectado ? 'badge-aprobado' : 'badge-proceso'}`}>
                  {integraciones?.remotion?.conectado ? 'Remotion 1080p' : 'Por definir'}
                </span>
              </div>
              <div style={{ fontSize: 12, color: '#64748b' }}>Edición y exportación (US$0)</div>
              <p style={{ fontSize: 12.5, color: '#475569', margin: 0 }}>
                {integraciones?.remotion?.descripcion || 'Remotion local 1080p sin marca de agua con insumos oficiales.'}
              </p>
              <div className="key-box">
                Motor activo: {integraciones?.motorRender === 'shotstack' ? 'Shotstack' : 'Remotion (16:9 y 9:16)'}
              </div>
              <button
                type="button"
                className="btn btn-sm"
                disabled={probando.remotion}
                onClick={() => probarProveedor('remotion')}
              >
                {probando.remotion ? 'Probando...' : 'Probar conexión'}
              </button>
              {resultadosPrueba.remotion && (
                <div style={{ fontSize: 11.8, color: resultadosPrueba.remotion.ok ? '#166534' : '#991b1b', display: 'flex', gap: 5, alignItems: 'flex-start' }}>
                  {resultadosPrueba.remotion.ok ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                  <span>{resultadosPrueba.remotion.mensaje}</span>
                </div>
              )}
            </div>

            {/* Almacenamiento */}
            <div className="int-card">
              <div className="int-head">
                <strong>Almacenamiento</strong>
                <span className="badge badge-aprobado">Local activo</span>
              </div>
              <div style={{ fontSize: 12, color: '#64748b' }}>MP4 y recursos</div>
              <p style={{ fontSize: 12.5, color: '#475569', margin: 0 }}>
                Dónde se guardan los audios y videos MP4 finales del estudio.
              </p>
              <div className="key-box">
                Carpeta: {integraciones?.almacenamiento?.ruta || './output'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---- VOCES ---- */}
      {tab === 'voces' && (
        <div className="table-wrap">
          <table className="studio-table">
            <thead>
              <tr><th>Nombre de voz</th><th>ID en ElevenLabs</th></tr>
            </thead>
            <tbody>
              {(catalogos.voces || []).map((v) => (
                <tr key={v.voice_id}>
                  <td style={{ fontWeight: 600 }}>{v.name}</td>
                  <td><code>{v.voice_id}</code></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ---- AVATARES ---- */}
      {tab === 'avatares' && (
        <div className="table-wrap">
          <table className="studio-table">
            <thead>
              <tr><th>Presentador</th><th>ID en HeyGen</th></tr>
            </thead>
            <tbody>
              {(catalogos.avatares || []).map((a) => (
                <tr key={a.avatar_id}>
                  <td style={{ fontWeight: 600 }}>{a.avatar_name}</td>
                  <td><code>{a.avatar_id}</code></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ---- USUARIOS ---- */}
      {tab === 'usuarios' && esAdmin && (
        <div className="two-col">
          <div className="table-wrap">
            <table className="studio-table">
              <thead>
                <tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Estado</th></tr>
              </thead>
              <tbody>
                {usuarios.map((u) => (
                  <tr key={u.id}>
                    <td style={{ fontWeight: 600 }}>{u.nombre}</td>
                    <td>{u.correo}</td>
                    <td>{u.rol_sistema}</td>
                    <td><span className={`badge ${u.activo ? 'badge-aprobado' : 'badge-borrador'}`}>{u.activo ? 'Activo' : 'Inactivo'}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <form className="card" onSubmit={crearUsuario}>
            <div className="card-title" style={{ marginBottom: 10 }}>Agregar usuario</div>
            {msgUser && <div className="alert-ok">{msgUser}</div>}
            <div className="field"><label>Nombre</label><input className="input" required value={uNombre} onChange={(e) => setUNombre(e.target.value)} /></div>
            <div className="field"><label>Correo</label><input className="input" type="email" required value={uCorreo} onChange={(e) => setUCorreo(e.target.value)} /></div>
            <div className="field"><label>Contraseña (mín. 8)</label><input className="input" type="password" required minLength={8} value={uPassword} onChange={(e) => setUPassword(e.target.value)} /></div>
            <div className="field">
              <label>Permiso</label>
              <select className="select" value={uRolSistema} onChange={(e) => setURolSistema(e.target.value)}>
                <option value="productor">Productor</option>
                <option value="revisor">Revisor</option>
                <option value="admin">Administrador</option>
              </select>
            </div>
            <button type="submit" className="btn btn-primary btn-sm">Crear usuario</button>
          </form>
        </div>
      )}

      {/* ---- MANUALES (Base de conocimiento) ---- */}
      {tab === 'manuales' && (
        <div className="two-col">
          <div className="table-wrap">
            <table className="studio-table">
              <thead>
                <tr><th>Manual</th><th>Categoría</th><th>Versión</th><th></th></tr>
              </thead>
              <tbody>
                {documentos.map((d) => (
                  <tr key={d.id}>
                    <td style={{ fontWeight: 600 }}>{d.titulo}</td>
                    <td>{d.categoria}</td>
                    <td>v{d.version || 1}</td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={async () => {
                          await api.desactivarDocumento(d.id);
                          cargarTodo();
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <form className="card" onSubmit={subirManual}>
            <div className="card-title" style={{ marginBottom: 10 }}>Cargar manual (.txt / .md)</div>
            {msgDoc && <div className="alert-ok">{msgDoc}</div>}
            <div className="field">
              <label>Importar desde archivo</label>
              <input type="file" accept=".txt,.md" onChange={leerArchivoTexto} />
            </div>
            <div className="field"><label>Título</label><input className="input" required value={docTitulo} onChange={(e) => setDocTitulo(e.target.value)} /></div>
            <div className="field"><label>Categoría</label><input className="input" value={docCategoria} onChange={(e) => setDocCategoria(e.target.value)} /></div>
            <div className="field"><label>Contenido</label><textarea className="textarea" rows={5} required value={docContenido} onChange={(e) => setDocContenido(e.target.value)} /></div>
            <button type="submit" className="btn btn-primary btn-sm"><Upload size={13} /> Guardar manual</button>
          </form>
        </div>
      )}
    </div>
  );
}
