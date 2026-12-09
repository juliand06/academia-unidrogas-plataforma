import React, { useState } from 'react';
import { UserPlus, UserX, Users } from 'lucide-react';
import { api } from '../services/api';
import { obtenerIniciales } from '../utils/format';
import { Button, Card, Badge, Field, Drawer, EmptyState } from './ui';

export default function EquipoView({ usuarios, usuarioActual, onActualizado, onNotificar }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [nombre, setNombre] = useState('');
  const [correo, setCorreo] = useState('');
  const [password, setPassword] = useState('');
  const [rol, setRol] = useState('Productor de Contenidos');
  const [rolSistema, setRolSistema] = useState('productor');
  const [area, setArea] = useState('Academia Unidrogas');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const esAdmin = usuarioActual?.rol_sistema === 'admin';
  const maxVideos = Math.max(1, ...usuarios.map((u) => u.total_videos || 0));
  const maxAcciones = Math.max(1, ...usuarios.map((u) => u.total_acciones || 0));

  async function handleCrearUsuario(e) {
    e.preventDefault();
    setError('');
    setGuardando(true);
    try {
      await api.crearUsuario({
        nombre,
        correo,
        password,
        rol,
        rol_sistema: rolSistema,
        area,
      });
      setNombre('');
      setCorreo('');
      setPassword('');
      setDrawerOpen(false);
      onNotificar('Integrante registrado en el equipo.');
      await onActualizado();
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  }

  async function handleDesactivar(id) {
    setError('');
    try {
      await api.desactivarUsuario(id);
      onNotificar('Cuenta desactivada correctamente.');
      await onActualizado();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      {error && (
        <div className="alert alert--error" role="alert">
          <span>{error}</span>
        </div>
      )}

      <Card
        title={`Ranking y avances del equipo (${usuarios.length})`}
        subtitle="Comparativa de cápsulas producidas, manuales aportados y actividad."
        bodyClassName="ui-card__body--flush"
        actions={
          esAdmin && (
            <Button variant="primary" size="sm" icon={UserPlus} onClick={() => setDrawerOpen(true)}>
              Nuevo integrante
            </Button>
          )
        }
      >
        {usuarios.length === 0 ? (
          <EmptyState icon={Users} title="Sin integrantes" description="Aún no hay cuentas activas." />
        ) : (
          <div className="table-wrap">
            <table>
              <caption className="sr-only">Ranking y actividad de integrantes</caption>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Integrante</th>
                  <th>Perfil</th>
                  <th>Videos</th>
                  <th>Manuales</th>
                  <th>Actividad</th>
                  {esAdmin && <th>Gestión</th>}
                </tr>
              </thead>
              <tbody>
                {usuarios.map((u, idx) => (
                  <tr key={u.id}>
                    <td><span className="rank-badge">{idx + 1}</span></td>
                    <td>
                      <div className="team-person">
                        <div className={`avatar ${idx === 0 ? 'avatar--green' : ''}`} aria-hidden="true">
                          {obtenerIniciales(u.nombre)}
                        </div>
                        <div>
                          <strong>{u.nombre}</strong>
                          <div className="ui-field__hint">{u.correo}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div>{u.rol}</div>
                      <Badge tone={u.rol_sistema === 'admin' ? 'brand' : u.rol_sistema === 'revisor' ? 'success' : 'neutral'}>
                        {u.rol_sistema}
                      </Badge>
                    </td>
                    <td>
                      <strong>{u.total_videos}</strong>
                      <div className="mini-bar" aria-hidden="true">
                        <div className="mini-bar__fill" style={{ width: `${Math.round(((u.total_videos || 0) / maxVideos) * 100)}%` }} />
                      </div>
                    </td>
                    <td>{u.total_documentos_rag}</td>
                    <td>
                      <strong>{u.total_acciones}</strong>
                      <div className="mini-bar" aria-hidden="true">
                        <div className="mini-bar__fill bar-fill--green" style={{ width: `${Math.round(((u.total_acciones || 0) / maxAcciones) * 100)}%` }} />
                      </div>
                    </td>
                    {esAdmin && (
                      <td>
                        {u.id !== usuarioActual.id && u.activo === 1 ? (
                          <Button variant="ghost" size="sm" icon={UserX} onClick={() => handleDesactivar(u.id)}>
                            Desactivar
                          </Button>
                        ) : (
                          <span className="ui-field__hint">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Registrar integrante"
        subtitle="Asigna el perfil de acceso (productor, revisor clínico o administrador)."
      >
        <form onSubmit={handleCrearUsuario}>
          <Field label="Nombre completo" htmlFor="usrNombre">
            <input id="usrNombre" type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
          </Field>
          <Field label="Correo corporativo" htmlFor="usrCorreo">
            <input id="usrCorreo" type="email" value={correo} onChange={(e) => setCorreo(e.target.value)} required />
          </Field>
          <Field label="Contraseña inicial" htmlFor="usrPass" hint="Mínimo 8 caracteres">
            <input id="usrPass" type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
          </Field>
          <Field label="Perfil de acceso" htmlFor="usrRolSys">
            <select id="usrRolSys" value={rolSistema} onChange={(e) => setRolSistema(e.target.value)}>
              <option value="productor">Productor</option>
              <option value="revisor">Revisor clínico</option>
              <option value="admin">Administrador</option>
            </select>
          </Field>
          <Field label="Cargo" htmlFor="usrRol">
            <input id="usrRol" type="text" value={rol} onChange={(e) => setRol(e.target.value)} required />
          </Field>
          <Field label="Área" htmlFor="usrArea">
            <input id="usrArea" type="text" value={area} onChange={(e) => setArea(e.target.value)} required />
          </Field>
          <Button type="submit" variant="primary" size="lg" loading={guardando}>
            Crear cuenta
          </Button>
        </form>
      </Drawer>
    </>
  );
}
