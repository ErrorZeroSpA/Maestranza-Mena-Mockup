import { HOY } from './data';
import { Proceso, W_AHORA, estadoDe, fechaDe, procStore, sucesores, wFin } from './procesos';

/* Inserción de una urgencia (P0) sobre el Gantt real, calculada en una copia: no toca el plan hasta autorizar. */
export interface Cambio { p: Proceso; w0: number; nuevoW0: number; fin: number; nuevoFin: number; causa: 'taller' | 'dependencia' }
export interface OtrAfectada { otrId: string; otr: number; finAntes: string; finDespues: string; dias: number }
export interface Simulacion { inicio: number; fin: number; finIso: string; cambios: Cambio[]; otrs: OtrAfectada[]; sinAvance: number }

const diff = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);

/**
 * La urgencia ocupa el taller desde ahora durante `horas` hábiles. Lo que ya está en curso no se interrumpe; lo que
 * aún no parte y cae en esa ventana se corre al término de la urgencia, y se arrastra a sus sucesores si quedan antes
 * de que termine su predecesor.
 */
export function simular(taller: string, horas: number, todos: Proceso[] = procStore.get()): Simulacion {
  const inicio = W_AHORA;
  const enCurso = todos.filter((p) => p.taller === taller && p.pct > 0 && p.pct < 100 && wFin(p) > inicio);
  const fin = Math.max(inicio + horas, ...enCurso.map(wFin));
  const nuevo = new Map<string, number>();
  const w0 = (p: Proceso) => nuevo.get(p.id) ?? p.w0;
  const empujar = (p: Proceso, destino: number) => {
    if (destino <= w0(p)) return;
    nuevo.set(p.id, destino);
    for (const s of sucesores(p, todos)) if (s.pct === 0 && w0(s) < destino + p.dur) empujar(s, destino + p.dur);
  };
  const candidatos = todos.filter((p) => p.taller === taller && p.pct === 0 && estadoDe(p) !== 'done' && p.w0 < fin && wFin(p) > inicio).sort((a, b) => a.w0 - b.w0);
  let cursor = fin;
  for (const p of candidatos) { empujar(p, Math.max(cursor, w0(p))); cursor = w0(p) + p.dur; }
  const cambios: Cambio[] = [...nuevo.entries()].map(([id, nw]) => {
    const p = todos.find((x) => x.id === id)!;
    return { p, w0: p.w0, nuevoW0: nw, fin: wFin(p), nuevoFin: nw + p.dur, causa: p.taller === taller ? 'taller' : 'dependencia' } as Cambio;
  }).sort((a, b) => a.p.otr - b.p.otr || a.w0 - b.w0);

  const otrs: OtrAfectada[] = [];
  for (const otrId of new Set(cambios.map((c) => c.p.otrId))) {
    const ps = todos.filter((p) => p.otrId === otrId);
    const antes = Math.max(...ps.map(wFin));
    const despues = Math.max(...ps.map((p) => (nuevo.has(p.id) ? nuevo.get(p.id)! + p.dur : wFin(p))));
    const a = fechaDe(antes - 1).iso, d = fechaDe(despues - 1).iso;
    otrs.push({ otrId, otr: ps[0].otr, finAntes: a, finDespues: d, dias: Math.max(0, diff(a, d)) });
  }
  return { inicio, fin, finIso: fechaDe(Math.max(inicio, fin - 1)).iso, cambios, otrs, sinAvance: candidatos.length };
}

/** Publica el plan: aplica los corrimientos calculados a los procesos reales. */
export function aplicar(sim: Simulacion) {
  sim.cambios.forEach((c) => procStore.update(c.p.id, { w0: c.nuevoW0 }));
}
export const hoyIso = HOY;
