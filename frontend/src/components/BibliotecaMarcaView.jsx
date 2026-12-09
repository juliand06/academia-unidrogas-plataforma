import React, { useEffect, useState } from 'react';
import { Upload, X } from 'lucide-react';
import { api } from '../services/api';

export default function BibliotecaMarcaView() {
  const [recursos, setRecursos] = useState([]);
  const [mostrarModal, setMostrarModal] = useState(false);
  const [nombre, setNombre] = useState('');
  const [tipo, setTipo] = useState('apoyo');
  const [subtitulo, setSubtitulo] = useState('');
  const [archivo, setArchivo] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  async function cargar() {
    try {
      const res = await api.listarMarca();
      setRecursos(res.recursos || []);
    } catch (err) {
      setError(err.message);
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

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Biblioteca de marca</h1>
          <p>Recursos originales del manual de marca. El sistema los usa tal cual: la IA nunca los redibuja.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setMostrarModal(true)}>
          <Upload size={14} /> Subir recurso
        </button>
      </div>

      <div className="info-banner">
        Los logos se cargan en PNG transparente, las cortinillas en MP4/MOV (16:9 y 9:16), las fuentes en OTF/TTF y las tomas de apoyo en MP4 para usarlas en el guion con <code>[APOYO: archivo.mp4]</code>.
      </div>

      {error && <div className="alert-err">{error}</div>}

      <div className="brand-grid">
        {recursos.map((r) => (
          <div className="brand-card" key={r.id}>
            <div
              className="brand-preview"
              style={{ background: r.color_fondo || '#f1f5f9', color: r.color_texto || '#0f172a' }}
            >
              {r.etiqueta_preview}
            </div>
            <div className="brand-card-body">
              <div className="brand-card-name">{r.nombre}</div>
              <div className="brand-card-sub">{r.subtitulo}</div>
              <span className={`brand-card-tag ${r.bloqueado ? '' : 'editable'}`}>
                {r.estado_uso}
              </span>
            </div>
          </div>
        ))}
      </div>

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
              <div className="card-title" style={{ margin: 0 }}>Subir recurso de marca</div>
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
              <label>Nombre de archivo para usar en etiquetas</label>
              <input className="input" value={archivo} onChange={(e) => setArchivo(e.target.value)} placeholder="Ej: mostrador_03.mp4" />
            </div>

            <div className="field">
              <label>Descripción corta</label>
              <input className="input" value={subtitulo} onChange={(e) => setSubtitulo(e.target.value)} placeholder="Ej: MP4 16:9 · Atención en droguería" />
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
