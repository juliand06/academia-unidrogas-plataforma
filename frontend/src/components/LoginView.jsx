import React, { useState } from 'react';
import { ShieldCheck, BookOpen, CheckCircle2, LogIn } from 'lucide-react';
import { api } from '../services/api';
import { Button, Field } from './ui';

export default function LoginView({ onLogin }) {
  const [correo, setCorreo] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setCargando(true);
    try {
      const res = await api.login({ correo, password });
      if (res.ok && res.usuario) {
        onLogin(res.usuario);
      }
    } catch (err) {
      setError(err.message || 'No se pudo iniciar sesión.');
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="login-split">
      <section className="login-hero" aria-label="Bienvenida Academia Unidrogas">
        <div>
          <div className="login-hero__badge">
            <ShieldCheck size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>Academia Unidrogas · Formación en Salud</span>
          </div>
          <h1>Formación clínica clara y trazable para cada punto de venta.</h1>
          <p>
            Produce cápsulas formativas respaldadas por manuales vigentes, con revisión profesional
            antes de llegar a los equipos de farmacia.
          </p>
          <ul className="login-hero__list">
            <li>
              <BookOpen size={17} strokeWidth={1.75} aria-hidden="true" />
              <span>Guiones respaldados en protocolos oficiales versionados.</span>
            </li>
            <li>
              <CheckCircle2 size={17} strokeWidth={1.75} aria-hidden="true" />
              <span>Flujo obligatorio de aprobación clínica y editorial.</span>
            </li>
          </ul>
        </div>
        <div style={{ fontSize: 12.5, opacity: 0.78 }}>
          Unidrogas · Plataforma interna de formación audiovisual
        </div>
      </section>

      <section className="login-panel">
        <div className="login-box">
          <h2>Iniciar sesión</h2>
          <p className="login-box__sub">Accede con tu cuenta corporativa para continuar.</p>

          {error && (
            <div className="alert alert--error" role="alert">
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <Field label="Correo corporativo" htmlFor="loginCorreo">
              <input
                id="loginCorreo"
                type="email"
                autoComplete="username"
                placeholder="nombre@unidrogas.com"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                required
              />
            </Field>

            <Field label="Contraseña" htmlFor="loginPassword">
              <input
                id="loginPassword"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </Field>

            <Button type="submit" variant="primary" size="lg" icon={LogIn} loading={cargando}>
              {cargando ? 'Verificando...' : 'Ingresar al portal'}
            </Button>
          </form>
        </div>
      </section>
    </div>
  );
}
