import { createStore } from './store';

/* Revisiones guardadas de emergencias y lista de trabajo de la reanudación. */
export interface Revision {
  id: string; fecha: string; titulo: string; clienteId: string | null; taller: string; limite: string;
  horas: number; margen: number; prioridad: string; horizonte: number; pausas: boolean;
  desplazadas: number; costo: number; llega: boolean;
}
export const revStore = createStore<Revision>([]);

export interface TareaReanudacion { id: string; emergId: string; texto: string; hecha: boolean }
export const PASOS_REANUDACION = ['Avisar a los talleres afectados', 'Confirmar compras y recepción de materiales', 'Reasignar personal a los procesos desplazados', 'Reanudar los procesos que quedaron en pausa'];
export const reanudStore = createStore<TareaReanudacion>([]);
