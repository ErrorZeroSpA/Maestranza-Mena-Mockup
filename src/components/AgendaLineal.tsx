'use client';

import { ReactNode } from 'react';
import { horaTxt } from '@/lib/procesos';
import classes from './AgendaLineal.module.css';

export type TonoItem = 'working' | 'plan' | 'done' | 'blocked' | 'conflict';
export interface ItemAgenda { id: string; texto: string; h0: number; h1: number; tono: TonoItem; titulo?: string; onClick?: () => void }
export interface FilaAgenda { id: string; titulo: string; sub?: string; aviso?: { texto: string; tono: 'warn' | 'crit' }; grupo?: string; items: ItemAgenda[]; extra?: ReactNode }

const PX_HORA = 70;
const LEYENDA: [TonoItem, string][] = [['working', 'Ocupado (en curso)'], ['plan', 'Reservado (planificado)'], ['done', 'Terminado'], ['blocked', 'Bloqueado'], ['conflict', 'Conflicto']];
const COLOR: Record<TonoItem, string> = { working: 'var(--mm-area-estructura)', plan: 'var(--mm-ink-4)', done: 'var(--mm-ok)', blocked: 'var(--mm-crit)', conflict: 'var(--mm-crit)' };

/** Horas reservadas sin contar el solapamiento. */
export function horasOcupadas(items: { h0: number; h1: number }[]) {
  const o = [...items].sort((a, b) => a.h0 - b.h0);
  let total = 0, fin = -1;
  for (const i of o) {
    const ini = Math.max(i.h0, fin);
    if (i.h1 > ini) total += i.h1 - ini;
    fin = Math.max(fin, i.h1);
  }
  return Math.round(total * 10) / 10;
}

/** Línea de tiempo del día: una fila por recurso (persona o equipo), 70 px por hora de jornada. */
export function AgendaLineal({ filas, cap, vacio, etiqueta }: { filas: FilaAgenda[]; cap: number; vacio?: string; etiqueta: string }) {
  const ancho = Math.max(1, cap) * PX_HORA;
  const horas = Array.from({ length: Math.floor(cap) + 1 }, (_, i) => i);
  const gruposVistos = new Set<string>();
  return (
    <>
      <div className={classes.leyenda}>
        {LEYENDA.map(([t, l]) => <span key={t}><i style={{ ['--c' as string]: COLOR[t] }} />{l}</span>)}
        <span>La jornada se muestra sin colación: 08:00 es el inicio del día.</span>
      </div>
      <div className={classes.wrap} style={{ ['--w' as string]: `${ancho}px`, ['--h' as string]: Math.max(1, cap) }}>
        <div className={classes.head}>
          <div className={classes.corner}>{etiqueta}</div>
          <div className={classes.ejeH}>{horas.map((h) => <span key={h} style={{ left: h * PX_HORA }}>{horaTxt(h)}</span>)}</div>
        </div>
        {cap === 0 && <p className={classes.vacio}>Día sin jornada (feriado o fin de semana).</p>}
        {cap > 0 && filas.length === 0 && <p className={classes.vacio}>{vacio ?? 'Sin resultados.'}</p>}
        {cap > 0 && filas.map((f) => {
          const nuevoGrupo = f.grupo && !gruposVistos.has(f.grupo);
          if (f.grupo) gruposVistos.add(f.grupo);
          // las reservas que se cruzan se apilan en carriles para que ninguna quede tapada
          const fin: number[] = [];
          const carril = [...f.items].sort((a, b) => a.h0 - b.h0).map((i) => {
            let c = fin.findIndex((x) => x <= i.h0);
            if (c < 0) c = fin.length;
            fin[c] = i.h1;
            return [i.id, c] as const;
          });
          const carriles = new Map(carril);
          const alto = 48 + Math.max(0, fin.length - 1) * 36;
          return (
            <div key={f.id} style={{ display: 'contents' }}>
              {nuevoGrupo && <div className={classes.grupo}>{f.grupo}</div>}
              <div className={classes.fila} style={{ minHeight: alto }}>
                <div className={classes.lbl}>
                  <b>{f.titulo}{f.extra}</b>
                  {f.aviso ? <small data-t={f.aviso.tono}>{f.aviso.texto}</small> : f.sub && <small>{f.sub}</small>}
                </div>
                <div className={classes.track}>
                  {f.items.map((i) => (
                    <button key={i.id} className={classes.item} data-t={i.tono} title={i.titulo ?? i.texto} onClick={i.onClick} disabled={!i.onClick}
                      style={{ top: 8 + (carriles.get(i.id) ?? 0) * 36, left: Math.max(0, i.h0) * PX_HORA, width: Math.max(8, (Math.min(cap, i.h1) - Math.max(0, i.h0)) * PX_HORA - 2) }}>
                      {i.texto}<small>{horaTxt(i.h0)}–{horaTxt(i.h1)}</small>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
