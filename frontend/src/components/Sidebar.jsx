import React from 'react';
import {
  Clapperboard,
  ClipboardCheck,
  BookOpen,
  Users,
  BarChart3,
  LogOut,
} from 'lucide-react';
import { obtenerIniciales } from '../utils/format';

export default function Sidebar({
  vistaActiva,
  onCambiarVista,
  usuario,
  onLogout,
  conteos,
  mobileOpen,
  onCloseMobile,
}) {
  const esRevisorOAdmin = usuario?.rol_sistema === 'admin' || usuario?.rol_sistema === 'revisor';

  const items = [
    { id: 'produccion', label: 'Crear video', icon: Clapperboard },
    ...(esRevisorOAdmin
      ? [{ id: 'revision', label: 'Pendientes de aprobación', icon: ClipboardCheck, count: conteos.enRevision }]
      : []),
    { id: 'biblioteca', label: 'Biblioteca de manuales', icon: BookOpen, count: conteos.documentos },
    { id: 'equipo', label: 'Equipo y avances', icon: Users, count: conteos.usuarios },
    { id: 'publicados', label: 'Videos y métricas', icon: BarChart3, count: conteos.videos },
  ];

  function seleccionar(id) {
    onCambiarVista(id);
    onCloseMobile();
  }

  return (
    <>
      <div
        className={`sidebar-backdrop ${mobileOpen ? 'is-open' : ''}`}
        onClick={onCloseMobile}
        role="presentation"
      />
      <aside className={`sidebar ${mobileOpen ? 'is-mobile-open' : ''}`} aria-label="Menú principal">
        <div>
          <div className="sidebar__brand">
            <div className="sidebar__logo" aria-hidden="true">AU</div>
            <div className="sidebar__brand-text">
              <div className="sidebar__title">Academia Unidrogas</div>
              <div className="sidebar__sub">Portal de Formación</div>
            </div>
          </div>

          <div className="sidebar__nav-label">Navegación</div>
          <nav className="sidebar__nav">
            {items.map((item) => {
              const Icon = item.icon;
              const activo = vistaActiva === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  className={`sidebar__item ${activo ? 'is-active' : ''}`}
                  aria-current={activo ? 'page' : undefined}
                  onClick={() => seleccionar(item.id)}
                >
                  <span className="sidebar__item-left">
                    <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                    <span className="sidebar__item-text">{item.label}</span>
                  </span>
                  {item.count !== undefined && <span className="sidebar__pill">{item.count}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="sidebar__footer">
          <div className="sidebar__user">
            <div className="avatar avatar--green" aria-hidden="true">
              {obtenerIniciales(usuario?.nombre)}
            </div>
            <div className="sidebar__user-info">
              <div className="sidebar__user-name" title={usuario?.nombre}>{usuario?.nombre}</div>
              <div className="sidebar__user-role">{usuario?.rol_sistema}</div>
            </div>
            <button
              type="button"
              className="sidebar__logout"
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              onClick={onLogout}
            >
              <LogOut size={16} strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
