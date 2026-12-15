import { HOY, cfg } from './data';
import { sumaDias } from './procesos';
import { MovCaja, SALDO_INICIAL } from './spec';

/* Caja diaria a 120 días con escenarios de atraso en los cobros (Finanzas, spec V0.12.50). */
export const HORIZONTE = 120;
export const ESCENARIOS = [
  { id: 'esperado', nombre: 'Esperado', atraso: 0 },
  { id: 'conservador', nombre: 'Cobros +15 d', atraso: 15 },
  { id: 'critico', nombre: 'Cobros +30 d', atraso: 30 },
  { id: 'extremo', nombre: 'Cobros +45 d', atraso: 45 },
] as const;

export interface DiaCaja { iso: string; saldo: number; mov: MovCaja[] }
export interface ResultadoCaja {
  dias: DiaCaja[]; minimo: number; diaMinimo: string; diasNegativos: number; primerNegativo: string | null; final: number;
}
const diff = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);

/** Los proyectados vencidos caen hoy. Solo los ingresos se atrasan: los pagos se mantienen en su fecha. */
export function simularCaja(caja: MovCaja[], atrasoCobro: number): ResultadoCaja {
  const base = SALDO_INICIAL + caja.filter((m) => m.estado === 'Liquidado').reduce((a, m) => a + (m.tipo === 'Ingreso' ? m.monto : -m.monto), 0);
  const fechaEf = (m: MovCaja) => { const f = m.fecha < HOY ? HOY : m.fecha; return m.tipo === 'Ingreso' ? sumaDias(f, atrasoCobro) : f; };
  const proy = caja.filter((m) => m.estado === 'Proyectado').map((m) => ({ m, f: fechaEf(m) }));
  const dias: DiaCaja[] = [];
  let saldo = base, minimo = base, diaMinimo = HOY, diasNeg = 0, primer: string | null = null;
  for (let d = 0; d <= HORIZONTE; d++) {
    const iso = sumaDias(HOY, d);
    const mov = proy.filter((x) => x.f === iso).map((x) => x.m);
    saldo += mov.reduce((a, m) => a + (m.tipo === 'Ingreso' ? m.monto : -m.monto), 0);
    dias.push({ iso, saldo, mov });
    if (saldo < minimo) { minimo = saldo; diaMinimo = iso; }
    if (saldo < 0) { diasNeg++; primer ??= iso; }
  }
  return { dias, minimo, diaMinimo, diasNegativos: diasNeg, primerNegativo: primer, final: saldo };
}

/** Resumen contable referencial por mes: neto, IVA débito y crédito. Las planillas y los impuestos no llevan IVA. */
export function resumenMensual(caja: MovCaja[]) {
  const iva = cfg().iva / 100;
  const meses = new Map<string, { mes: string; ing: number; egr: number; ivaDeb: number; ivaCred: number }>();
  for (const m of caja) {
    const mes = m.fecha.slice(0, 7);
    const r = meses.get(mes) ?? { mes, ing: 0, egr: 0, ivaDeb: 0, ivaCred: 0 };
    const conIva = !['Planilla', 'Impuestos'].includes(m.referencia);
    if (m.tipo === 'Ingreso') { r.ing += m.monto; if (conIva) r.ivaDeb += m.monto * iva; }
    else { r.egr += m.monto; if (conIva) r.ivaCred += m.monto * iva; }
    meses.set(mes, r);
  }
  return [...meses.values()].sort((a, b) => a.mes.localeCompare(b.mes));
}
export const diasEntre = diff;
