import React, { useState, useEffect, useCallback } from 'react';
import { Plus, BookOpen, Archive, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import { formatearTiempoRelativo, formatearFechaBogota } from '../utils/format';
import { Button, Card, Badge, Field, Drawer, EmptyState, Skeleton } from './ui';

export default function BibliotecaView({ usuario, onActualizado, onNotificar }) {
  const [busqueda, setBusqueda] = useState('');
  const [categoriaActiva, setCategoriaActiva] = useState('Todas');
  const [pagina, setPagina] = useState(1);
  const [documentos, setDocumentos] = useState([]);
  const [total, setTotal] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [titulo, setTitulo] = useState('');
  const [categoria, setCategoria] = useState('Protocolos Clínicos');
  const [contenido, setContenido] = useState('');
  const [guardando, setGuardando] = useState(false);

  const puedeArchivar = usuario?.rol_sistema === 'admin' || usuario?.rol_sistema === 'revisor';

  const cargar = useCallback(async (q, p) => {
    setCargando(true);
    setError('');
    try {
      const res = await api.listarDocumentos({ busqueda: q, pagina: p, limite: 20 });
      setDocumentos(res.documentos || []);
      setTotal(res.total || 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => cargar(busqueda, pagina), 300);
    return () => clearTimeout(t);
  }, [busqueda, pagina, cargar]);

  const categorias = ['Todas', ...Array.from(new Set(documentos.map((d) => d.categoria)))];
  const visibles =
    categoriaActiva === 'Todas'
      ? documentos
      : documentos.filter((d) => d.categoria === categoriaActiva);

  async function handleGuardar(e) {
    e.preventDefault();
    setGuardando(true);
    setError('');
    try {
      await api.cargarDocumento({ titulo, categoria, contenido });
      setTitulo('');
      setContenido('');
      setDrawerOpen(false);
      onNotificar('Manual guardado en la biblioteca.');
      await cargar(busqueda, 1);
      await onActualizado();
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  }

  async function handleArchivar(id) {
    try {
      await api.desactivarDocumento(id);
      onNotificar('Manual archivado correctamente.');
      await cargar(busqueda, pagina);
      await onActualizado();
    } catch (err) {
      setError(err.message);
    }
  }

  const totalPaginas = Math.max(1, Math.ceil(total / 20));

  return (
    <>
      <Card
        title={`Manuales y protocolos vigentes (${total})`}
        subtitle="Fuentes oficiales consultadas al generar guiones formativos."
        bodyClassName="ui-card__body--flush"
        actions={
          <>
            <input
              type="search"
              aria-label="Buscar manuales"
              placeholder="Buscar manual..."
              style={{ width: 220, padding: '7px 11px', fontSize: 13 }}
              value={busqueda}
              onChange={(e) => {
                setPagina(1);
                setBusqueda(e.target.value);
              }}
            />
            <Button variant="primary" size="sm" icon={Plus} onClick={() => setDrawerOpen(true)}>
              Agregar manual
            </Button>
          </>
        }
      >
        <div className="chip-filters" role="group" aria-label="Filtrar por categoría">
          {categorias.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`chip-btn ${categoriaActiva === cat ? 'is-active' : ''}`}
              onClick={() => setCategoriaActiva(cat)}
            >
              {cat}
            </button>
          ))}
        </div>

        {error && (
          <div style={{ padding: '16px 20px 0' }}>
            <div className="alert alert--error" role="alert">
              <span>{error}</span>
              <Button variant="ghost" size="sm" icon={RefreshCw} onClick={() => cargar(busqueda, pagina)}>
                Reintentar
              </Button>
            </div>
          </div>
        )}

        {cargando ? (
          <div style={{ padding: 20 }}>
            <Skeleton lines={4} height={20} />
          </div>
        ) : visibles.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="Sin manuales coincidentes"
            description="Prueba con otro filtro o agrega un nuevo protocolo oficial."
            action={
              <Button variant="primary" size="sm" icon={Plus} onClick={() => setDrawerOpen(true)}>
                Agregar manual
              </Button>
            }
          />
        ) : (
          <div className="table-wrap">
            <table>
              <caption className="sr-only">Manuales y protocolos vigentes</caption>
              <thead>
                <tr>
                  <th>Documento</th>
                  <th>Categoría</th>
                  <th>Versión</th>
                  <th>Estado</th>
                  <th>Actualizado</th>
                  {puedeArchivar && <th>Acción</th>}
                </tr>
              </thead>
              <tbody>
                {visibles.map((d) => (
                  <tr key={d.id}>
                    <td className="cell-truncate" title={d.titulo}>
                      <strong>{d.titulo}</strong>
                    </td>
                    <td><Badge tone="brand">{d.categoria}</Badge></td>
                    <td><Badge tone="neutral">v{d.version}</Badge></td>
                    <td><Badge tone="success">Vigente</Badge></td>
                    <td title={formatearFechaBogota(d.creado_en)}>
                      {formatearTiempoRelativo(d.creado_en)}
                    </td>
                    {puedeArchivar && (
                      <td>
                        <Button variant="ghost" size="sm" icon={Archive} onClick={() => handleArchivar(d.id)}>
                          Archivar
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPaginas > 1 && (
          <div className="pagination">
            <Button variant="secondary" size="sm" disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)}>
              Anterior
            </Button>
            <span className="ui-field__hint">Página {pagina} de {totalPaginas}</span>
            <Button variant="secondary" size="sm" disabled={pagina >= totalPaginas} onClick={() => setPagina((p) => p + 1)}>
              Siguiente
            </Button>
          </div>
        )}
      </Card>

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Agregar manual o protocolo"
        subtitle="Si el título ya existe, se creará una nueva versión manteniendo trazabilidad."
      >
        <form onSubmit={handleGuardar}>
          <Field label="Cargar desde archivo (.txt o .md)" htmlFor="docArchivo" hint="Opcional">
            <input
              id="docArchivo"
              type="file"
              accept=".txt,.md,text/plain,text/markdown"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const texto = await file.text();
                setContenido(texto);
                if (!titulo.trim()) {
                  setTitulo(file.name.replace(/\.(txt|md)$/i, '').replace(/[-_]+/g, ' '));
                }
                onNotificar(`Archivo "${file.name}" cargado en el formulario.`);
              }}
            />
          </Field>
          <Field label="Nombre del documento" htmlFor="docTitulo">
            <input
              id="docTitulo"
              type="text"
              placeholder="Ej. Política de devoluciones en punto de venta"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              required
              minLength={3}
            />
          </Field>
          <Field label="Área / Categoría" htmlFor="docCategoria">
            <input
              id="docCategoria"
              type="text"
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              required
            />
          </Field>
          <Field label="Contenido oficial" htmlFor="docContenido" hint="Mínimo 25 caracteres">
            <textarea
              id="docContenido"
              style={{ minHeight: 180 }}
              placeholder="Pega aquí el texto oficial del manual o protocolo..."
              value={contenido}
              onChange={(e) => setContenido(e.target.value)}
              required
              minLength={25}
            />
          </Field>
          <Button type="submit" variant="primary" size="lg" loading={guardando}>
            Guardar en biblioteca
          </Button>
        </form>
      </Drawer>
    </>
  );
}
