import { createStore } from './store';

/* Avisos generales con historial y seguimiento comercial de cotizaciones. */
export interface Aviso { id: string; fecha: string; texto: string; autor: string; activo: boolean }
export const avisoStore = createStore<Aviso>([
  { id: 'av1', fecha: '2026-10-19', texto: 'Jueves 22: corte de energía programado de 14:00 a 16:00 en el galpón de mecanizado.', autor: 'Gerencia', activo: true },
]);
export interface Contacto { id: string; cotId: string; fecha: string; nota: string; proximo: string; autor: string }
export const contactoStore = createStore<Contacto>([]);
