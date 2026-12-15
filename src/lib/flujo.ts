import { createStore } from './store';
import { COT_SEED, RUTA, type Cotizacion } from './mock';
import { clienteStore, cotStore, cubStore, HOY, logEvent, otrStore, semaforo, uid } from './data';
import { totales } from './cotizar';

/* Flujo de cotización (spec V0.12.50): COT → OTR en 7 etapas con compuertas, y flujo corto para COTMAN y COTINT. */

export type TipoCot = 'COT' | 'COTMAN' | 'COTINT';
export const ETAPAS_COT = ['Comercial recibe', 'OT cubica', 'AD cotiza', 'OT revisa', 'Comercial: margen y oferta', 'Cliente decide', 'OTR'];
export const ETAPAS_INT = ['OT define la ruta', 'AD cotiza', 'OT revisa', 'Autorización interna'];
export const RESP_COT = ['Comercial', 'Oficina Técnica', 'Adquisiciones', 'Oficina Técnica', 'Comercial', 'Cliente', 'Sistema'];
export const RESP_INT = ['Oficina Técnica', 'Adquisiciones', 'Oficina Técnica', 'Gerencia'];

export interface EventoFlujo { fecha: string; texto: string; autor: string }
export interface FlujoCot {
  id: string; // = id de la cotización
  tipo: TipoCot;
  etapa: number; // 1…7 (COT) o 1…4 (COTMAN / COTINT; 5 = convertida)
  revision: number;
  informe: boolean; // informe técnico liberado
  otOk: Record<string, boolean>; // líneas revisadas por Oficina Técnica
  costoHuella?: string; // costo base conciliado
  ofertaHuella?: string; // oferta publicada
  vigenciaDias: number;
  vigenciaHasta?: string;
  decision?: 'Aceptada' | 'Rechazada';
  pedido?: string; // modificación o renovación solicitada por el cliente
  aperturas: number; // veces que el cliente abrió el portal
  historial: EventoFlujo[];
}

/** Hash corto y estable para detectar cambios en los datos que respaldan un costo o una oferta. */
const hash = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(16); };
export const huellaCosto = (c: Cotizacion) => hash(JSON.stringify([c.lineas.map((l) => [l.descripcion, l.cant, l.costo]), c.horas, c.tarifa, c.indirectos]));
export const huellaOferta = (c: Cotizacion) => hash(JSON.stringify([huellaCosto(c), c.margen, c.plazoDias]));

const ev = (texto: string, autor: string): EventoFlujo => ({ fecha: new Date().toISOString().slice(0, 16).replace('T', ' '), texto, autor });
const seed = (c: Cotizacion, f: Partial<FlujoCot>): FlujoCot => ({ id: c.id, tipo: 'COT', etapa: 1, revision: 0, informe: false, otOk: {}, vigenciaDias: 15, aperturas: 0, historial: [], ...f });
const todasOk = (c: Cotizacion) => Object.fromEntries(c.lineas.map((l) => [l.id, true]));

const [k1, k2, k3, k4, k5, k6] = COT_SEED;
export const flujoStore = createStore<FlujoCot>([
  seed(k1, { etapa: 6, informe: true, otOk: todasOk(k1), costoHuella: huellaCosto(k1), ofertaHuella: huellaOferta(k1), vigenciaDias: 15, vigenciaHasta: '2026-10-23', aperturas: 3, historial: [ev('Oferta publicada al cliente', 'Comercial')] }),
  seed(k2, { etapa: 7, informe: true, otOk: todasOk(k2), costoHuella: huellaCosto(k2), ofertaHuella: huellaOferta(k2), vigenciaHasta: '2026-10-24', decision: 'Aceptada', aperturas: 2, historial: [ev('El cliente aceptó la oferta', 'Cliente')] }),
  seed(k3, { etapa: 2, historial: [ev('Solicitud registrada', 'Comercial')] }),
  seed(k4, { etapa: 6, informe: true, otOk: todasOk(k4), costoHuella: huellaCosto(k4), ofertaHuella: huellaOferta(k4), vigenciaHasta: '2026-10-13', decision: 'Rechazada', aperturas: 1, historial: [ev('El cliente rechazó la oferta', 'Cliente')] }),
  seed(k5, { tipo: 'COTMAN', etapa: 2, historial: [ev('Ruta definida por Oficina Técnica', 'Oficina Técnica')] }),
  seed(k6, { tipo: 'COTINT', etapa: 3, otOk: todasOk(k6), historial: [ev('Precios recibidos de Adquisiciones', 'Adquisiciones')] }),
]);
export const flujoDe = (id: string) => flujoStore.get().find((f) => f.id === id);
export const nuevoFlujo = (c: Cotizacion, tipo: TipoCot = 'COT') => flujoStore.add(seed(c, { tipo, historial: [ev('Solicitud registrada', 'Comercial')] }));

export const etapasDe = (f: FlujoCot) => (f.tipo === 'COT' ? ETAPAS_COT : ETAPAS_INT);
export const respDe = (f: FlujoCot) => (f.tipo === 'COT' ? RESP_COT : RESP_INT);
export const ofertaVigente = (c: Cotizacion, f: FlujoCot) => !!f.ofertaHuella && f.ofertaHuella === huellaOferta(c);
export const costoConciliado = (c: Cotizacion, f: FlujoCot) => !!f.costoHuella && f.costoHuella === huellaCosto(c);
export const diasVigencia = (f: FlujoCot) => (f.vigenciaHasta ? Math.round((Date.parse(f.vigenciaHasta + 'T12:00:00Z') - Date.parse(HOY + 'T12:00:00Z')) / 86400000) : null);
/** Estado visible en la lista, derivado de la etapa. */
export const estadoCot = (f: FlujoCot): Cotizacion['estado'] => (f.decision === 'Rechazada' ? 'Rechazada' : f.etapa >= (f.tipo === 'COT' ? 7 : 5) ? 'Aprobada' : f.tipo === 'COT' && f.etapa === 6 ? 'Enviada' : 'Borrador');

/** Condiciones que faltan para pasar de la etapa actual a la siguiente. Lista vacía = puede avanzar. */
export function pendientes(c: Cotizacion, f: FlujoCot): string[] {
  const p: string[] = [];
  if (f.tipo === 'COT') {
    if (f.etapa === 1) { if (!c.titulo.trim()) p.push('Falta el nombre del trabajo.'); if (!c.clienteId) p.push('Falta el cliente.'); }
    if (f.etapa === 2) { if (!f.informe) p.push('Libera el informe técnico.'); if (!c.lineas.length) p.push('Agrega al menos una línea de material o servicio.'); }
    if (f.etapa === 3) { const sin = c.lineas.filter((l) => !(l.costo > 0)); if (sin.length) p.push(`${sin.length} línea(s) sin precio: ${sin.map((l) => l.descripcion).join(', ')}.`); if (!c.lineas.length) p.push('No hay líneas que cotizar.'); }
    if (f.etapa === 4) {
      const sin = c.lineas.filter((l) => !f.otOk[l.id]);
      if (sin.length) p.push(`${sin.length} línea(s) sin revisión de Oficina Técnica.`);
      if (!f.informe) p.push('El informe técnico no está liberado.');
      if (!costoConciliado(c, f)) p.push('Concilia el costo base.');
    }
    if (f.etapa === 5) {
      if (!(c.margen > 0 && c.margen < 100)) p.push('Define un margen entre 0 y 100 %.');
      if (!costoConciliado(c, f)) p.push('El costo base ya no está conciliado: cambiaron los datos.');
      if (!(f.vigenciaDias >= 1)) p.push('Indica los días de vigencia de la oferta.');
    }
  } else {
    if (f.etapa === 1 && !c.lineas.length) p.push('La ruta no tiene líneas de material o servicio.');
    if (f.etapa === 2) { const sin = c.lineas.filter((l) => !(l.costo > 0)); if (sin.length) p.push(`${sin.length} línea(s) sin precio.`); }
    if (f.etapa === 3) { if (c.lineas.some((l) => !f.otOk[l.id])) p.push('Hay líneas sin revisar por Oficina Técnica.'); if (!costoConciliado(c, f)) p.push('Concilia el costo.'); }
  }
  return p;
}

/** Registra un cambio en la cotización: si invalida el costo o la oferta, retrocede el flujo. */
export function sincronizar(c: Cotizacion): string | null {
  const f = flujoDe(c.id);
  if (!f) { nuevoFlujo(c, c.numero.startsWith('COTMAN') ? 'COTMAN' : c.numero.startsWith('COTINT') ? 'COTINT' : 'COT'); return null; }
  let msg: string | null = null;
  if (f.tipo === 'COT' && f.etapa >= 5 && f.etapa < 7 && f.costoHuella && !costoConciliado(c, f)) {
    flujoStore.update(f.id, { etapa: 4, ofertaHuella: undefined, vigenciaHasta: undefined, historial: [...f.historial, ev('Cambió el costo base: se invalidó la conciliación y la oferta', 'Sistema')] });
    msg = 'Cambiaron los costos: la oferta quedó invalidada y la cotización volvió a «OT revisa».';
  } else if (f.tipo === 'COT' && f.etapa === 6 && f.ofertaHuella && !ofertaVigente(c, f)) {
    flujoStore.update(f.id, { etapa: 5, ofertaHuella: undefined, vigenciaHasta: undefined, historial: [...f.historial, ev('Cambió la oferta: hay que volver a publicarla', 'Sistema')] });
    msg = 'La oferta publicada ya no coincide con los datos: hay que publicarla de nuevo.';
  }
  return msg;
}

const nota = (f: FlujoCot, texto: string, autor: string, extra: Partial<FlujoCot> = {}) => flujoStore.update(f.id, { ...extra, historial: [...(flujoDe(f.id)?.historial ?? f.historial), ev(texto, autor)] });

export const liberarInforme = (f: FlujoCot) => nota(f, 'Informe técnico liberado', 'Oficina Técnica', { informe: true });
export const marcarRevisada = (f: FlujoCot, lineaId: string, ok: boolean) => flujoStore.update(f.id, { otOk: { ...f.otOk, [lineaId]: ok } });
export const revisarTodas = (c: Cotizacion, f: FlujoCot) => nota(f, 'Líneas revisadas por Oficina Técnica', 'Oficina Técnica', { otOk: todasOk(c) });
export const conciliar = (c: Cotizacion, f: FlujoCot) => nota(f, `Costo base conciliado: ${totales(c).costo.toLocaleString('es-CL', { maximumFractionDigits: 0 })}`, 'Oficina Técnica', { costoHuella: huellaCosto(c) });

export function avanzar(c: Cotizacion, f: FlujoCot): string | null {
  const falta = pendientes(c, f);
  if (falta.length) return falta[0];
  const sig = f.etapa + 1;
  const e = etapasDe(f);
  if (f.tipo === 'COT' && f.etapa === 5) {
    flujoStore.update(f.id, { etapa: 6, ofertaHuella: huellaOferta(c), vigenciaHasta: sumarDias(HOY, f.vigenciaDias), pedido: undefined, decision: undefined, historial: [...f.historial, ev(`Oferta publicada (revisión ${f.revision}, vigencia ${f.vigenciaDias} días)`, 'Comercial')] });
    cotStore.update(c.id, { estado: 'Enviada' });
    logEvent(`Oferta ${c.numero} publicada al cliente`, 'cliente');
    return null;
  }
  nota(f, `${e[f.etapa - 1]} → ${e[sig - 1] ?? 'Convertida'}`, respDe(f)[f.etapa - 1], { etapa: sig });
  return null;
}
export const retroceder = (f: FlujoCot, motivo: string) => { if (f.etapa > 1) nota(f, `Devuelta a «${etapasDe(f)[f.etapa - 2]}»: ${motivo}`, respDe(f)[f.etapa - 1], { etapa: f.etapa - 1 }); };
export const fijarVigencia = (f: FlujoCot, dias: number) => flujoStore.update(f.id, { vigenciaDias: Math.max(1, dias) });

const sumarDias = (iso: string, n: number) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);

/** Decisión del cliente en el portal. */
export function decidirCliente(c: Cotizacion, f: FlujoCot, d: 'aceptar' | 'rechazar' | 'modificarTecnico' | 'modificarComercial' | 'renovar', texto = ''): string | null {
  if (f.etapa !== 6) return 'La oferta no está publicada.';
  const vigente = ofertaVigente(c, f) && (diasVigencia(f) ?? 0) >= 0;
  if (d === 'aceptar') {
    if (!vigente) return 'La oferta está vencida o ya no coincide: solicita una renovación.';
    nota(f, 'El cliente aceptó la oferta', 'Cliente', { etapa: 7, decision: 'Aceptada' });
    cotStore.update(c.id, { estado: 'Aprobada' });
    crearOtr(c);
    return null;
  }
  if (d === 'rechazar') { nota(f, `El cliente rechazó la oferta${texto ? `: ${texto}` : ''}`, 'Cliente', { decision: 'Rechazada' }); cotStore.update(c.id, { estado: 'Rechazada' }); return null; }
  if (d === 'renovar') { nota(f, 'El cliente pidió renovar la oferta', 'Cliente', { etapa: 5, pedido: 'Renovación', ofertaHuella: undefined, vigenciaHasta: undefined, revision: f.revision + 1 }); cotStore.update(c.id, { estado: 'Borrador' }); return null; }
  const tecnico = d === 'modificarTecnico';
  nota(f, `El cliente pidió una modificación ${tecnico ? 'técnica' : 'comercial'}${texto ? `: ${texto}` : ''}`, 'Cliente', {
    etapa: tecnico ? 2 : 5, revision: f.revision + 1, pedido: texto || 'Modificación', ofertaHuella: undefined, vigenciaHasta: undefined,
    ...(tecnico ? { informe: false, costoHuella: undefined, otOk: {} } : {}),
  });
  cotStore.update(c.id, { estado: 'Borrador' });
  return null;
}

/** Autorización interna de COTMAN / COTINT: crea la orden de mantención o proyecto interno. */
export function autorizarInterna(c: Cotizacion, f: FlujoCot): string | null {
  const falta = pendientes(c, f);
  if (f.etapa < 4) return 'Aún faltan etapas previas.';
  if (falta.length) return falta[0];
  nota(f, 'Autorización interna otorgada', 'Gerencia', { etapa: 5, decision: 'Aceptada' });
  cotStore.update(c.id, { estado: 'Aprobada' });
  crearOtr(c, f.tipo === 'COTMAN' ? 'MAN' : 'INT');
  return null;
}

/** Crea la OTR desde la cotización aprobada, con su cubicación inicial y la venta estimada. */
export function crearOtr(c: Cotizacion, prefijo = ''): string {
  const t = totales(c);
  const otrs = otrStore.get();
  const numero = Math.max(...otrs.map((o) => o.otr), 4500) + 1;
  const fin = sumarDias(HOY, c.plazoDias);
  const id = uid('o');
  const cli = clienteStore.get().find((x) => x.id === c.clienteId)?.nombre ?? 'CLIENTE';
  otrStore.add({
    id, otr: numero, titulo: `${prefijo ? prefijo + ' · ' : ''}${c.titulo.toUpperCase()}`, cliente: prefijo === 'INT' ? 'MAESTRANZA MENA (INTERNO)' : cli.toUpperCase(), area: 'Fabricación y Estructuras',
    hito: RUTA[0], etapa: 'ingreso', avance: 0, iq: 100, plazoDias: c.plazoDias, entrega: fin.split('-').reverse().join('-'), pendientes: ['Packing List', 'Carta Gantt'],
    semaforo: semaforo({ avance: 0, plazoDias: c.plazoDias }), inicio: HOY, fin, venta: prefijo === 'INT' ? undefined : t.venta, hhEst: c.horas, matEst: t.mat, cubPaso: 0,
  });
  c.lineas.forEach((l) => cubStore.add({ id: uid('l'), otrId: id, codigo: '', descripcion: l.descripcion, cant: l.cant, categoria: 'Otro', costo: l.costo }));
  cotStore.update(c.id, { otrId: id });
  logEvent(`Cotización ${c.numero} aprobada → OTR ${numero}`, 'otr', id);
  return id;
}
