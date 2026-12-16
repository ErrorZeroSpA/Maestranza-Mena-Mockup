import { createStore } from './store';
import { OTRS } from './mock';
import { uid } from './data';
import { fechaDe, Proceso, sucesores, Taller, W_AHORA, wDe, wFin } from './procesos';

/* Configuración de procesos (spec V0.12.50): catálogo, ruta con precedencias, costo directo,
   formación de precio y simulación de fecha y costo sobre una copia del plan. */

/* ---------- Catálogo ---------- */
export interface Operacion {
  id: string; nombre: string; taller: Taller; maquina: string; terreno: boolean;
  clpHH: number; clpHM: number; activa: boolean;
}
type Base = [nombre: string, taller: Taller, maquina: string, terreno?: boolean];
const BASE: Base[] = [
  ['Perforaciones', 'Mecanizado', 'Taladro'], ['Ranuras y chaveteros', 'Mecanizado', 'Fresadora'], ['Torneado convencional', 'Mecanizado', 'Torno'],
  ['Fresado convencional', 'Mecanizado', 'Fresadora'], ['Fresado CNC', 'Mecanizado', 'Fresadora CNC'], ['Torneado CNC', 'Mecanizado', 'Torno CNC'],
  ['Cepillado', 'Mecanizado', 'Cepilladora'], ['Corte plasma', 'Corte', 'Mesa de plasma'], ['Soldadura MIG/MAG', 'Soldadura', 'Equipos MIG'],
  ['Soldadura TIG', 'Soldadura', 'Equipo TIG'], ['Soldadura SMAW', 'Soldadura', 'Equipo electrodo'], ['Soldadura en terreno', 'Soldadura', 'Equipo terreno', true],
  ['Mecanizado en terreno', 'Mecanizado', 'Equipo portátil', true], ['Inspección en terreno', 'Calidad', 'Instrumentos de metrología', true],
  ['Granallado', 'Tratamientos', 'Granallado'], ['Pintura', 'Tratamientos', 'Cabina de pintura'], ['Mantenimiento y reparación', 'Mecánica', 'Banco de mecánica'],
  ['Montaje y armado', 'Armado', 'Banco de montaje'], ['Control dimensional', 'Calidad', 'Instrumentos de metrología'], ['Inspección visual VT', 'Calidad', ''],
  ['Líquidos penetrantes PT', 'Calidad', 'Equipo PT'], ['Partículas magnéticas MT', 'Calidad', 'Equipo MT'], ['Ultrasonido UT', 'Calidad', 'Equipo UT'],
  ['Transporte', 'Despacho', 'Camión de despacho'], ['Cotizar proveedores', 'Abastecimiento', ''], ['Solución de ingeniería', 'Ingeniería', ''],
  ['Realizar planos', 'Ingeniería', ''], ['Embalaje', 'Despacho', 'Zona de embalaje'],
];
export const catalogoStore = createStore<Operacion>(BASE.map(([nombre, taller, maquina, terreno], i) => ({
  id: `PC${String(i + 1).padStart(3, '0')}`, nombre, taller, maquina, terreno: !!terreno,
  clpHH: terreno ? 30000 : 18000, clpHM: maquina ? 5000 : 0, activa: true,
})));

/* ---------- Rutas ---------- */
export interface Paso {
  id: string; // P001…
  opId: string; nombre: string; taller: Taller; preds: string[];
  dur: number; personas: number; clpHH: number; horasMaq: number; clpHM: number;
  materiales: number; externo: number; km: number; clpKm: number;
}
export interface Ruta { id: string; titulo: string; cotId?: string; pasos: Paso[] }

export function pasoDe(op: Operacion, id: string, preds: string[], dur = 4, personas = 1, materiales = 0): Paso {
  return {
    id, opId: op.id, nombre: op.nombre, taller: op.taller, preds, dur, personas, clpHH: op.clpHH,
    horasMaq: op.maquina ? dur : 0, clpHM: op.clpHM, materiales, externo: op.terreno ? 8000 : 0, km: 0, clpKm: 650,
  };
}
const demo = (): Paso[] => {
  const op = (n: string) => catalogoStore.get().find((o) => o.nombre === n)!;
  return [
    pasoDe(op('Realizar planos'), 'P001', [], 8),
    pasoDe(op('Cotizar proveedores'), 'P002', [], 6),
    pasoDe(op('Corte plasma'), 'P003', ['P001', 'P002'], 8, 1, 180000),
    pasoDe(op('Torneado CNC'), 'P004', ['P001', 'P002'], 12, 1, 90000),
    pasoDe(op('Soldadura MIG/MAG'), 'P005', ['P003'], 16, 2, 45000),
    pasoDe(op('Montaje y armado'), 'P006', ['P004', 'P005'], 10, 2),
    pasoDe(op('Pintura'), 'P007', ['P006'], 6, 1, 60000),
    pasoDe(op('Control dimensional'), 'P008', ['P007'], 2),
  ];
};
export const rutaStore = createStore<Ruta>([{ id: 'COTSI-2026-001', titulo: 'Estudio: conjunto soldado con eje torneado', pasos: demo() }]);

export const nuevoCodigo = (pasos: Paso[]) => `P${String(Math.max(0, ...pasos.map((p) => Number(p.id.slice(1)))) + 1).padStart(3, '0')}`;
export const nuevaRuta = (rutas: Ruta[], titulo: string, cotId?: string): Ruta => {
  const n = Math.max(0, ...rutas.map((r) => Number(r.id.split('-').pop()))) + 1;
  return { id: `COTSI-2026-${String(n).padStart(3, '0')}`, titulo, cotId, pasos: [] };
};

/** Orden topológico, nivel de cada paso y problemas de la ruta. */
export function ordenar(pasos: Paso[]) {
  const pend = [...pasos];
  const orden: Paso[] = [];
  const nivel = new Map<string, number>();
  const errores: string[] = [];
  while (pend.length) {
    const i = pend.findIndex((p) => p.preds.every((k) => nivel.has(k)));
    if (i < 0) { errores.push('Hay un ciclo o una dependencia sin resolver.'); break; }
    const [p] = pend.splice(i, 1);
    nivel.set(p.id, p.preds.length ? Math.max(...p.preds.map((k) => nivel.get(k)!)) + 1 : 0);
    orden.push(p);
  }
  if (!pasos.length) errores.push('La ruta está vacía.');
  else if (pasos.filter((p) => !pasos.some((x) => x.preds.includes(p.id))).length !== 1) errores.push('Une las líneas hasta tener un único proceso final.');
  if (pasos.some((p) => !(p.dur > 0) || !(p.personas > 0))) errores.push('Todos los procesos necesitan duración y personas mayores que cero.');
  return { orden, nivel, errores };
}
/** Pasos que pueden preceder a `p` sin formar un ciclo. */
export function predsPosibles(p: Paso, pasos: Paso[]) {
  const despues = new Set([p.id]);
  for (let creciendo = true; creciendo; ) {
    creciendo = false;
    pasos.forEach((x) => { if (!despues.has(x.id) && x.preds.some((k) => despues.has(k))) { despues.add(x.id); creciendo = true; } });
  }
  return pasos.filter((x) => !despues.has(x.id));
}

export const costoPaso = (p: Paso) => p.dur * p.personas * p.clpHH + p.horasMaq * p.clpHM + p.materiales + p.externo + p.km * p.clpKm;
export const costoRuta = (pasos: Paso[]) => pasos.reduce((s, p) => s + costoPaso(p), 0);

/* ---------- Formación de precio ---------- */
export const URGENCIA = [{ value: 'U1', label: 'U1 · Normal', m: 0 }, { value: 'U2', label: 'U2 · Alta', m: 5 }, { value: 'U3', label: 'U3 · Urgente', m: 15 }];
export const NIVEL = [{ value: 'E1', label: 'E1 · Cliente sensible al precio', m: -5 }, { value: 'E2', label: 'E2 · Estándar', m: 0 }, { value: 'E3', label: 'E3 · Alto valor', m: 5 }];
export function precio(base: number, seguridad: number, margenBase: number, u: string, e: string) {
  const margen = margenBase + (URGENCIA.find((x) => x.value === u)?.m ?? 0) + (NIVEL.find((x) => x.value === e)?.m ?? 0);
  const protegido = base * (1 + seguridad / 100);
  return { margen, protegido, precio: margen < 100 ? Math.round(protegido / (1 - margen / 100)) : 0 };
}

/* ---------- Impacto económico del atraso ---------- */
export type Importancia = 'baja' | 'media' | 'alta';
const PESO: Record<Importancia, number> = { baja: 0.25, media: 0.5, alta: 1 };
export interface Cuenta { saldo: number; fabricacion: number; importancia: Importancia; multaDia: number; extraDia: number }
export const TASA_ANUAL = 12;
export const cuentaDe = (otr: number): Cuenta => {
  const venta = OTRS.find((o) => o.otr === otr)?.venta;
  return { saldo: venta ?? 10000000, fabricacion: venta ? Math.round(venta * 0.6) : 1000000, importancia: 'media', multaDia: 0, extraDia: 0 };
};
/** `dias` = corrimiento de la entrega; `tarde` = días que quedan fuera del plazo comprometido. */
export function impacto(c: Cuenta, dias: number, tarde: number, tasa = TASA_ANUAL) {
  const financiero = c.saldo * ((1 + tasa / 100) ** (dias / 365) - 1);
  const confianza = c.fabricacion * (PESO[c.importancia] / 100) * Math.min(4, Math.max(0, tarde) / 7);
  const multa = c.multaDia * tarde;
  const extra = c.extraDia * dias;
  return { financiero, confianza, multa, extra, total: financiero + confianza + multa + extra };
}

/* ---------- Simulación ---------- */
/** Personas disponibles por taller para el cálculo de capacidad. */
const CAPACIDAD: Record<Taller, number> = {
  Ingeniería: 2, Abastecimiento: 2, Corte: 3, Armado: 4, Soldadura: 3, Mecanizado: 3, Mecánica: 3, Tratamientos: 2, Calidad: 2, Despacho: 2,
};
export type Prioridad = 'P3' | 'P2' | 'P1';
export const PRIORIDAD: Record<Prioridad, { nombre: string; regla: string }> = {
  P3: { nombre: 'Normal', regla: 'Usa solo la capacidad libre. No mueve nada del plan.' },
  P2: { nombre: 'Prioritaria', regla: 'Puede correr procesos sin comenzar de OTR con más de 45 días de plazo.' },
  P1: { nombre: 'Urgente', regla: 'Puede correr cualquier proceso sin comenzar.' },
};
const PASO_H = 0.5;
const HORIZONTE_H = 1000; // ≈ 6 meses hábiles

type Uso = Map<string, number>;
const celdas = (w0: number, dur: number) => Array.from({ length: Math.ceil(dur / PASO_H) }, (_, i) => Math.round(w0 / PASO_H) + i);
const ocupar = (uso: Uso, taller: Taller, w0: number, dur: number, n: number) => celdas(w0, dur).forEach((c) => uso.set(`${taller}|${c}`, (uso.get(`${taller}|${c}`) ?? 0) + n));
function hueco(uso: Uso, taller: Taller, desde: number, dur: number, n: number): number {
  const cap = CAPACIDAD[taller];
  const pide = Math.min(n, cap);
  let w = Math.ceil(desde / PASO_H) * PASO_H;
  while (w < desde + HORIZONTE_H) {
    const choque = celdas(w, dur).find((c) => (uso.get(`${taller}|${c}`) ?? 0) + pide > cap);
    if (choque === undefined) break;
    w = (choque + 1) * PASO_H;
  }
  return w;
}

export interface Plazo { otr: number; antes: string; despues: string; dias: number; tarde: number }
export interface Escenario {
  prioridad: Prioridad; inicio: string; termino: string;
  pasos: { id: string; nombre: string; inicio: string; termino: string }[];
  movidos: number; afectadas: Plazo[];
}
const dias = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);
const diaDe = (wf: number) => fechaDe(Math.max(0, wf - 0.01)).iso;

/** Programa la ruta sobre una copia del plan. No escribe en los procesos reales. */
export function simularRuta(pasos: Paso[], desdeIso: string, prioridad: Prioridad, procs: Proceso[]): Escenario {
  const inicio = Math.max(W_AHORA, wDe(desdeIso));
  const plazo = (p: Proceso) => OTRS.find((o) => o.otr === p.otr)?.plazoDias ?? 0;
  const movible = (p: Proceso) => prioridad !== 'P3' && p.pct === 0 && p.w0 >= inicio && (prioridad === 'P1' || plazo(p) > 45);
  const uso: Uso = new Map();
  const activos = procs.filter((p) => p.pct < 100 && p.req > 0);
  // lo ya atrasado sigue ocupando gente desde ahora por lo que le queda
  activos.filter((p) => !movible(p)).forEach((p) => {
    const resto = p.dur * (1 - p.pct / 100);
    const w0 = p.pct > 0 ? W_AHORA : p.w0;
    ocupar(uso, p.taller, w0, p.pct > 0 ? resto : p.dur, p.req);
  });

  const orden = ordenar(pasos).orden;
  const fin = new Map<string, number>();
  const plan = orden.map((p) => {
    const w0 = hueco(uso, p.taller, Math.max(inicio, ...p.preds.map((k) => fin.get(k) ?? inicio)), p.dur, p.personas);
    ocupar(uso, p.taller, w0, p.dur, p.personas);
    fin.set(p.id, w0 + p.dur);
    return { id: p.id, nombre: p.nombre, w0, wf: w0 + p.dur };
  });

  // los procesos desplazables se reubican después, respetando sus predecesores
  const nuevo = new Map<string, number>();
  const finDe = (p: Proceso) => (nuevo.get(p.id) ?? p.w0) + p.dur;
  activos.filter(movible).sort((a, b) => a.w0 - b.w0).forEach((p) => {
    const antes = p.preds.map((k) => procs.find((x) => x.id === k)).filter((x): x is Proceso => !!x && x.pct < 100);
    const w0 = hueco(uso, p.taller, Math.max(p.w0, ...antes.map(finDe)), p.dur, p.req);
    ocupar(uso, p.taller, w0, p.dur, p.req);
    if (w0 > p.w0) nuevo.set(p.id, w0);
  });
  // arrastre a sucesores sin comenzar que quedaron antes del término de su predecesor
  const arrastrar = (p: Proceso) => sucesores(p, procs).filter((s) => s.pct === 0).forEach((s) => {
    if ((nuevo.get(s.id) ?? s.w0) < finDe(p) && finDe(p) > wFin(p)) { nuevo.set(s.id, finDe(p)); arrastrar(s); }
  });
  procs.filter((p) => nuevo.has(p.id)).forEach(arrastrar);

  const afectadas: Plazo[] = [];
  for (const otr of new Set(procs.filter((p) => nuevo.has(p.id)).map((p) => p.otr))) {
    const ps = procs.filter((p) => p.otr === otr);
    const a = diaDe(Math.max(...ps.map(wFin)));
    const d = diaDe(Math.max(...ps.map(finDe)));
    if (d <= a) continue;
    const compromiso = OTRS.find((o) => o.otr === otr)?.fin ?? a;
    afectadas.push({ otr, antes: a, despues: d, dias: dias(a, d), tarde: Math.max(0, dias(compromiso, d)) - Math.max(0, dias(compromiso, a)) });
  }
  return {
    prioridad,
    inicio: fechaDe(Math.min(...plan.map((p) => p.w0))).iso,
    termino: diaDe(Math.max(...plan.map((p) => p.wf))),
    pasos: plan.map((p) => ({ id: p.id, nombre: p.nombre, inicio: fechaDe(p.w0).iso, termino: diaDe(p.wf) })),
    movidos: nuevo.size,
    afectadas,
  };
}
