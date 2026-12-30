import { createStore } from './store';
import { cotStore, HOY, logEvent, ocStore, uid } from './data';
import type { Otr } from './mock';
import { flujoStore } from './flujo';

/* Requerimientos de compra (Abastecimiento, spec V0.12.50): cada material o servicio pasa por estados con validaciones
   y una doble aprobación: Oficina Técnica revisa la oferta y Finanzas autoriza antes de emitir la OC. */

export type EstReq = 'porCotizar' | 'cotizado' | 'espera' | 'hacerOC' | 'ocEmitida' | 'transporte' | 'recibido' | 'rechazado';
export const FLUJO_REQ: EstReq[] = ['porCotizar', 'cotizado', 'espera', 'hacerOC', 'ocEmitida', 'transporte', 'recibido'];
export const EST_LABEL: Record<EstReq, string> = {
  porCotizar: 'Por cotizar', cotizado: 'Cotización recibida', espera: 'Esperando aprobación', hacerOC: 'Hacer OC', ocEmitida: 'OC emitida',
  transporte: 'En transporte', recibido: 'Recepción aprobada', rechazado: 'Recepción rechazada',
};
export const EST_RESP: Record<EstReq, string> = {
  porCotizar: 'Adquisiciones', cotizado: 'Oficina Técnica', espera: 'Finanzas', hacerOC: 'Adquisiciones', ocEmitida: 'Adquisiciones', transporte: 'Bodega', recibido: '—', rechazado: 'Adquisiciones',
};
export interface Oferta { id: string; proveedorId: string; precio: number; vigenciaHasta: string; estado: 'pendiente' | 'aprobada' | 'devuelta'; nota?: string }
export interface Requerimiento {
  id: string; otrId: string; descripcion: string; cant: number; origen: 'compra' | 'stock'; estado: EstReq;
  ofertas: Oferta[]; ofertaOk?: string; autHuella?: string; ocNumero?: string; transporte?: 'propio' | 'externo'; motivo?: string;
  historial: { fecha: string; texto: string }[];
  /** Tipo de expediente de origen: orden de trabajo, mantención, proyecto interno o cotización. */
  tipo: TipoExp; exp?: string; prioridad: 'P0' | 'P1' | 'P2' | 'P3'; necesidad: string;
}
export type TipoExp = 'OTR' | 'MAN' | 'INT' | 'COT';
export const TIPO_LABEL: Record<TipoExp, string> = { OTR: 'Compras OTR', MAN: 'Mantenimiento', INT: 'Proyectos internos', COT: 'Cotizaciones (COT)' };

const hash = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(16); };
const ofertaDe = (r: Requerimiento) => r.ofertas.find((o) => o.id === r.ofertaOk);
/** Huella de lo que Finanzas autoriza: material, cantidad y precio de la oferta elegida. */
export const huellaReq = (r: Requerimiento) => hash(JSON.stringify([r.descripcion, r.cant, ofertaDe(r)?.precio ?? 0, ofertaDe(r)?.proveedorId]));
export const autorizadoVigente = (r: Requerimiento) => !!r.autHuella && r.autHuella === huellaReq(r);
export const montoReq = (r: Requerimiento) => (ofertaDe(r)?.precio ?? 0) * r.cant;

const h = (texto: string) => ({ fecha: HOY, texto });
const of = (id: string, proveedorId: string, precio: number, estado: Oferta['estado'] = 'pendiente', hasta = '2026-11-05'): Oferta => ({ id, proveedorId, precio, vigenciaHasta: hasta, estado });
const mk = (r: Partial<Requerimiento> & Pick<Requerimiento, 'id' | 'otrId' | 'descripcion' | 'cant'>): Requerimiento => ({ origen: 'compra', estado: 'porCotizar', ofertas: [], historial: [h('Requerimiento creado')], tipo: 'OTR', prioridad: 'P2', necesidad: '2026-11-10', ...r });
const aut = (r: Requerimiento) => ({ ...r, autHuella: huellaReq(r) });

export const reqStore = createStore<Requerimiento>([
  aut(mk({ id: 'rq1', otrId: 'o1', descripcion: 'Plancha A36 10×1500×3000', cant: 4, estado: 'recibido', ofertas: [of('of1', 'p1', 412000, 'aprobada')], ofertaOk: 'of1', ocNumero: 'OC-8841', transporte: 'externo' })),
  aut(mk({ id: 'rq2', otrId: 'o1', descripcion: 'Ángulo laminado 80×80×6', cant: 12, estado: 'transporte', ofertas: [of('of2', 'p1', 40700, 'aprobada')], ofertaOk: 'of2', ocNumero: 'OC-8860', transporte: 'externo' })),
  aut(mk({ id: 'rq3', otrId: 'o1', descripcion: 'Perno M20×80 galv. 8.8', cant: 60, estado: 'ocEmitida', ofertas: [of('of3', 'p2', 1600, 'aprobada')], ofertaOk: 'of3', ocNumero: 'OC-8861' })),
  aut(mk({ id: 'rq4', otrId: 'o4', descripcion: 'Canal 150×75×6', cant: 8, estado: 'hacerOC', ofertas: [of('of4', 'p1', 70330, 'aprobada')], ofertaOk: 'of4' })),
  mk({ id: 'rq5', otrId: 'o2', descripcion: 'Electrodo E7018 4 mm', cant: 40, estado: 'espera', ofertas: [of('of5', 'p4', 3900, 'aprobada')], ofertaOk: 'of5' }),
  mk({ id: 'rq6', otrId: 'o2', descripcion: 'Pintura epóxica RAL 7035', cant: 12, estado: 'cotizado', ofertas: [of('of6', 'p2', 28500), of('of7', 'p3', 26900)] }),
  mk({ id: 'rq7', otrId: 'o3', descripcion: 'Disco de corte 7"', cant: 30, estado: 'porCotizar' }),
  mk({ id: 'rq8', otrId: 'o5', descripcion: 'Manga válvula pinch 12×750 mm', cant: 1, estado: 'rechazado', ofertas: [of('of8', 'p3', 2998908, 'aprobada')], ofertaOk: 'of8', ocNumero: 'OC-8852', transporte: 'externo', motivo: 'Diámetro incorrecto respecto del plano.' }),
  mk({ id: 'rq10', otrId: '', tipo: 'MAN', exp: 'MAN-2026-014 · Enrolladora de planta', prioridad: 'P1', necesidad: '2026-10-23', descripcion: 'Rodamiento 6310 2RS', cant: 4, estado: 'porCotizar' }),
  mk({ id: 'rq11', otrId: '', tipo: 'MAN', exp: 'MAN-2026-014 · Enrolladora de planta', prioridad: 'P1', necesidad: '2026-10-25', descripcion: 'Correa de transmisión B68', cant: 2, estado: 'cotizado', ofertas: [of('of10', 'p2', 18500), of('of11', 'p3', 17200)] }),
  mk({ id: 'rq12', otrId: '', tipo: 'INT', exp: 'INT-2026-003 · Línea de granallado', prioridad: 'P3', necesidad: '2026-11-20', descripcion: 'Granalla de acero S330', cant: 500, estado: 'porCotizar' }),
  mk({ id: 'rq13', otrId: '', tipo: 'COT', exp: 'COT-2026-124 · Reparación testeras', prioridad: 'P2', necesidad: '2026-10-30', descripcion: 'Plancha antidesgaste 20 mm (para cotizar)', cant: 4, estado: 'cotizado', ofertas: [of('of12', 'p1', 538900)] }),
  aut(mk({ id: 'rq9', otrId: 'o11', descripcion: 'Barra SAE 1045 Ø80 (stock)', cant: 6, origen: 'stock', estado: 'hacerOC', ofertas: [of('of9', 'p1', 0, 'aprobada')], ofertaOk: 'of9' })),
]);

const nota = (r: Requerimiento, texto: string, extra: Partial<Requerimiento> = {}) => reqStore.update(r.id, { ...extra, historial: [...(reqStore.get().find((x) => x.id === r.id)?.historial ?? r.historial), h(texto)] });

export function agregarOferta(r: Requerimiento, proveedorId: string, precio: number, dias: number): string | null {
  if (!(precio > 0)) return 'Indica el precio unitario.';
  if (!proveedorId) return 'Elige el proveedor.';
  if (r.ofertas.some((o) => o.proveedorId === proveedorId && o.precio === precio)) return 'Esa oferta ya está registrada.';
  const hasta = new Date(Date.parse(HOY + 'T12:00:00Z') + Math.max(1, dias) * 86400000).toISOString().slice(0, 10);
  nota(r, `Oferta recibida: ${precio.toLocaleString('es-CL')} c/u`, { ofertas: [...r.ofertas, { id: uid('of'), proveedorId, precio, vigenciaHasta: hasta, estado: 'pendiente' }], estado: r.estado === 'porCotizar' ? 'cotizado' : r.estado });
  return null;
}
/** Oficina Técnica aprueba una oferta (pasa a Esperando aprobación) o la devuelve con una nota. */
export function revisarOferta(r: Requerimiento, ofertaId: string, aprobar: boolean, texto: string): string | null {
  if (r.estado !== 'cotizado') return 'Solo se revisan ofertas en «Cotización recibida».';
  const o = r.ofertas.find((x) => x.id === ofertaId);
  if (!o) return 'La oferta no existe.';
  if (o.vigenciaHasta < HOY) return 'La oferta está vencida: pide una nueva.';
  if (!aprobar) {
    if (!texto.trim()) return 'Explica por qué se devuelve la oferta.';
    nota(r, `Oferta devuelta: ${texto.trim()}`, { ofertas: r.ofertas.map((x) => (x.id === ofertaId ? { ...x, estado: 'devuelta', nota: texto.trim() } : x)) });
    return null;
  }
  nota(r, 'Oficina Técnica aprobó una oferta', { ofertaOk: ofertaId, ofertas: r.ofertas.map((x) => (x.id === ofertaId ? { ...x, estado: 'aprobada' } : x.estado === 'aprobada' ? { ...x, estado: 'pendiente' } : x)), estado: 'espera', autHuella: undefined });
  return null;
}
/** Finanzas autoriza con la huella exacta; si el material, la cantidad o el precio cambian, hay que volver a autorizar. */
export function autorizar(r: Requerimiento): string | null {
  if (r.estado !== 'espera') return 'El requerimiento no está esperando aprobación.';
  if (!ofertaDe(r)) return 'No hay una oferta aprobada por Oficina Técnica.';
  nota(r, `Finanzas autorizó ${montoReq(r).toLocaleString('es-CL')}`, { autHuella: huellaReq(r), estado: 'hacerOC' });
  return null;
}
export function emitirOC(r: Requerimiento, numero: string): string | null {
  if (r.estado !== 'hacerOC') return 'El requerimiento no está en «Hacer OC».';
  if (r.origen === 'compra' && !autorizadoVigente(r)) return 'La autorización de Finanzas ya no coincide con lo que se compra: pídela de nuevo.';
  let n = numero.trim();
  if (r.origen === 'compra' && !n) {
    const max = Math.max(8860, ...ocStore.get().map((o) => Number(o.numero.replace(/\D/g, '')) || 0));
    n = `OC-${max + 1}`;
    const o = ofertaDe(r)!;
    ocStore.add({ id: uid('oc'), numero: n, proveedorId: o.proveedorId, estado: 'Enviada', fecha: HOY, otrId: r.otrId || undefined, lineas: [{ id: uid('ol'), descripcion: r.descripcion, cant: r.cant, recibida: 0, precio: o.precio }] });
  }
  nota(r, r.origen === 'stock' ? 'Se despachará desde el stock' : `OC emitida ${n}`, { ocNumero: n || undefined, estado: 'ocEmitida' });
  return null;
}
export function despachar(r: Requerimiento, tipo: 'propio' | 'externo' | null): string | null {
  if (r.estado !== 'ocEmitida') return 'El requerimiento no tiene OC emitida.';
  if (!tipo) return 'Indica si el transporte es propio o externo.';
  nota(r, `En transporte (${tipo})`, { transporte: tipo, estado: 'transporte' });
  return null;
}
export function recepcionar(r: Requerimiento, ok: boolean, motivo: string): string | null {
  if (r.estado !== 'transporte') return 'El material no está en transporte.';
  if (!ok && !motivo.trim()) return 'El rechazo exige un motivo.';
  nota(r, ok ? 'Recepción aprobada' : `Recepción rechazada: ${motivo.trim()}`, { estado: ok ? 'recibido' : 'rechazado', motivo: ok ? undefined : motivo.trim() });
  logEvent(`Requerimiento «${r.descripcion}»: ${ok ? 'recepción aprobada' : 'recepción rechazada'}`, 'stock', r.otrId || undefined);
  return null;
}
/** Un rechazo vuelve a cotizar el requerimiento. */
export const reabrir = (r: Requerimiento) => nota(r, 'Reabierto para cotizar de nuevo', { estado: 'porCotizar', ofertas: [], ofertaOk: undefined, autHuella: undefined, ocNumero: undefined, transporte: undefined, motivo: undefined });
/** Cambiar la cantidad invalida la autorización de Finanzas. */
export const cambiarCantidad = (r: Requerimiento, cant: number) => nota(r, `Cantidad cambiada a ${cant}`, { cant });

/* ---------- 11 etapas de una OTR ---------- */
export const ETAPAS_OTR = ['COT', 'OT cubica', 'AD cotiza', 'OT revisa', 'Oferta', 'Cliente', 'OTR', 'Finanzas', 'OC', 'Transporte', 'Recepción'];
export interface EtapaOtr { nombre: string; resp: string; estado: 'ok' | 'pend' | 'espera'; pendientes: number }
export function etapasOtr(o: Otr): { etapas: EtapaOtr[]; nota?: string } {
  const cot = cotStore.get().find((c) => c.otrId === o.id);
  const f = cot ? flujoStore.get().find((x) => x.id === cot.id) : undefined;
  const reqs = reqStore.get().filter((r) => r.otrId === o.id);
  const cuenta = (e: EstReq) => reqs.filter((r) => r.estado === e).length;
  const resp = ['Comercial', 'Oficina Técnica', 'Adquisiciones', 'Oficina Técnica', 'Comercial', 'Cliente', 'Sistema', 'Finanzas', 'Adquisiciones', 'Adquisiciones', 'Bodega'];
  const comerciales: EtapaOtr[] = ETAPAS_OTR.slice(0, 7).map((nombre, i) => ({ nombre, resp: resp[i], estado: 'ok', pendientes: 0 }));
  const compras = (): EtapaOtr[] => [
    ['Finanzas', cuenta('espera')], ['OC', cuenta('hacerOC')], ['Transporte', cuenta('ocEmitida')], ['Recepción', cuenta('transporte')],
  ].map(([nombre, n], i) => ({ nombre: nombre as string, resp: resp[7 + i], estado: (n as number) > 0 ? 'pend' : reqs.length ? 'ok' : 'espera', pendientes: n as number }));
  if (cot && f && f.tipo === 'COT') {
    comerciales.forEach((e, i) => { e.estado = i + 1 < f.etapa ? 'ok' : i + 1 === f.etapa ? 'pend' : 'espera'; e.pendientes = e.estado === 'pend' ? 1 : 0; });
    if (f.etapa >= 7) comerciales[6].estado = 'ok';
  }
  return { etapas: [...comerciales, ...compras()], nota: cot ? undefined : 'Sin cotización registrada: orden anterior al flujo de cotizaciones.' };
}
