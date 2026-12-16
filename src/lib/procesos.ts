import { createStore } from './store';
import { OTRS, type Area } from './mock';
import { HOY, logEvent, uid } from './data';
import { TRAB_SEED, trabStore } from './spec';

/* Procesos con dependencias y calendario laboral (módulo Centro de Procesos, spec V0.12.50).
   El tiempo se mide en «horas hábiles» corridas (W): los días sin jornada no consumen horas. */

/* ---------- Calendario laboral ---------- */
/** Horas ordinarias por día de la semana (dom…sáb): Lun 7 h, Mar–Jue 9 h, Vie 6 h. */
export const HORAS_SEMANA = [0, 7, 9, 9, 9, 6, 0];
export const FERIADOS = ['2026-12-08', '2026-12-25', '2027-01-01'];
export const INICIO_JORNADA = 8; // 08:00

const isoAdd = (iso: string, n: number) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const sumaDias = isoAdd;
export const diaSemana = (iso: string) => new Date(iso + 'T12:00:00Z').getUTCDay();
export const horasDia = (iso: string) => (FERIADOS.includes(iso) ? 0 : HORAS_SEMANA[diaSemana(iso)]);

const BASE = '2026-08-01';
export const CAL: { iso: string; cap: number; w0: number }[] = [];
let acc = 0;
for (let i = 0; i < 520; i++) {
  const iso = isoAdd(BASE, i);
  const cap = horasDia(iso);
  CAL.push({ iso, cap, w0: acc });
  acc += cap;
}
const IDX = new Map(CAL.map((d, i) => [d.iso, i]));
export const idxDia = (iso: string) => IDX.get(iso) ?? 0;

/** Horas hábiles acumuladas hasta (día, hora dentro de la jornada). */
export const wDe = (iso: string, h = 0) => {
  const d = CAL[idxDia(iso)];
  return d.w0 + Math.min(h, d.cap);
};
/** Día y hora de la jornada que corresponde a W. */
export function fechaDe(w: number): { iso: string; h: number } {
  let lo = 0, hi = CAL.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (CAL[mid].w0 <= w) lo = mid; else hi = mid - 1;
  }
  return { iso: CAL[lo].iso, h: Math.max(0, w - CAL[lo].w0) };
}
/** Tramos por día de un intervalo [wa, wb): las barras se parten donde no hay jornada. */
export function tramos(wa: number, wb: number) {
  const out: { iso: string; h0: number; h1: number }[] = [];
  for (let i = idxDia(fechaDe(wa).iso); i < CAL.length && CAL[i].w0 < wb; i++) {
    const d = CAL[i];
    if (d.cap === 0) continue;
    const s = Math.max(wa, d.w0), e = Math.min(wb, d.w0 + d.cap);
    if (e > s) out.push({ iso: d.iso, h0: s - d.w0, h1: e - d.w0 });
  }
  return out;
}
export const horaTxt = (h: number) => {
  const m = Math.round((INICIO_JORNADA + h) * 60);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
/** «Ahora» simulado: hoy a las 10:00. */
export const W_AHORA = wDe(HOY, 2);

/* ---------- Procesos ---------- */
export type Taller = 'Ingeniería' | 'Abastecimiento' | 'Corte' | 'Armado' | 'Soldadura' | 'Mecanizado' | 'Mecánica' | 'Tratamientos' | 'Calidad' | 'Despacho';
export const TALLERES: Taller[] = ['Ingeniería', 'Abastecimiento', 'Corte', 'Armado', 'Soldadura', 'Mecanizado', 'Mecánica', 'Tratamientos', 'Calidad', 'Despacho'];
export type EstadoProc = 'done' | 'working' | 'todo' | 'late' | 'risk' | 'paused' | 'blocked';
export const ESTADO_LABEL: Record<EstadoProc, string> = {
  done: 'Terminado', working: 'Trabajando', todo: 'Sin comenzar', late: 'Atrasado', risk: 'Riesgo de atraso', paused: 'En pausa', blocked: 'Detenido',
};
export type EstadoCalidad = 'Sin revisar' | 'Conforme' | 'Rechazado' | 'Requiere correcciones' | 'Información insuficiente';
export const CALIDAD_SIMBOLO: Record<EstadoCalidad, string> = { 'Sin revisar': '', Conforme: '✓', Rechazado: '×', 'Requiere correcciones': '!', 'Información insuficiente': '?' };
export type ModoCalidad = '◆' | '▰' | '▤';
export const MODO_CALIDAD: Record<ModoCalidad, string> = { '◆': 'Hito de revisión', '▰': 'Control adjunto (bloquea al sucesor)', '▤': 'Control independiente' };

export interface Proceso {
  id: string;
  otrId: string;
  otr: number;
  idx: number;
  codigo: string;
  nombre: string;
  taller: Taller;
  area: Area;
  w0: number; // inicio planificado (horas hábiles)
  dur: number; // duración en horas hábiles
  req: number; // personas requeridas
  preds: string[];
  pct: number; // avance total 0-100
  pctHE: number; // parte del avance confirmada en horas extra
  manual?: { tipo: 'pausa' | 'detenido'; motivo: string };
  material?: 'rojo' | 'amarillo' | 'verde';
  incidencia?: { texto: string; bloquea: boolean };
  calidad?: { modo: ModoCalidad; estado: EstadoCalidad };
  he?: '←' | '→' | '↗';
  personas: string[];
  descripcion: string;
  notas: Nota[];
}
export interface Nota { id: string; texto: string; autor: string; fecha: string }

type Plantilla = [nombre: string, taller: Taller, dur: number, req: number, preds: number[]][];
const PLANTILLAS: Record<Area, Plantilla> = {
  'Fabricación y Estructuras': [
    ['Dimensionado', 'Ingeniería', 8, 1, []],
    ['Compra de materiales', 'Abastecimiento', 10, 0, []],
    ['Corte', 'Corte', 12, 1, [0, 1]],
    ['Habilitado', 'Armado', 10, 1, [2]],
    ['Armado', 'Armado', 24, 2, [3]],
    ['Soldadura', 'Soldadura', 28, 2, [4]],
    ['Granallado y pintura', 'Tratamientos', 14, 1, [5]],
    ['Control ISO', 'Calidad', 4, 1, [6]],
    ['Despacho', 'Despacho', 3, 0, [7]],
  ],
  'Mantenimiento y Reparación': [
    ['Inspección', 'Mecánica', 6, 1, []],
    ['Desarme', 'Mecánica', 10, 2, [0]],
    ['Diagnóstico', 'Ingeniería', 4, 1, [1]],
    ['Repuestos', 'Abastecimiento', 8, 0, [1]],
    ['Reparación', 'Mecánica', 24, 2, [2, 3]],
    ['Pruebas', 'Mecánica', 6, 1, [4]],
    ['Control ISO', 'Calidad', 3, 1, [5]],
    ['Despacho', 'Despacho', 3, 0, [6]],
  ],
  'Mecanizado CNC': [
    ['Programación', 'Ingeniería', 6, 1, []],
    ['Material', 'Abastecimiento', 8, 0, []],
    ['Mecanizado CNC', 'Mecanizado', 20, 1, [0, 1]],
    ['Rectificado', 'Mecanizado', 8, 1, [2]],
    ['Control dimensional', 'Calidad', 4, 1, [3]],
    ['Galvanizado', 'Tratamientos', 10, 1, [4]],
    ['Despacho', 'Despacho', 3, 0, [5]],
  ],
  Ingeniería: [
    ['Levantamiento', 'Ingeniería', 8, 1, []],
    ['Planos', 'Ingeniería', 16, 1, [0]],
    ['Revisión', 'Calidad', 4, 1, [1]],
  ],
  Terminaciones: [
    ['Preparación', 'Tratamientos', 6, 1, []],
    ['Granallado', 'Tratamientos', 10, 1, [0]],
    ['Pintura', 'Tratamientos', 12, 1, [1]],
    ['Control ISO', 'Calidad', 4, 1, [2]],
    ['Despacho', 'Despacho', 3, 0, [3]],
  ],
};
const TALLER_ROL: Record<Taller, string[]> = {
  Ingeniería: ['t6'], Abastecimiento: [], Corte: ['t1', 't3', 't5', 't10'], Armado: ['t3', 't10', 't1', 't5'], Soldadura: ['t1', 't5', 't3', 't10'],
  Mecanizado: ['t4', 't9'], Mecánica: ['t2', 't10'], Tratamientos: ['t7', 't10'], Calidad: ['t8'], Despacho: [],
};

/** Procesos de una OTR: avance repartido en orden, fechas ancladas a «hoy» y duraciones ajustadas al plazo. */
function generar(): Proceso[] {
  const out: Proceso[] = [];
  const vistos = new Set<number>();
  for (const o of OTRS) {
    if (vistos.has(o.otr)) continue;
    vistos.add(o.otr);
    const plan = PLANTILLAS[o.area];
    const ids = plan.map((_, i) => `p${o.otr}_${i}`);
    // 1) avance repartido en el orden de la ruta
    const total = plan.reduce((s, p) => s + p[2], 0);
    let hechas = (Math.min(o.avance, 100) / 100) * total;
    const pct = plan.map((p) => {
      const v = Math.max(0, Math.min(1, hechas / p[2]));
      hechas -= p[2];
      return Math.round(v * 100);
    });
    // 2) cronograma relativo (inicio = 0), con ruta crítica
    const ini: number[] = [], fin: number[] = [];
    plan.forEach((p, i) => { ini[i] = p[4].length ? Math.max(...p[4].map((k) => fin[k])) : 0; fin[i] = ini[i] + p[2]; });
    const critico = Math.max(...fin);
    // 3) escala según el tiempo que queda hasta la entrega
    const restante = Math.max(1, critico * (1 - Math.min(o.avance, 99) / 100));
    const horasHastaFin = Math.max(0, wDe(o.fin) - W_AHORA);
    const escala = Math.max(0.8, Math.min(3, horasHastaFin / restante || 1));
    // 4) punto «ahora»: el mayor avance alcanzado
    const ahora = Math.max(...plan.map((p, i) => (pct[i] > 0 ? ini[i] + (p[2] * pct[i]) / 100 : 0)));
    const desplazo = W_AHORA - ahora * escala;
    plan.forEach(([nombre, taller, dur, req, preds], i) => {
      out.push({
        id: ids[i], otrId: o.id, otr: o.otr, idx: i, codigo: `${o.otr}-${String(i + 1).padStart(2, '0')}`, nombre, taller, area: o.area,
        w0: Math.round((ini[i] * escala + desplazo) * 2) / 2, dur: Math.max(1, Math.round(dur * escala * 2) / 2), req,
        preds: preds.map((k) => ids[k]), pct: pct[i], pctHE: 0, personas: [],
        descripcion: `${nombre} de la OTR ${o.otr} · ${o.titulo}.`, notas: [],
      });
    });
  }
  return out;
}

/** Datos ilustrativos: material, calidad, horas extra, incidencias y personal asignado. */
function sembrar(ps: Proceso[]) {
  const por = new Map(ps.map((p) => [p.id, p]));
  const estadoIni = (p: Proceso) => p.pct;
  for (const p of ps) {
    if (p.taller === 'Abastecimiento') p.material = p.pct >= 100 ? 'verde' : p.pct > 0 ? 'amarillo' : 'rojo';
    else if (p.preds.some((k) => por.get(k)?.taller === 'Abastecimiento')) {
      const compra = por.get(p.preds.find((k) => por.get(k)?.taller === 'Abastecimiento')!)!;
      p.material = compra.pct >= 100 ? 'verde' : compra.pct > 0 ? 'amarillo' : 'rojo';
    }
    if (p.taller === 'Calidad') p.calidad = { modo: '▤', estado: p.pct >= 100 ? 'Conforme' : 'Sin revisar' };
    if (p.nombre === 'Soldadura') p.calidad = { modo: '▰', estado: p.pct >= 100 ? (p.otr % 2 ? 'Conforme' : 'Sin revisar') : 'Sin revisar' };
    if (p.nombre === 'Mecanizado CNC') p.calidad = { modo: '◆', estado: estadoIni(p) >= 100 ? 'Conforme' : 'Sin revisar' };
  }
  const get = (otr: number, nombre: string) => ps.find((p) => p.otr === otr && p.nombre === nombre);
  const sold = get(4122, 'Soldadura'); if (sold) { sold.he = '→'; sold.pctHE = Math.min(sold.pct, 8); }
  const arm = get(4364, 'Habilitado'); if (arm) { arm.he = '↗'; arm.pctHE = Math.min(arm.pct, 10); }
  const corte = get(4376, 'Corte'); if (corte) corte.incidencia = { texto: 'Plancha con laminación. Se espera reposición del proveedor.', bloquea: false };
  const des = get(4403, 'Desarme'); if (des) des.manual = { tipo: 'detenido', motivo: 'Espera autorización del cliente para abrir el cilindro.' };
  const gal = get(4362, 'Granallado y pintura'); if (gal) gal.manual = { tipo: 'pausa', motivo: 'Cabina de pintura en mantención.' };
  const rep = get(3505, 'Reparación'); if (rep) rep.incidencia = { texto: 'Pieza fisurada: requiere aprobación del cambio de alcance.', bloquea: true };

  // Personal: solo a procesos en curso (avance entre 1 y 99), sin repetir personas.
  const usados = new Set<string>();
  for (const p of ps) {
    if (p.pct <= 0 || p.pct >= 100 || p.req === 0) continue;
    const pool = TALLER_ROL[p.taller].filter((t) => !usados.has(t));
    const n = (p.otr + p.idx) % 5 === 0 ? Math.max(0, p.req - 1) : p.req;
    p.personas = pool.slice(0, n);
    p.personas.forEach((t) => usados.add(t));
  }
}

const SEED = generar();
sembrar(SEED);
export const procStore = createStore(SEED);

/* ---------- Reglas ---------- */
export const wFin = (p: Proceso) => p.w0 + p.dur;
export const hhPres = (p: Proceso) => p.req * p.dur;
export const hhTrab = (p: Proceso) => Math.round(((p.req * p.dur * p.pct) / 100) * 10) / 10;
export const hhExtra = (p: Proceso) => Math.round(((p.req * p.dur * p.pctHE) / 100) * 10) / 10;

export function estadoDe(p: Proceso): EstadoProc {
  if (p.pct >= 100) return 'done';
  if (p.manual?.tipo === 'detenido' || p.incidencia?.bloquea || p.calidad?.estado === 'Rechazado') return 'blocked';
  if (p.manual?.tipo === 'pausa') return 'paused';
  if (p.pct <= 0) return W_AHORA > wFin(p) ? 'late' : 'todo';
  if (W_AHORA > wFin(p)) return 'late';
  const proyectado = Math.max(W_AHORA, p.w0) + p.dur * (1 - p.pct / 100);
  return proyectado > wFin(p) + 0.01 ? 'risk' : 'working';
}

/** Dotación en el momento actual: − falta, ✓ correcta, + sobrecupo, ? sin verificar. Vacío si no aplica. */
export function dotacion(p: Proceso): '−' | '✓' | '+' | '?' | '' {
  const est = estadoDe(p);
  if (p.req <= 0 || !['working', 'late', 'risk'].includes(est)) return '';
  const presentes = p.personas.filter((id) => trabStore.get().find((t) => t.id === id)?.asistencia === 'Presente').length;
  if (!p.personas.length && p.req > 0) return '−';
  return presentes < p.req ? '−' : presentes > p.req ? '+' : '✓';
}

export const sucesores = (p: Proceso, todos: Proceso[]) => todos.filter((x) => x.preds.includes(p.id));

/** Un proceso puede avanzar si terminaron al menos min(n, 2) predecesores cuando hay 3 o más. */
export function puedeAvanzar(p: Proceso, todos: Proceso[]): string | null {
  const preds = p.preds.map((k) => todos.find((x) => x.id === k)!).filter(Boolean);
  const necesarios = preds.length >= 3 ? 2 : preds.length;
  if (preds.filter((x) => x.pct >= 100).length < necesarios) return 'Faltan predecesores terminados: ' + preds.filter((x) => x.pct < 100).map((x) => x.nombre).join(', ') + '.';
  if (p.material === 'rojo') return 'Falta material sin compra emitida. No se registra avance.';
  const bloqueo = preds.find((x) => x.calidad && x.calidad.modo !== '◆' && x.pct >= 100 && x.calidad.estado !== 'Conforme');
  if (bloqueo) return `Control de calidad pendiente en «${bloqueo.nombre}» (${bloqueo.calidad!.estado}).`;
  return null;
}
export function puedeCompletar(p: Proceso, todos: Proceso[]): string | null {
  const falta = p.preds.map((k) => todos.find((x) => x.id === k)!).filter((x) => x && x.pct < 100);
  return falta.length ? 'No se puede cerrar al 100 %: faltan ' + falta.map((x) => x.nombre).join(', ') + '.' : null;
}

/** Procesos con la misma persona reservada en tramos que se cruzan en el momento actual. */
export function cruces(ps: Proceso[]) {
  const activos = ps.filter((p) => ['working', 'late', 'risk'].includes(estadoDe(p)));
  const out: { persona: string; a: Proceso; b: Proceso }[] = [];
  activos.forEach((a, i) => activos.slice(i + 1).forEach((b) => {
    a.personas.filter((x) => b.personas.includes(x)).forEach((persona) => { if (a.w0 < wFin(b) && b.w0 < wFin(a)) out.push({ persona, a, b }); });
  }));
  return out;
}

/* ---------- Acciones ---------- */
const nombreTrab = (id: string) => (trabStore.get().find((t) => t.id === id) ?? TRAB_SEED.find((t) => t.id === id))?.nombre ?? id;
export const nombrePersona = nombreTrab;

export function registrarAvance(p: Proceso, todos: Proceso[], pct: number, extra: boolean): string | null {
  const bloqueo = puedeAvanzar(p, todos);
  if (bloqueo) return bloqueo;
  if (['paused', 'blocked'].includes(estadoDe(p))) return 'El proceso está en pausa o detenido. Reanúdalo antes de registrar avance.';
  if (pct < p.pct) return 'El avance no puede retroceder.';
  if (pct >= 100) { const e = puedeCompletar(p, todos); if (e) return e; }
  const delta = pct - p.pct;
  procStore.update(p.id, { pct, pctHE: extra ? Math.min(pct, p.pctHE + delta) : p.pctHE });
  logEvent(`Proceso ${p.codigo} · ${p.nombre}: avance ${pct}%${extra ? ' (horas extra)' : ''}`, 'otr', p.otrId);
  return null;
}
export function cambiarEstadoManual(p: Proceso, tipo: 'pausa' | 'detenido' | null, motivo = '') {
  procStore.update(p.id, { manual: tipo ? { tipo, motivo } : undefined });
  logEvent(tipo ? `Proceso ${p.codigo} · ${p.nombre}: ${tipo === 'pausa' ? 'en pausa' : 'detenido'} (${motivo})` : `Proceso ${p.codigo} · ${p.nombre}: reanudado`, 'otr', p.otrId);
}
/** Frentes (ramas) de una OTR: cadenas de procesos encadenados, comparadas contra «ahora».
    `desfase` en horas hábiles: negativo = atraso, positivo = adelanto. */
export function ramas(ps: Proceso[]) {
  const cadenas: Proceso[][] = [];
  [...ps].sort((a, b) => a.idx - b.idx).forEach((p) => {
    const c = cadenas.find((x) => p.preds.includes(x[x.length - 1].id));
    if (c) c.push(p); else cadenas.push([p]);
  });
  return cadenas.map((c) => {
    const actual = c.find((p) => p.pct < 100);
    const ultimo = c[c.length - 1];
    let desfase = 0;
    if (actual) {
      const pos = actual.w0 + (actual.dur * actual.pct) / 100;
      // lo que aún no parte y está programado a futuro espera sin desfase
      desfase = actual.pct === 0 && actual.w0 >= W_AHORA ? 0 : Math.round((pos - W_AHORA) * 2) / 2;
    }
    const avance = Math.round(c.reduce((s, p) => s + p.pct * p.dur, 0) / c.reduce((s, p) => s + p.dur, 0));
    return { id: c[0].id, desde: c[0].nombre, hasta: ultimo.nombre, actual, desfase, avance };
  });
}

/* ---------- Ficha del proceso ---------- */
const registro = (p: Proceso, texto: string) => logEvent(`Proceso ${p.codigo} · ${p.nombre}: ${texto}`, 'otr', p.otrId);
const enCurso = (p: Proceso) => ['working', 'late', 'risk'].includes(estadoDe(p));
const seCruzan = (a: Proceso, b: Proceso) => a.w0 < wFin(b) && b.w0 < wFin(a);

/** Trabajadores del taller que no están reservados en otro proceso en curso a la misma hora. */
export function disponibles(p: Proceso, todos: Proceso[]) {
  const ocupados = new Set(todos.filter((x) => x.id !== p.id && enCurso(x) && seCruzan(x, p)).flatMap((x) => x.personas));
  return TALLER_ROL[p.taller].filter((id) => !ocupados.has(id) && !p.personas.includes(id));
}
export function asignar(p: Proceso, id: string) {
  procStore.update(p.id, { personas: [...p.personas, id] });
  registro(p, `${nombreTrab(id)} asignado`);
}
export function liberar(p: Proceso, id: string) {
  procStore.update(p.id, { personas: p.personas.filter((x) => x !== id) });
  registro(p, `${nombreTrab(id)} liberado`);
}
export function registrarIncidencia(p: Proceso, texto: string, bloquea: boolean) {
  procStore.update(p.id, { incidencia: { texto, bloquea } });
  registro(p, `incidencia${bloquea ? ' que bloquea' : ''} (${texto})`);
}
export function resolverIncidencia(p: Proceso) {
  procStore.update(p.id, { incidencia: undefined });
  registro(p, 'incidencia resuelta');
}
export function agregarNota(p: Proceso, texto: string, autor: string) {
  procStore.update(p.id, { notas: [...p.notas, { id: uid('n'), texto, autor, fecha: HOY }] });
}
export function quitarNota(p: Proceso, id: string) {
  procStore.update(p.id, { notas: p.notas.filter((n) => n.id !== id) });
}
/** Procesos de la OTR que pueden ser predecesores sin formar un ciclo. */
export function candidatosPred(p: Proceso, todos: Proceso[]) {
  const posteriores = new Set([p.id]);
  for (let creciendo = true; creciendo; ) {
    creciendo = false;
    todos.forEach((x) => { if (!posteriores.has(x.id) && x.preds.some((k) => posteriores.has(k))) { posteriores.add(x.id); creciendo = true; } });
  }
  return todos.filter((x) => x.otrId === p.otrId && !posteriores.has(x.id));
}
export function configurar(p: Proceso, cambios: Partial<Pick<Proceso, 'descripcion' | 'dur' | 'req' | 'material' | 'preds' | 'he'>>) {
  procStore.update(p.id, cambios);
  registro(p, 'configuración técnica actualizada');
}

export const porOtr = (ps: Proceso[]) => {
  const m = new Map<string, Proceso[]>();
  ps.forEach((p) => m.set(p.otrId, [...(m.get(p.otrId) ?? []), p]));
  return m;
};
