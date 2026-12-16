import { createStore } from './store';

/* Hora Máquina (spec V0.12.50): recuperación del capital + mantención + energía + otros, por hora productiva.
   Valores de ejemplo en CLP sin IVA; no son cotizaciones de compra. */
export interface Equipo { id: string; nombre: string; compra: number; reposicion: number; residual: number; anios: number; horas: number; kw: number; mant: number; otros: number }

const SEMILLA: [string, number, number, number][] = [
  ['Torno', 25000000, 1.8, 3], ['Torno CNC', 85000000, 5.5, 4], ['Fresadora', 26000000, 2.2, 3], ['Fresadora CNC', 95000000, 6, 4], ['Cepilladora', 18000000, 2, 3],
  ['Mesa de plasma', 25000000, 5, 3], ['Cizalladora', 15000000, 2, 3], ['Taladro', 5000000, 1.5, 3], ['Equipos MIG', 3500000, 3, 3], ['Equipo TIG', 2500000, 2.5, 3],
  ['Equipo electrodo', 1800000, 2, 3], ['Equipo terreno', 4000000, 3, 4], ['Puesto de granallado', 18000000, 8, 4], ['Cabina de pintura', 12000000, 2, 3],
  ['Banco de montaje', 3000000, 0.5, 3], ['Equipo UT', 7000000, 0.05, 3], ['Camión de despacho', 35000000, 0, 5],
];
export const equipoStore = createStore<Equipo>(SEMILLA.map(([nombre, precio, kw, mant], i) => ({ id: `eq${i + 1}`, nombre, compra: precio, reposicion: precio, residual: 0, anios: 7, horas: 1600, kw, mant, otros: 0 })));
export const energiaStore = createStore<{ id: string; clpKwh: number }>([{ id: 'energia', clpKwh: 120 }]);

export function horaMaquina(e: Equipo, clpKwh: number) {
  const base = e.anios * e.horas;
  const capital = base > 0 ? Math.max(0, e.compra - e.residual) / base : 0;
  const mantencion = e.horas > 0 ? (e.reposicion * e.mant) / 100 / e.horas : 0;
  const energia = e.kw * clpKwh;
  return { capital, mantencion, energia, otros: e.otros, total: capital + mantencion + energia + e.otros };
}
