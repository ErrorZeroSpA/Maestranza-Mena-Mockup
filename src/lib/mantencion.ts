import { createStore } from './store';
import { HOY } from './data';
import { MAQ_SEED } from './mock';

/* Mantenimiento programado, costo por kilómetro y fondo de mantención. */
export interface Plan { id: string; maqId: string; tarea: string; cadaDias: number; ultima: string; costo: number }
const TAREAS = ['Lubricación y ajuste', 'Cambio de filtros', 'Revisión eléctrica', 'Calibración'];
export const planStore = createStore<Plan>(MAQ_SEED.slice(0, 6).map((m, i) => ({
  id: `mp${i}`, maqId: m.id, tarea: TAREAS[i % TAREAS.length], cadaDias: [30, 90, 60, 180][i % 4],
  ultima: ['2026-09-10', '2026-08-02', '2026-10-05', '2026-03-30', '2026-09-28', '2026-07-15'][i], costo: [45000, 120000, 80000, 210000][i % 4],
})));
export interface Ejecucion { id: string; planId: string; maqId: string; tarea: string; fecha: string; costo: number }
export const ejecucionStore = createStore<Ejecucion>([]);

const sumar = (iso: string, n: number) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const proxima = (p: Plan) => sumar(p.ultima, p.cadaDias);
export const diasPara = (p: Plan) => Math.round((Date.parse(proxima(p) + 'T12:00:00Z') - Date.parse(HOY + 'T12:00:00Z')) / 86400000);

export interface Vehiculo { id: string; nombre: string; reposicion: number; reventa: number; vidaKm: number; mantKm: number; kmLitro: number; litro: number; kmMes: number; saldo: number }
export const vehiculoStore = createStore<Vehiculo>([
  { id: 'v1', nombre: 'Camión de despacho', reposicion: 48000000, reventa: 12000000, vidaKm: 400000, mantKm: 90, kmLitro: 4.5, litro: 1150, kmMes: 2500, saldo: 600000 },
  { id: 'v2', nombre: 'Camioneta de terreno', reposicion: 26000000, reventa: 9000000, vidaKm: 250000, mantKm: 55, kmLitro: 10, litro: 1300, kmMes: 3000, saldo: 350000 },
]);
export function clpKm(v: Vehiculo) {
  const capital = v.vidaKm > 0 ? (v.reposicion - v.reventa) / v.vidaKm : 0;
  const combustible = v.kmLitro > 0 ? v.litro / v.kmLitro : 0;
  return { capital, mantencion: v.mantKm, combustible, total: capital + v.mantKm + combustible };
}
