import { createStore } from './store';

/* Registro de controles de calidad por proceso. */
export interface Control { id: string; procId: string; fecha: string; resultado: string; observacion: string; autor: string }
export const controlStore = createStore<Control>([]);
