'use client';

import classes from './FlujoEtapas.module.css';

export interface PasoFlujo { nombre: string; resp?: string; estado: 'ok' | 'pend' | 'espera'; pendientes?: number; rojo?: boolean; detalle?: string }

/** Flujo de etapas: cada casilla muestra cuántas acciones están pendientes (✓ si no hay, — si aún no llega). */
export function FlujoEtapas({ pasos, actual, onPick, etiqueta }: { pasos: PasoFlujo[]; actual?: number; onPick?: (i: number) => void; etiqueta: string }) {
  return (
    <div className={classes.flujo} role="list" aria-label={etiqueta}>
      {pasos.map((p, i) => {
        const marca = p.estado === 'ok' ? '✓' : p.estado === 'pend' ? (p.pendientes ? `${p.pendientes} pendiente${p.pendientes > 1 ? 's' : ''}` : 'En curso') : '—';
        const cuerpo = (
          <>
            <b>{i + 1}. {p.nombre}</b>
            {((p.resp && p.resp !== '—') || p.detalle) && <small>{p.detalle ?? p.resp}</small>}
            <em>{marca}</em>
          </>
        );
        const props = { className: classes.paso, 'data-e': p.estado, 'data-actual': actual === i + 1 || undefined, 'data-rojo': p.rojo || undefined, role: 'listitem', title: p.resp ? `Responsable: ${p.resp}` : undefined };
        return onPick ? <button key={i} type="button" {...props} onClick={() => onPick(i)}>{cuerpo}</button> : <div key={i} {...props}>{cuerpo}</div>;
      })}
    </div>
  );
}
