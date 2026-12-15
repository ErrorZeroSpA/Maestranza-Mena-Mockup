import { createStore } from './store';
import type { Area } from './mock';

/* Módulos de la especificación V0.12.50 (RR. HH., Finanzas, Ubicación y Emergencias). Datos de ejemplo. */

/* ---------- Recursos Humanos ---------- */
export type Asistencia = 'Presente' | 'Ausente' | 'Licencia' | 'Permiso' | 'Vacaciones';
export interface Trabajador { id: string; nombre: string; cargo: string; area: Area; competencias: string[]; turno: string; asistencia: Asistencia; motivo?: string; tarifaHH: number }
export const TRAB_SEED: Trabajador[] = [
  { id: 't1', nombre: 'Jorge Muñoz', cargo: 'Soldador calificado', area: 'Fabricación y Estructuras', competencias: ['Soldadura MIG', 'Soldadura TIG', 'Lectura de planos'], turno: 'Turno A · 08:00–17:30', asistencia: 'Presente', tarifaHH: 14500 },
  { id: 't2', nombre: 'Mario Araya', cargo: 'Mecánico de mantención', area: 'Mantenimiento y Reparación', competencias: ['Diagnóstico', 'Hidráulica', 'Alineamiento'], turno: 'Turno A · 08:00–17:30', asistencia: 'Presente', tarifaHH: 16000 },
  { id: 't3', nombre: 'Pablo Díaz', cargo: 'Armador', area: 'Fabricación y Estructuras', competencias: ['Armado de estructuras', 'Oxicorte'], turno: 'Turno A · 08:00–17:30', asistencia: 'Presente', tarifaHH: 15000 },
  { id: 't4', nombre: 'Luis Contreras', cargo: 'Operador CNC', area: 'Mecanizado CNC', competencias: ['Torno CNC', 'Fresado', 'Metrología'], turno: 'Turno B · 14:00–22:30', asistencia: 'Presente', tarifaHH: 17500 },
  { id: 't5', nombre: 'Ricardo Soto', cargo: 'Soldador', area: 'Fabricación y Estructuras', competencias: ['Soldadura MIG', 'Oxicorte'], turno: 'Turno A · 08:00–17:30', asistencia: 'Licencia', tarifaHH: 13800 },
  { id: 't6', nombre: 'Andrea Vidal', cargo: 'Dibujante proyectista', area: 'Ingeniería', competencias: ['AutoCAD', 'SolidWorks', 'Cubicación'], turno: 'Administrativo · 08:30–18:00', asistencia: 'Presente', tarifaHH: 19000 },
  { id: 't7', nombre: 'Sergio Pinto', cargo: 'Pintor industrial', area: 'Terminaciones', competencias: ['Granallado', 'Pintura epóxica'], turno: 'Turno A · 08:00–17:30', asistencia: 'Ausente', tarifaHH: 12800 },
  { id: 't8', nombre: 'Daniela Reyes', cargo: 'Inspectora de calidad', area: 'Terminaciones', competencias: ['Ensayos no destructivos', 'Dimensional', 'ISO 9001'], turno: 'Administrativo · 08:30–18:00', asistencia: 'Presente', tarifaHH: 18200 },
  { id: 't9', nombre: 'Héctor Lagos', cargo: 'Tornero', area: 'Mecanizado CNC', competencias: ['Torno convencional', 'Rectificado'], turno: 'Turno B · 14:00–22:30', asistencia: 'Vacaciones', tarifaHH: 15500 },
  { id: 't10', nombre: 'Camilo Ibáñez', cargo: 'Ayudante de taller', area: 'Fabricación y Estructuras', competencias: ['Esmerilado', 'Izaje'], turno: 'Turno A · 08:00–17:30', asistencia: 'Presente', tarifaHH: 10500 },
];

export type TipoHE = 'Antes del turno' | 'Después del turno' | 'Fin de semana';
export interface HoraExtra { id: string; trabId: string; fecha: string; horas: number; tipo: TipoHE; estado: 'Programada' | 'Ejecutada'; motivo: string; procId?: string }
export const HE_SEED: HoraExtra[] = [
  { id: 'he1', trabId: 't1', fecha: '2026-10-19', horas: 2, tipo: 'Después del turno', estado: 'Ejecutada', motivo: 'Cierre de soldadura módulos OTR 4122' },
  { id: 'he2', trabId: 't3', fecha: '2026-10-20', horas: 2, tipo: 'Después del turno', estado: 'Ejecutada', motivo: 'Armado módulo 3/10' },
  { id: 'he3', trabId: 't4', fecha: '2026-10-24', horas: 6, tipo: 'Fin de semana', estado: 'Programada', motivo: 'Mecanizado de ejes con plazo ajustado' },
  { id: 'he4', trabId: 't10', fecha: '2026-10-22', horas: 1, tipo: 'Antes del turno', estado: 'Programada', motivo: 'Preparar izaje' },
];

/* ---------- Finanzas ---------- */
export interface MovCaja { id: string; fecha: string; tipo: 'Ingreso' | 'Egreso'; concepto: string; referencia: string; monto: number; estado: 'Proyectado' | 'Liquidado' }
export const CAJA_SEED: MovCaja[] = [
  { id: 'f1', fecha: '2026-10-05', tipo: 'Ingreso', concepto: 'Anticipo 30% · Módulos escalera BHP', referencia: 'OTR 4122', monto: 8400000, estado: 'Liquidado' },
  { id: 'f2', fecha: '2026-10-09', tipo: 'Egreso', concepto: 'Remuneraciones septiembre', referencia: 'Planilla', monto: 12600000, estado: 'Liquidado' },
  { id: 'f3', fecha: '2026-10-14', tipo: 'Egreso', concepto: 'Acero A36 · Aceros del Pacífico', referencia: 'OC-8841', monto: 4120000, estado: 'Liquidado' },
  { id: 'f4', fecha: '2026-10-16', tipo: 'Ingreso', concepto: 'Pago factura 1184 · Reparación punzonadora', referencia: 'OTR 3505', monto: 6850000, estado: 'Liquidado' },
  { id: 'f5', fecha: '2026-10-23', tipo: 'Egreso', concepto: 'Mangas y acoples · Hidráulica Andes', referencia: 'OC-8852', monto: 3580000, estado: 'Proyectado' },
  { id: 'f6', fecha: '2026-10-28', tipo: 'Ingreso', concepto: 'Hito 2 · Fabricación de módulos', referencia: 'OTR 4122', monto: 9700000, estado: 'Proyectado' },
  { id: 'f7', fecha: '2026-10-30', tipo: 'Egreso', concepto: 'Remuneraciones octubre', referencia: 'Planilla', monto: 12900000, estado: 'Proyectado' },
  { id: 'f8', fecha: '2026-11-06', tipo: 'Ingreso', concepto: 'Saldo final · Módulos escalera BHP', referencia: 'OTR 4122', monto: 11200000, estado: 'Proyectado' },
  { id: 'f9', fecha: '2026-11-10', tipo: 'Egreso', concepto: 'Arriendo de grúa y transporte', referencia: 'Varios', monto: 2150000, estado: 'Proyectado' },
  { id: 'f10', fecha: '2026-11-18', tipo: 'Ingreso', concepto: 'Hito 3 · Módulos escalera BHP', referencia: 'OTR 4122', monto: 14300000, estado: 'Proyectado' },
  { id: 'f11', fecha: '2026-11-30', tipo: 'Egreso', concepto: 'Remuneraciones noviembre', referencia: 'Planilla', monto: 13100000, estado: 'Proyectado' },
  { id: 'f12', fecha: '2026-12-04', tipo: 'Ingreso', concepto: 'Pago conectores galvanizados', referencia: 'OTR 4362', monto: 7400000, estado: 'Proyectado' },
  { id: 'f13', fecha: '2026-12-15', tipo: 'Egreso', concepto: 'IVA y PPM del mes', referencia: 'Impuestos', monto: 3200000, estado: 'Proyectado' },
  { id: 'f14', fecha: '2026-12-30', tipo: 'Egreso', concepto: 'Remuneraciones diciembre', referencia: 'Planilla', monto: 13400000, estado: 'Proyectado' },
  { id: 'f15', fecha: '2027-01-12', tipo: 'Ingreso', concepto: 'Hito 1 · Cuña escoria CODELCO', referencia: 'OTR 4376', monto: 18500000, estado: 'Proyectado' },
  { id: 'f16', fecha: '2027-01-20', tipo: 'Egreso', concepto: 'Acero y consumibles · enero', referencia: 'Varios', monto: 6200000, estado: 'Proyectado' },
  { id: 'f17', fecha: '2027-01-29', tipo: 'Egreso', concepto: 'Remuneraciones enero', referencia: 'Planilla', monto: 13400000, estado: 'Proyectado' },
];
export const SALDO_INICIAL = 9200000;

/* ---------- Ubicación ---------- */
export interface AreaTrabajo { id: string; nombre: string; foto?: string }
/** Rectángulo en % de la imagen. `calibrada: false` = hay que redibujarla tras cambiar la foto. */
export interface Zona { id: string; areaId: string; nombre: string; x: number; y: number; w: number; h: number; calibrada: boolean }
export const AREAS_SEED: AreaTrabajo[] = [
  { id: 'a1', nombre: 'Nave de fabricación' },
  { id: 'a2', nombre: 'Patio de acopio' },
];
export const ZONAS_SEED: Zona[] = [
  { id: 'z1', areaId: 'a1', nombre: 'Estantería A', x: 4, y: 6, w: 28, h: 22, calibrada: true },
  { id: 'z2', areaId: 'a1', nombre: 'Estantería B', x: 36, y: 6, w: 28, h: 22, calibrada: true },
  { id: 'z3', areaId: 'a1', nombre: 'Pañol de herramientas', x: 70, y: 6, w: 26, h: 22, calibrada: true },
  { id: 'z4', areaId: 'a1', nombre: 'Zona de armado', x: 4, y: 38, w: 92, h: 52, calibrada: true },
  { id: 'z5', areaId: 'a2', nombre: 'Planchas', x: 4, y: 8, w: 44, h: 36, calibrada: true },
  { id: 'z6', areaId: 'a2', nombre: 'Perfiles y tubos', x: 52, y: 8, w: 44, h: 36, calibrada: true },
  { id: 'z7', areaId: 'a2', nombre: 'Repuestos en espera', x: 4, y: 54, w: 44, h: 36, calibrada: true },
  { id: 'z8', areaId: 'a2', nombre: 'Despacho', x: 52, y: 54, w: 44, h: 36, calibrada: true },
];
export interface Ubicado { id: string; nombre: string; cant: number; unidad: string; zonaId: string }
export const UBIC_SEED: Ubicado[] = [
  { id: 'u1', nombre: 'Electrodo E7018 3,2 mm', cant: 120, unidad: 'kg', zonaId: 'z1' },
  { id: 'u2', nombre: 'Alambre MIG ER70S-6', cant: 18, unidad: 'rollos', zonaId: 'z1' },
  { id: 'u3', nombre: 'Discos de corte 7"', cant: 240, unidad: 'un', zonaId: 'z2' },
  { id: 'u4', nombre: 'Acoples Storz 2" aluminio', cant: 6, unidad: 'un', zonaId: 'z2' },
  { id: 'u5', nombre: 'Pintura RAL 7035', cant: 3, unidad: 'tarros', zonaId: 'z2' },
  { id: 'u6', nombre: 'Juego de llaves de impacto', cant: 2, unidad: 'un', zonaId: 'z3' },
  { id: 'u7', nombre: 'Módulo 3 en armado (OTR 4122)', cant: 1, unidad: 'un', zonaId: 'z4' },
  { id: 'u8', nombre: 'Acero A36 10×1500×3000 mm', cant: 10, unidad: 'planchas', zonaId: 'z5' },
  { id: 'u9', nombre: 'Plancha antidesgaste 20 mm', cant: 4, unidad: 'planchas', zonaId: 'z5' },
  { id: 'u10', nombre: 'Perfil 150×75×6 mm', cant: 12, unidad: 'barras', zonaId: 'z6' },
  { id: 'u11', nombre: 'Tubo estructural 100×100×4 mm', cant: 18, unidad: 'barras', zonaId: 'z6' },
  { id: 'u12', nombre: 'Pintura RAL 7035', cant: 2, unidad: 'tarros', zonaId: 'z7' },
  { id: 'u13', nombre: 'Pieza reparada (OTR 3505)', cant: 1, unidad: 'un', zonaId: 'z8' },
];
export interface MovStock { id: string; fecha: string; tipo: 'Entrada' | 'Salida' | 'Traslado'; nombre: string; cant: number; unidad: string; origen?: string; destino?: string; obs: string; actor: string }
export const MOV_SEED: MovStock[] = [
  { id: 'mv1', fecha: '2026-10-19T10:20:00', tipo: 'Entrada', nombre: 'Acero A36 10×1500×3000 mm', cant: 10, unidad: 'planchas', destino: 'z5', obs: 'Recepción OC-8841', actor: 'Felipe Romero' },
  { id: 'mv2', fecha: '2026-10-20T15:05:00', tipo: 'Traslado', nombre: 'Pintura RAL 7035', cant: 2, unidad: 'tarros', origen: 'z2', destino: 'z7', obs: 'Liberar espacio en estantería B', actor: 'Felipe Romero' },
];

/* ---------- Gestión de emergencias ---------- */
export interface Emergencia { id: string; fecha: string; titulo: string; cliente: string; area: Area; limite: string; horas: number; estado: 'Autorizada' | 'Rechazada'; desplazadas: number; costo: number; autor: string }
export const EMERG_SEED: Emergencia[] = [
  { id: 'em1', fecha: '2026-10-12', titulo: 'Reparación de eje de molino detenido', cliente: 'CODELCO', area: 'Mecanizado CNC', limite: '2026-10-15', horas: 36, estado: 'Autorizada', desplazadas: 1, costo: 1850000, autor: 'Gerencia' },
];

export const trabStore = createStore(TRAB_SEED);
export const heStore = createStore(HE_SEED);
export const cajaStore = createStore(CAJA_SEED);
export const areaStore = createStore(AREAS_SEED);
export const zonaStore = createStore(ZONAS_SEED);
export const ubicStore = createStore(UBIC_SEED);
export const movStore = createStore(MOV_SEED);
export const emergStore = createStore(EMERG_SEED);

export const clp = (n: number) => (n < 0 ? '−$' : '$') + Math.abs(Math.round(n)).toLocaleString('es-CL');
