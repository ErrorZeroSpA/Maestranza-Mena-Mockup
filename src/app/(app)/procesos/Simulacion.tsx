'use client';

import { useState } from 'react';
import { Button, NumberInput, Select } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import {
  costoRuta, Cuenta, cuentaDe, Escenario, impacto, Importancia, ordenar, precio, PRIORIDAD, Prioridad, Ruta, simularRuta, TASA_ANUAL,
} from '@/lib/cubicacion';
import { HOY, isoToDmy } from '@/lib/data';
import { procStore } from '@/lib/procesos';
import { clp } from '@/lib/spec';
import mod from '@/components/modulo.module.css';
import classes from './procesos-config.module.css';

const RECARGO: Record<Prioridad, number> = { P3: 1, P2: 1.1, P1: 1.25 };

export function Simulacion({ ruta }: { ruta: Ruta }) {
  const procs = procStore.use();
  const [desde, setDesde] = useState(HOY);
  const [margen, setMargen] = useState(20);
  const [recargo, setRecargo] = useState(RECARGO);
  const [res, setRes] = useState<{ firma: string; escenarios: Escenario[] } | null>(null);
  const [sel, setSel] = useState<Prioridad>('P3');
  const [cuentas, setCuentas] = useState<Record<number, Cuenta>>({});
  const { errores } = ordenar(ruta.pasos);
  const firma = JSON.stringify([ruta.pasos, desde, procs.map((p) => [p.id, p.w0, p.dur, p.pct])]);
  const base = costoRuta(ruta.pasos);
  const cuenta = (otr: number) => cuentas[otr] ?? cuentaDe(otr);
  const costoImpacto = (e: Escenario) => e.afectadas.reduce((s, a) => s + impacto(cuenta(a.otr), a.dias, a.tarde).total, 0);
  const precioDe = (e: Escenario) => precio(base * recargo[e.prioridad] + costoImpacto(e), 0, margen, 'U1', 'E2').precio;
  const elegido = res?.escenarios.find((e) => e.prioridad === sel);
  const num = (otr: number, k: 'saldo' | 'fabricacion' | 'multaDia' | 'extraDia', label: string) => (
    <NumberInput size="xs" w={110} min={0} hideControls thousandSeparator="." decimalSeparator="," prefix="$" aria-label={`${label} OTR ${otr}`} value={cuenta(otr)[k]}
      onChange={(v) => setCuentas({ ...cuentas, [otr]: { ...cuenta(otr), [k]: Number(v) || 0 } })} />
  );

  return (
    <>
      <div className={classes.barra}>
        <DateInput label="Inicio de búsqueda" w={160} valueFormat="DD-MM-YYYY" minDate={HOY} value={desde} onChange={(v) => v && setDesde(v)} />
        <NumberInput label="Margen (%)" w={110} min={0} max={80} value={margen} onChange={(v) => setMargen(Number(v) || 0)} />
        {(['P2', 'P1'] as const).map((p) => (
          <NumberInput key={p} label={`Recargo ${p} (factor)`} w={140} min={1} step={0.05} decimalScale={2} value={recargo[p]} onChange={(v) => setRecargo({ ...recargo, [p]: Number(v) || 1 })} />
        ))}
        <Button color="forja" disabled={errores.length > 0} onClick={() => setRes({ firma, escenarios: (['P3', 'P2', 'P1'] as const).map((p) => simularRuta(ruta.pasos, desde, p, procs)) })}>Simular tres escenarios</Button>
      </div>
      {errores.length > 0 && <p className={classes.alerta}>Corrige la línea de procesos antes de simular: {errores.join(' ')}</p>}
      {res && res.firma !== firma && <p className={classes.alerta} role="status">La línea, la fecha o el plan cambiaron. Vuelve a simular.</p>}
      {res && (
        <div className={classes.escenarios} role="radiogroup" aria-label="Escenario">
          {res.escenarios.map((e) => (
            <button key={e.prioridad} type="button" role="radio" aria-checked={sel === e.prioridad} data-on={sel === e.prioridad || undefined} onClick={() => setSel(e.prioridad)}>
              <span className="cap">{e.prioridad} · {PRIORIDAD[e.prioridad].nombre}</span>
              <b className="num">{isoToDmy(e.termino)}</b>
              <span className="num">{clp(precioDe(e))} neto</span>
              <small>{e.movidos} proceso(s) movidos · {e.afectadas.length} OTR atrasadas · impacto {clp(Math.round(costoImpacto(e)))}</small>
              <small>{PRIORIDAD[e.prioridad].regla}</small>
            </button>
          ))}
        </div>
      )}
      {elegido && (
        <>
          <section className={mod.panel}>
            <header><h2>Impacto económico del atraso · {elegido.prioridad}</h2><span className="cap">tasa anual {TASA_ANUAL} %</span></header>
            <div className={mod.scroll}>
              <table className={mod.tbl}>
                <thead><tr><th>OTR</th><th className={mod.r}>Impacto total</th><th>Entrega</th><th>Saldo por cobrar</th><th>Costo de fabricación</th><th>Importancia</th><th>Multa por día</th><th>Extra por día</th><th className={mod.r}>Financiero</th><th className={mod.r}>Confianza y otros</th></tr></thead>
                <tbody>
                  {elegido.afectadas.map((a) => {
                    const i = impacto(cuenta(a.otr), a.dias, a.tarde);
                    return (
                      <tr key={a.otr}>
                        <td style={{ whiteSpace: 'nowrap' }}><b className="num">{a.otr}</b><small>+{a.dias} d · {a.tarde} d fuera de plazo</small></td>
                        <td className={`${mod.r} num`}><b>{clp(Math.round(i.total))}</b></td>
                        <td className="num" style={{ whiteSpace: 'nowrap' }}>{isoToDmy(a.antes)}<small>pasa a {isoToDmy(a.despues)}</small></td>
                        <td>{num(a.otr, 'saldo', 'Saldo')}</td>
                        <td>{num(a.otr, 'fabricacion', 'Costo de fabricación')}</td>
                        <td><Select size="xs" w={100} allowDeselect={false} aria-label={`Importancia OTR ${a.otr}`} value={cuenta(a.otr).importancia} data={['baja', 'media', 'alta']}
                          onChange={(v) => v && setCuentas({ ...cuentas, [a.otr]: { ...cuenta(a.otr), importancia: v as Importancia } })} /></td>
                        <td>{num(a.otr, 'multaDia', 'Multa por día')}</td>
                        <td>{num(a.otr, 'extraDia', 'Extra por día')}</td>
                        <td className={`${mod.r} num`}>{clp(Math.round(i.financiero))}</td>
                        <td className={`${mod.r} num`}>{clp(Math.round(i.confianza + i.multa + i.extra))}</td>
                      </tr>
                    );
                  })}
                  {!elegido.afectadas.length && <tr><td colSpan={10} className={mod.muted}>Este escenario no atrasa ninguna OTR.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
          <section className={mod.panel}>
            <header><h2>Programa propuesto · {elegido.prioridad}</h2><span className="cap">{isoToDmy(elegido.inicio)} a {isoToDmy(elegido.termino)}</span></header>
            <div className={mod.scroll}>
              <table className={mod.tbl}>
                <thead><tr><th>Proceso</th><th>Inicio</th><th>Término</th></tr></thead>
                <tbody>{elegido.pasos.map((p) => <tr key={p.id}><td><b>{p.nombre}</b><small>{p.id}</small></td><td className="num">{isoToDmy(p.inicio)}</td><td className="num">{isoToDmy(p.termino)}</td></tr>)}</tbody>
              </table>
            </div>
          </section>
        </>
      )}
      <p className={mod.note}>Simulación sobre una copia: no publica en el Gantt ni reserva personas. Capacidad por taller, saldos y costos son supuestos. Precio = (costo base × recargo + impacto) ÷ (1 − margen).</p>
    </>
  );
}
