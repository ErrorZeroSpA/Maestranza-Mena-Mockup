import { createStore } from './store';
import { TRAB_SEED } from './spec';
import { CAL, idxDia } from './procesos';

/* Horarios, calendario laboral y Hora Hombre (RR. HH., spec V0.12.50). Datos de ejemplo. */

export interface DiaJornada { ini: string; fin: string; alm: number; almIni: string }
export interface GrupoHorario { id: string; nombre: string; dias: Record<number, DiaJornada> }

const toMin = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
/** Horas netas de una jornada = (fin − inicio − almuerzo) / 60. */
export const horasNetas = (d: DiaJornada) => Math.max(0, (toMin(d.fin) - toMin(d.ini) - d.alm) / 60);
export const horasSemana = (g: GrupoHorario) => [1, 2, 3, 4, 5].reduce((a, d) => a + horasNetas(g.dias[d]), 0);

const semana = (almIni: string): Record<number, DiaJornada> => ({
  1: { ini: '08:00', fin: '16:00', alm: 60, almIni },
  2: { ini: '08:00', fin: '18:00', alm: 60, almIni },
  3: { ini: '08:00', fin: '18:00', alm: 60, almIni },
  4: { ini: '08:00', fin: '18:00', alm: 60, almIni },
  5: { ini: '08:00', fin: '15:00', alm: 60, almIni },
});
export const grupoStore = createStore<GrupoHorario>([
  { id: 'ga', nombre: 'Grupo A · almuerzo 13:00', dias: semana('13:00') },
  { id: 'gb', nombre: 'Grupo B · almuerzo 14:00', dias: semana('14:00') },
]);
/** Grupo de horario por trabajador (el almuerzo se escalona para no detener la planta). */
export const asigGrupoStore = createStore<{ id: string; grupo: string }>(TRAB_SEED.map((t) => ({ id: t.id, grupo: t.turno.startsWith('Turno B') ? 'gb' : 'ga' })));

export type TipoExcepcion = 'Feriado' | 'Medio día' | 'No laborable';
export interface Excepcion { id: string; fecha: string; tipo: TipoExcepcion; nota: string }
export const excepcionStore = createStore<Excepcion>([
  { id: 'x1', fecha: '2026-12-08', tipo: 'Feriado', nota: 'Inmaculada Concepción' },
  { id: 'x2', fecha: '2026-12-24', tipo: 'Medio día', nota: 'Nochebuena' },
  { id: 'x3', fecha: '2026-12-25', tipo: 'Feriado', nota: 'Navidad' },
  { id: 'x4', fecha: '2026-12-31', tipo: 'Medio día', nota: 'Fin de año' },
  { id: 'x5', fecha: '2027-01-01', tipo: 'Feriado', nota: 'Año Nuevo' },
]);
/** Horas ordinarias de un día aplicando las excepciones registradas. */
export function horasEfectivas(iso: string, ex = excepcionStore.get()) {
  const base = CAL[idxDia(iso)]?.cap ?? 0;
  const e = ex.find((x) => x.fecha === iso);
  if (!e) return base;
  return e.tipo === 'Medio día' ? base / 2 : 0;
}

/* ---------- Hora Hombre ---------- */
/** Sueldos mensuales de ejemplo (no hay contratos reales cargados). */
export const SUELDO_SUPUESTO: Record<string, number> = { t1: 1150000, t2: 1250000, t3: 1100000, t4: 1350000, t5: 1000000, t6: 1600000, t7: 950000, t8: 1450000, t9: 1050000, t10: 800000 };
export const ADICIONAL_EMPLEADOR = 0.15;
export const MESES_HH = ['2026-10', '2026-11', '2026-12', '2027-01'];
export function horasMes(mes: string) {
  const ex = excepcionStore.get();
  return CAL.filter((d) => d.iso.startsWith(mes)).reduce((a, d) => a + horasEfectivas(d.iso, ex), 0);
}
export const hhContractual = (sueldo: number, horas: number) => (horas > 0 ? sueldo / horas : 0);
export const hhEmpresa = (sueldo: number, horas: number) => hhContractual(sueldo * (1 + ADICIONAL_EMPLEADOR), horas);
