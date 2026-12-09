// ============================================================================
// frontend/src/components/ui/index.jsx
// Componentes reutilizables del sistema de diseño Academia Unidrogas.
// ============================================================================

import React, { useEffect } from 'react';
import { Loader2, X, Check } from 'lucide-react';

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon: Icon,
  children,
  className = '',
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      className={`ui-btn ui-btn--${variant} ui-btn--${size} ${className}`.trim()}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <Loader2 size={16} strokeWidth={1.75} className="spin" aria-hidden="true" />
      ) : Icon ? (
        <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
      ) : null}
      <span>{children}</span>
    </button>
  );
}

export function Card({ title, subtitle, actions, children, className = '', bodyClassName = '' }) {
  return (
    <section className={`ui-card ${className}`.trim()}>
      {(title || actions) && (
        <header className="ui-card__head">
          <div>
            {title && <h2 className="ui-card__title">{title}</h2>}
            {subtitle && <p className="ui-card__sub">{subtitle}</p>}
          </div>
          {actions && <div className="ui-card__actions">{actions}</div>}
        </header>
      )}
      <div className={`ui-card__body ${bodyClassName}`.trim()}>{children}</div>
    </section>
  );
}

export function Badge({ tone = 'neutral', icon: Icon, children, className = '' }) {
  return (
    <span className={`ui-badge ui-badge--${tone} ${className}`.trim()}>
      {Icon ? <Icon size={13} strokeWidth={2} aria-hidden="true" /> : <span className="ui-badge__dot" aria-hidden="true" />}
      <span>{children}</span>
    </span>
  );
}

export function Field({ label, htmlFor, hint, error, children }) {
  return (
    <div className="ui-field">
      {label && (
        <label htmlFor={htmlFor} className="ui-field__label">
          <span>{label}</span>
          {hint && <span className="ui-field__hint">{hint}</span>}
        </label>
      )}
      {children}
      {error && (
        <div className="ui-field__error" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}

export function Stepper({ steps = [], currentStep = 1 }) {
  return (
    <ol className="ui-stepper" aria-label="Pasos de creación">
      {steps.map((step, idx) => {
        const num = idx + 1;
        const done = num < currentStep;
        const active = num === currentStep;
        return (
          <li
            key={step.title}
            className={`ui-stepper__item ${done ? 'is-done' : ''} ${active ? 'is-active' : ''}`.trim()}
            aria-current={active ? 'step' : undefined}
          >
            <span className="ui-stepper__num" aria-hidden="true">
              {done ? <Check size={14} strokeWidth={2.25} /> : num}
            </span>
            <div className="ui-stepper__text">
              <div className="ui-stepper__title">{step.title}</div>
              {step.desc && <div className="ui-stepper__desc">{step.desc}</div>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function KpiCard({ label, value, meta, icon: Icon, tone = 'brand' }) {
  return (
    <article className={`ui-kpi ui-kpi--${tone}`}>
      <div className="ui-kpi__top">
        <span className="ui-kpi__label">{label}</span>
        {Icon && (
          <span className="ui-kpi__icon" aria-hidden="true">
            <Icon size={18} strokeWidth={1.75} />
          </span>
        )}
      </div>
      <div className="ui-kpi__value">{value}</div>
      {meta && <div className="ui-kpi__meta">{meta}</div>}
    </article>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="ui-empty">
      {Icon && (
        <div className="ui-empty__icon" aria-hidden="true">
          <Icon size={24} strokeWidth={1.75} />
        </div>
      )}
      <h3 className="ui-empty__title">{title}</h3>
      {description && <p className="ui-empty__desc">{description}</p>}
      {action && <div className="ui-empty__action">{action}</div>}
    </div>
  );
}

export function Skeleton({ lines = 3, height = 16 }) {
  return (
    <div className="ui-skeleton-group" aria-busy="true" aria-label="Cargando contenido">
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className="ui-skeleton"
          style={{ height, width: idx === lines - 1 ? '68%' : '100%' }}
        />
      ))}
    </div>
  );
}

export function Drawer({ open, onClose, title, subtitle, children }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="ui-drawer-backdrop" onClick={onClose} role="presentation">
      <div
        className="ui-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="ui-drawer__head">
          <div>
            <h2 className="ui-drawer__title">{title}</h2>
            {subtitle && <p className="ui-drawer__sub">{subtitle}</p>}
          </div>
          <button type="button" className="ui-icon-btn" aria-label="Cerrar panel" onClick={onClose}>
            <X size={18} strokeWidth={1.75} />
          </button>
        </header>
        <div className="ui-drawer__body">{children}</div>
      </div>
    </div>
  );
}

export function Toast({ mensaje, onCerrar }) {
  useEffect(() => {
    if (!mensaje) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mensaje, onCerrar]);

  if (!mensaje) return null;

  return (
    <div className="ui-toast" role="status" aria-live="polite">
      <span>{mensaje}</span>
      <button type="button" className="ui-toast__close" aria-label="Cerrar notificación" onClick={onCerrar}>
        <X size={16} strokeWidth={1.75} />
      </button>
    </div>
  );
}
