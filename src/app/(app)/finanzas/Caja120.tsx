'use client';

import { useMemo, useState } from 'react';
import { SegmentedControl } from '@mantine/core';
import classes from '@/components/modulo.module.css';
import mine from './finanzas.module.css';
import { ESCENARIOS, HORIZONTE, diasEntre, simularCaja } from '@/lib/caja';
import { HOY } from '@/lib/data';
import { MovCaja, clp } from '@/lib/spec';

const dm = (iso: string) => iso.slice(8) + '-' + iso.slice(5, 7);
const W = 920, H = 260, PL = 62, PR = 12, PT = 12, PB = 26;

/** Saldo de caja día a día durante 120 días; la línea punteada es el escenario esperado y la sólida, el escenario elegido. */
export function Caja120({ caja }: { caja: MovCaja[] }) {
  const [esc, setEsc] = useState('conservador');
  const atraso = ESCENARIOS.find((e) => e.id === esc)?.atraso ?? 0;
  const base = useMemo(() => simularCaja(caja, 0), [caja]);
  const res = useMemo(() => simularCaja(caja, atraso), [caja, atraso]);
  const [hov, setHov] = useState<number | null>(null);

  const todos = [...base.dias, ...res.dias].map((d) => d.saldo);
  const max = Math.max(...todos, 1), min = Math.min(...todos, 0);
  const x = (i: number) => PL + (i / HORIZONTE) * (W - PL - PR);
  const y = (v: number) => PT + ((max - v) / (max - min || 1)) * (H - PT - PB);
  const linea = (ds: { saldo: number }[]) => ds.map((d, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(d.saldo).toFixed(1)}`).join(' ');
  const y0 = y(0);
  const ticks = [max, max / 2, 0, min < 0 ? min : null].filter((t): t is number => t !== null);
  const meses = res.dias.map((d, i) => ({ d, i })).filter(({ d }) => d.iso.endsWith('-01') || d.iso === HOY);
  const d = hov !== null ? res.dias[hov] : null;
  const delta = res.minimo - base.minimo;

  return (
    <>
      <section className={classes.panel}>
        <header>
          <h2>Caja diaria a {HORIZONTE} días</h2>
          <SegmentedControl size="xs" value={esc} onChange={setEsc} data={ESCENARIOS.map((e) => ({ value: e.id, label: e.nombre }))} aria-label="Escenario de atraso en los cobros" />
        </header>
        <div className="body" style={{ padding: '14px 18px' }}>
          <div className={mine.kp}>
            <div><span className="cap">Saldo mínimo</span><b className="num" data-neg={res.minimo < 0 || undefined}>{clp(res.minimo)}</b><small>el {dm(res.diaMinimo)}</small></div>
            <div><span className="cap">Días con caja negativa</span><b className="num" data-neg={res.diasNegativos > 0 || undefined}>{res.diasNegativos}</b><small>{res.primerNegativo ? `desde el ${dm(res.primerNegativo)}` : 'sin déficit'}</small></div>
            <div><span className="cap">Saldo a {HORIZONTE} días</span><b className="num">{clp(res.final)}</b><small>{res.final - base.final === 0 ? 'igual al esperado' : `${clp(res.final - base.final)} vs esperado`}</small></div>
            <div><span className="cap">Efecto del atraso</span><b className="num" data-neg={delta < 0 || undefined}>{delta === 0 ? '—' : clp(delta)}</b><small>en el saldo mínimo</small></div>
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} className={mine.chart} role="img" aria-label={`Saldo de caja diario a ${HORIZONTE} días. Mínimo ${clp(res.minimo)} el ${dm(res.diaMinimo)}.`}
            onMouseLeave={() => setHov(null)}
            onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const px = ((e.clientX - r.left) / r.width) * W; setHov(Math.max(0, Math.min(HORIZONTE, Math.round(((px - PL) / (W - PL - PR)) * HORIZONTE)))); }}>
            {min < 0 && <rect x={PL} y={y0} width={W - PL - PR} height={H - PB - y0} className={mine.neg} />}
            {ticks.map((t) => <g key={t}><line x1={PL} x2={W - PR} y1={y(t)} y2={y(t)} className={t === 0 ? mine.zero : mine.grid} /><text x={PL - 6} y={y(t) + 4} textAnchor="end" className={mine.tick}>{(t / 1e6).toFixed(0)} M</text></g>)}
            {meses.map(({ d: m, i }) => <text key={m.iso} x={x(i)} y={H - 8} textAnchor={i === 0 ? 'start' : 'middle'} className={mine.tick}>{i === 0 ? 'hoy' : dm(m.iso)}</text>)}
            {atraso > 0 && <path d={linea(base.dias)} className={mine.base} />}
            <path d={linea(res.dias)} className={mine.serie} />
            <circle cx={x(diasEntre(HOY, res.diaMinimo))} cy={y(res.minimo)} r={5} className={res.minimo < 0 ? mine.ptNeg : mine.pt} />
            {d && <g><line x1={x(hov!)} x2={x(hov!)} y1={PT} y2={H - PB} className={mine.cursor} /><circle cx={x(hov!)} cy={y(d.saldo)} r={4} className={mine.pt} /></g>}
          </svg>
          <div className={mine.lectura} aria-live="polite">
            {d ? <><b>{dm(d.iso)}</b> · saldo <b className="num">{clp(d.saldo)}</b>{d.mov.length > 0 && <> · {d.mov.map((m) => `${m.tipo === 'Ingreso' ? '+' : '−'}${clp(m.monto)} ${m.concepto}`).join(' · ')}</>}</> : <span className="cap">Pasa el mouse sobre el gráfico para ver el saldo y los movimientos de cada día.</span>}
          </div>
        </div>
      </section>
      <p className={classes.note}>{atraso === 0 ? 'Escenario esperado: todo se cobra y se paga en la fecha prevista.' : `Los cobros pendientes se retrasan ${atraso} días y los pagos se mantienen en su fecha. La línea punteada es el escenario esperado.`} Los movimientos proyectados ya vencidos se consideran hoy.</p>
    </>
  );
}
