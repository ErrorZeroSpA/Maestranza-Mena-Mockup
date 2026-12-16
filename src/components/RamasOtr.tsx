'use client';

import Link from 'next/link';
import { ESTADO_LABEL, estadoDe, procStore, ramas } from '@/lib/procesos';
import classes from './RamasOtr.module.css';

/** Seguimiento por ramas: cuánto va atrasado o adelantado cada frente de la OTR. */
export function RamasOtr({ otrId }: { otrId: string }) {
  const procs = procStore.use().filter((p) => p.otrId === otrId);
  if (!procs.length) return <p className={classes.vacio}>Esta OTR aún no tiene procesos programados.</p>;
  return (
    <ul className={classes.lista}>
      {ramas(procs).map((r) => {
        const tono = !r.actual ? 'ok' : r.desfase < 0 ? 'crit' : r.desfase > 0 ? 'info' : 'ok';
        const texto = !r.actual ? 'Terminada' : r.desfase === 0 ? 'En plazo' : `${Math.abs(r.desfase)} h ${r.desfase < 0 ? 'de atraso' : 'de adelanto'}`;
        return (
          <li key={r.id} data-t={tono}>
            <div className={classes.cab}>
              <b>{r.desde === r.hasta ? r.desde : `${r.desde} a ${r.hasta}`}</b>
              <span>{texto}</span>
            </div>
            <div className={classes.barra} role="img" aria-label={`Avance ${r.avance}%, ${texto}`}><i style={{ width: `${r.avance}%` }} /></div>
            {r.actual && <Link href={`/gantt?proc=${r.actual.id}`}>{r.actual.nombre} · {r.actual.pct}% · {ESTADO_LABEL[estadoDe(r.actual)]}</Link>}
          </li>
        );
      })}
    </ul>
  );
}
