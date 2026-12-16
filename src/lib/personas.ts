import { createStore } from './store';
import { HOY } from './data';
import { hhContractual, horasMes, SUELDO_SUPUESTO } from './horarios';
import type { HoraExtra } from './spec';

/* Contratos, remuneraciones y capacidades (RR. HH., spec V0.12.50). Datos ilustrativos: no hay contratos reales. */
export const TIPOS_CONTRATO = ['Sin registrar', 'Indefinido', 'Plazo fijo', 'Honorarios', 'Otro'] as const;
export interface Contrato { id: string; tipo: (typeof TIPOS_CONTRATO)[number]; inicio: string; termino: string; documento: string } // id = trabajador

const c = (id: string, tipo: Contrato['tipo'], inicio = '', termino = '', documento = ''): Contrato => ({ id, tipo, inicio, termino, documento });
export const contratoStore = createStore<Contrato>([
  c('t1', 'Indefinido', '2021-03-01', '', 'CT-0012'), c('t2', 'Indefinido', '2019-08-12', '', 'CT-0007'), c('t3', 'Plazo fijo', '2026-05-04', '2026-11-03', 'CT-0041'),
  c('t4', 'Indefinido', '2022-01-10', '', 'CT-0019'), c('t5', 'Plazo fijo', '2026-07-01', '2026-12-31', 'CT-0044'), c('t6', 'Indefinido', '2020-11-02', '', 'CT-0010'),
  c('t10', 'Plazo fijo', '2026-09-01', '2026-11-30', 'CT-0047'),
]);
export const diasContrato = (k: Contrato) => (k.termino ? Math.round((Date.parse(k.termino + 'T12:00:00Z') - Date.parse(HOY + 'T12:00:00Z')) / 86400000) : null);

export const RECARGO_HE = 0.5;
export interface Ajuste { id: string; anticipo: number; descuento: number } // id = mes|trabajador
export const ajusteStore = createStore<Ajuste>([{ id: '2026-10|t1', anticipo: 150000, descuento: 0 }, { id: '2026-10|t3', anticipo: 0, descuento: 35000 }]);

/** Borrador de haberes del mes: sueldo pactado más horas extra ejecutadas, menos anticipos y descuentos. No es una liquidación legal. */
export function borradorPago(trabId: string, mes: string, hes: HoraExtra[], ajustes: Ajuste[]) {
  const sueldo = SUELDO_SUPUESTO[trabId] ?? 0;
  const horasExtra = hes.filter((h) => h.trabId === trabId && h.estado === 'Ejecutada' && h.fecha.startsWith(mes)).reduce((a, h) => a + h.horas, 0);
  const montoExtra = Math.round(horasExtra * hhContractual(sueldo, horasMes(mes)) * (1 + RECARGO_HE));
  const a = ajustes.find((x) => x.id === `${mes}|${trabId}`);
  const anticipo = a?.anticipo ?? 0, descuento = a?.descuento ?? 0;
  return { sueldo, horasExtra, montoExtra, anticipo, descuento, total: sueldo + montoExtra - anticipo - descuento };
}
