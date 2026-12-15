'use client';

import { useMemo } from 'react';
import { Button, Tabs } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { PageHead } from '@/components/PageHead';
import classes from '@/components/modulo.module.css';
import { HOY, diasHasta, logEvent, ocStore, otrStore, provStore } from '@/lib/data';
import { createStore } from '@/lib/store';
import { usePerm } from '@/lib/roles';
import { SALDO_INICIAL, cajaStore, clp } from '@/lib/spec';
import { resumenMensual } from '@/lib/caja';
import { procStore, hhTrab } from '@/lib/procesos';
import { montoReq, reqStore } from '@/lib/requerimientos';
import { Caja120 } from './Caja120';
import mine from './finanzas.module.css';

const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const nombreMes = (ym: string) => `${MES[Number(ym.slice(5)) - 1]} ${ym.slice(0, 4)}`;

const TARIFA_HH = 15000;
const autStore = createStore<{ id: string }>([{ id: 'oc1' }, { id: 'oc2' }]);
const dmy = (iso: string) => iso.split('-').reverse().join('-');

export default function FinanzasPage() {
  const edita = usePerm()('fin.edit');
  const caja = cajaStore.use();
  const ocs = ocStore.use();
  const provs = provStore.use();
  const otrs = otrStore.use();
  const aut = autStore.use();
  const procs = procStore.use();
  const reqs = reqStore.use();
  const resumen = useMemo(() => resumenMensual(caja), [caja]);

  const liq = caja.filter((m) => m.estado === 'Liquidado');
  const saldo = SALDO_INICIAL + liq.reduce((a, m) => a + (m.tipo === 'Ingreso' ? m.monto : -m.monto), 0);
  const cobrar = caja.filter((m) => m.estado === 'Proyectado' && m.tipo === 'Ingreso').reduce((a, m) => a + m.monto, 0);
  const pagar = caja.filter((m) => m.estado === 'Proyectado' && m.tipo === 'Egreso').reduce((a, m) => a + m.monto, 0);
  const proy = saldo + cobrar - pagar;

  // Proyección a 8 semanas desde HOY.
  const semanas = useMemo(() => Array.from({ length: 8 }, (_, i) => {
    const mov = caja.filter((m) => m.estado === 'Proyectado' && Math.floor(diasHasta(m.fecha) / 7) === i);
    return { i, ing: mov.filter((m) => m.tipo === 'Ingreso').reduce((a, m) => a + m.monto, 0), egr: mov.filter((m) => m.tipo === 'Egreso').reduce((a, m) => a + m.monto, 0) };
  }), [caja]);
  const maxSem = Math.max(1, ...semanas.flatMap((s) => [s.ing, s.egr]));

  const rent = otrs.filter((o) => o.venta).map((o) => {
    const costo = (o.matEst ?? 0) + (o.hhEst ?? 0) * TARIFA_HH;
    return { o, costo, margen: (o.venta ?? 0) - costo, pct: o.venta ? Math.round((((o.venta ?? 0) - costo) / (o.venta ?? 1)) * 100) : 0 };
  });
  const totOc = (id: string) => ocs.find((o) => o.id === id)?.lineas.reduce((a, l) => a + l.cant * l.precio, 0) ?? 0;
  const pendientes = ocs.filter((o) => o.estado !== 'Recibida');

  const liquidar = (id: string) => {
    const m = caja.find((x) => x.id === id);
    if (!m) return;
    cajaStore.update(id, { estado: 'Liquidado', fecha: HOY });
    logEvent(`Finanzas: ${m.tipo === 'Ingreso' ? 'cobro' : 'pago'} liquidado · ${m.concepto}`, 'otr');
    notifications.show({ title: m.tipo === 'Ingreso' ? 'Cobro liquidado' : 'Pago liquidado', message: `${clp(m.monto)} · ${m.referencia}`, color: 'teal' });
  };
  const autorizar = (id: string) => {
    autStore.add({ id });
    const oc = ocs.find((o) => o.id === id);
    if (oc) logEvent(`Finanzas autorizó ${oc.numero} por ${clp(totOc(id))}`, 'stock');
    notifications.show({ title: 'Compra autorizada', message: 'Adquisiciones puede emitir la orden de compra.', color: 'teal' });
  };

  return (
    <>
      <PageHead title="Finanzas" sub="Flujo de caja, rentabilidad por OTR y autorización de compras · montos netos sin IVA" />
      <div className={classes.kpis}>
        <div><span className="cap">Saldo en caja</span><b className="num">{clp(saldo)}</b><small>liquidado a la fecha</small></div>
        <div data-good><span className="cap">Por cobrar</span><b className="num">{clp(cobrar)}</b><small>ingresos proyectados</small></div>
        <div><span className="cap">Por pagar</span><b className="num">{clp(pagar)}</b><small>egresos proyectados</small></div>
        <div data-hot={proy < 0 || undefined}><span className="cap">Saldo proyectado</span><b className="num">{clp(proy)}</b><small>{proy < 0 ? 'déficit de caja' : 'si todo se cumple'}</small></div>
      </div>

      <Tabs defaultValue="caja" keepMounted={false}>
        <Tabs.List mb="md">
          <Tabs.Tab value="caja">Flujo de caja</Tabs.Tab>
          <Tabs.Tab value="c120">Caja a 120 días</Tabs.Tab>
          <Tabs.Tab value="cont">Resumen contable</Tabs.Tab>
          <Tabs.Tab value="rent">Rentabilidad por OTR</Tabs.Tab>
          <Tabs.Tab value="aut">Autorización de compras</Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="caja">
          <section className={classes.panel}>
            <header><h2>Proyección a 8 semanas</h2><span className="cap"><i style={{ color: 'var(--mm-ok)' }}>■</i> ingresos · <i style={{ color: 'var(--mm-crit)' }}>■</i> egresos</span></header>
            <div className="body" style={{ padding: '16px 18px' }}>
              <div className={classes.bars}>
                {semanas.map((s) => (
                  <div key={s.i} className={classes.bar}>
                    <div className={classes.col}>
                      <div className={classes.in} style={{ height: `${(s.ing / maxSem) * 150}px` }} title={`Ingresos ${clp(s.ing)}`} />
                      <div className={classes.out} style={{ height: `${(s.egr / maxSem) * 150}px` }} title={`Egresos ${clp(s.egr)}`} />
                    </div>
                    <span>{s.i === 0 ? 'Esta sem.' : `Sem +${s.i}`}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
          <section className={classes.panel}>
            <header><h2>Movimientos</h2></header>
            <div className={classes.scroll}>
              <table className={classes.tbl}>
                <thead><tr><th>Fecha</th><th>Concepto</th><th>Referencia</th><th className={classes.r}>Monto</th><th>Estado</th><th /></tr></thead>
                <tbody>
                  {[...caja].sort((a, b) => a.fecha.localeCompare(b.fecha)).map((m) => (
                    <tr key={m.id}>
                      <td className="num">{dmy(m.fecha)}</td><td>{m.concepto}</td><td>{m.referencia}</td>
                      <td className={`${classes.r} num ${m.tipo === 'Ingreso' ? classes.pos : classes.neg}`}>{m.tipo === 'Ingreso' ? '+' : '−'}{clp(m.monto)}</td>
                      <td><span className={classes.chip} data-tone={m.estado === 'Liquidado' ? 'ok' : 'warn'}>{m.estado}</span></td>
                      <td className={classes.r}>{edita && m.estado === 'Proyectado' && <Button size="compact-xs" variant="default" onClick={() => liquidar(m.id)}>Liquidar</Button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </Tabs.Panel>

        <Tabs.Panel value="c120"><Caja120 caja={caja} /></Tabs.Panel>

        <Tabs.Panel value="cont">
          <section className={classes.panel}>
            <div className={classes.scroll}>
              <table className={classes.tbl}>
                <thead><tr><th>Mes</th><th className={classes.r}>Ingresos netos</th><th className={classes.r}>Egresos netos</th><th className={classes.r}>Resultado</th><th className={classes.r}>IVA débito</th><th className={classes.r}>IVA crédito</th><th className={classes.r}>IVA a pagar</th></tr></thead>
                <tbody>
                  {resumen.map((r) => (
                    <tr key={r.mes}>
                      <td><b>{nombreMes(r.mes)}</b></td>
                      <td className={`${classes.r} num ${classes.pos}`}>{clp(r.ing)}</td><td className={`${classes.r} num ${classes.neg}`}>{clp(r.egr)}</td>
                      <td className={`${classes.r} num ${r.ing - r.egr >= 0 ? classes.pos : classes.neg}`}>{clp(r.ing - r.egr)}</td>
                      <td className={`${classes.r} num`}>{clp(r.ivaDeb)}</td><td className={`${classes.r} num`}>{clp(r.ivaCred)}</td>
                      <td className={`${classes.r} num`}>{r.ivaDeb - r.ivaCred > 0 ? clp(r.ivaDeb - r.ivaCred) : <span className={classes.chip} data-tone="ok">Remanente {clp(r.ivaCred - r.ivaDeb)}</span>}</td>
                    </tr>
                  ))}
                  <tr><td><b>Total</b></td>
                    <td className={`${classes.r} num`}><b>{clp(resumen.reduce((a, r) => a + r.ing, 0))}</b></td><td className={`${classes.r} num`}><b>{clp(resumen.reduce((a, r) => a + r.egr, 0))}</b></td>
                    <td className={`${classes.r} num`}><b>{clp(resumen.reduce((a, r) => a + r.ing - r.egr, 0))}</b></td><td colSpan={3} /></tr>
                </tbody>
              </table>
            </div>
          </section>
          <p className={classes.note}>Resumen referencial sobre los movimientos de caja, liquidados y proyectados. Las remuneraciones y los impuestos no llevan IVA. No reemplaza la contabilidad ni la declaración tributaria.</p>
        </Tabs.Panel>

        <Tabs.Panel value="rent">
          <section className={classes.panel}>
            <div className={classes.scroll}>
              <table className={classes.tbl}>
                <thead><tr><th>OTR</th><th>Cliente</th><th className={classes.r}>Venta</th><th className={classes.r}>Costo estimado</th><th className={classes.r}>Margen</th><th className={classes.r}>%</th></tr></thead>
                <tbody>
                  {rent.map(({ o, costo, margen, pct }) => (
                    <tr key={o.id}>
                      <td><b className="num">OTR {o.otr}</b><small>{o.titulo.slice(0, 52)}</small></td><td>{o.cliente}</td>
                      <td className={`${classes.r} num`}>{clp(o.venta ?? 0)}</td><td className={`${classes.r} num`}>{clp(costo)}</td>
                      <td className={`${classes.r} num ${margen >= 0 ? classes.pos : classes.neg}`}>{clp(margen)}</td>
                      <td className={classes.r}><span className={classes.chip} data-tone={pct >= 20 ? 'ok' : pct >= 10 ? 'warn' : 'crit'}>{pct}%</span></td>
                    </tr>
                  ))}
                  {rent.length === 0 && <tr><td colSpan={6} className={classes.empty}>Sin OTR con precio de venta.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
          <section className={classes.panel}>
            <header><h2>Cierre por OTR</h2><span className="cap">lo cobrado, lo comprado y las horas trabajadas hasta hoy</span></header>
            <div className={classes.scroll}>
              <table className={`${classes.tbl} ${mine.cierre}`}>
                <thead><tr><th>OTR</th><th className={classes.r}>Cobrado</th><th className={classes.r}>Por cobrar</th><th className={classes.r}>Compras</th><th className={classes.r}>Horas trabajadas</th><th className={classes.r}>Margen real a hoy</th></tr></thead>
                <tbody>
                  {rent.map(({ o, margen }) => {
                    const ref = `OTR ${o.otr}`;
                    const cobrado = caja.filter((m) => m.tipo === 'Ingreso' && m.estado === 'Liquidado' && m.referencia === ref).reduce((a, m) => a + m.monto, 0);
                    const xcobrar = caja.filter((m) => m.tipo === 'Ingreso' && m.estado === 'Proyectado' && m.referencia === ref).reduce((a, m) => a + m.monto, 0);
                    const compras = reqs.filter((r) => r.otrId === o.id && ['ocEmitida', 'transporte', 'recibido'].includes(r.estado)).reduce((a, r) => a + montoReq(r), 0);
                    const horas = procs.filter((p) => p.otrId === o.id).reduce((a, p) => a + hhTrab(p), 0);
                    const real = (o.venta ?? 0) - compras - horas * TARIFA_HH;
                    return (
                      <tr key={o.id}>
                        <td><b className="num">OTR {o.otr}</b><small>{o.titulo.slice(0, 44)}</small></td>
                        <td className={`${classes.r} num`}>{clp(cobrado)}</td><td className={`${classes.r} num`}>{clp(xcobrar)}</td>
                        <td className={`${classes.r} num`}>{clp(compras)}</td><td className={`${classes.r} num`}>{Math.round(horas)} h<small>{clp(horas * TARIFA_HH)}</small></td>
                        <td className={`${classes.r} num ${real >= 0 ? classes.pos : classes.neg}`}>{clp(real)}<small>estimado {clp(margen)}</small></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
          <p className={classes.note}>Costo estimado = materiales cotizados + HH estimadas × tarifa promedio ({clp(TARIFA_HH)}). El margen real a hoy resta a la venta las compras con OC emitida y las horas trabajadas en los procesos; mejora o empeora a medida que avanza la obra.</p>
        </Tabs.Panel>

        <Tabs.Panel value="aut">
          <section className={classes.panel}>
            <div className={classes.scroll}>
              <table className={classes.tbl}>
                <thead><tr><th>Orden de compra</th><th>Proveedor</th><th className={classes.r}>Monto</th><th>Autorización</th></tr></thead>
                <tbody>
                  {pendientes.map((oc) => {
                    const ok = aut.some((a) => a.id === oc.id);
                    return (
                      <tr key={oc.id}>
                        <td><b>{oc.numero}</b><small>{dmy(oc.fecha)} · {oc.estado}</small></td>
                        <td>{provs.find((p) => p.id === oc.proveedorId)?.nombre ?? '—'}</td>
                        <td className={`${classes.r} num`}>{clp(totOc(oc.id))}</td>
                        <td>{ok ? <span className={classes.chip} data-tone="ok">Autorizada</span> : edita ? <Button size="compact-sm" color="forja" onClick={() => autorizar(oc.id)}>Autorizar compra</Button> : <span className={classes.chip} data-tone="warn">Pendiente</span>}</td>
                      </tr>
                    );
                  })}
                  {pendientes.length === 0 && <tr><td colSpan={4} className={classes.empty}>No hay compras por autorizar.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
          <p className={classes.note}>Solo una compra autorizada por Finanzas puede emitirse como orden de compra.</p>
        </Tabs.Panel>
      </Tabs>
    </>
  );
}
