'use client';

import { Logo } from './Logo';
import { RUTA } from '@/lib/mock';
import classes from './LoginShowcase.module.css';

/** Panel izquierdo del login: marca y ruta de planta. */
export function LoginShowcase() {
  return (
    <aside className={classes.side}>
      <header className={classes.brand} style={{ ['--i' as string]: 0 }}>
        <Logo size={40} />
        <span><b>Maestranza Mena</b><small>Ingeniería y fabricación · Hijuelas, Chile</small></span>
      </header>

      <div className={classes.hero} style={{ ['--i' as string]: 1 }}>
        <h2>Sistema de Gestión de Operaciones</h2>
        <p>Órdenes de trabajo, planta, bodega, calidad y comercial de Maestranza Mena.</p>
      </div>

      {/* Ruta animada: una OTR recorre las estaciones del taller */}
      <div className={classes.route} style={{ ['--i' as string]: 2 }} aria-hidden>
        <div className={classes.track}>
          {RUTA.map((r, i) => (<i key={r} style={{ ['--d' as string]: `${i * 0.9}s` }} />))}
          <span className={classes.plate}><s>OTR</s> 4261</span>
        </div>
        <ol>{RUTA.map((r) => <li key={r}>{r}</li>)}</ol>
      </div>

    </aside>
  );
}
