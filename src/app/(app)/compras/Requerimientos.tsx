'use client';

import { useState } from 'react';
import { Button, Checkbox, Drawer, NumberInput, Select, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { FlujoEtapas, PasoFlujo } from '@/components/FlujoEtapas';
import { CLP } from '@/lib/mock';
import { HOY, otrStore, provStore } from '@/lib/data';
import {
  agregarOferta, autorizadoVigente, autorizar, cambiarCantidad, despachar, EST_LABEL, EST_RESP, emitirOC, EstReq, FLUJO_REQ, montoReq, reabrir, recepcionar, Requerimiento,
  reqStore, revisarOferta, TIPO_LABEL, TipoExp,
} from '@/lib/requerimientos';
import { usePerm } from '@/lib/roles';
import classes from './compras.module.css';
import flujo from '@/app/(app)/cotizador/cotizador.module.css';

const TONO: Record<EstReq, string> = { porCotizar: 'gray', cotizado: 'blue', espera: 'yellow', hacerOC: 'orange', ocEmitida: 'cyan', transporte: 'indigo', recibido: 'teal', rechazado: 'red' };
const chipStyle = (e: EstReq) => ({ display: 'inline-block', padding: '2px 9px', fontSize: 12, fontWeight: 700, borderRadius: 99, background: e === 'recibido' ? 'var(--mm-ok-bg)' : e === 'rechazado' ? 'var(--mm-crit-bg)' : e === 'espera' || e === 'hacerOC' ? 'var(--mm-warn-bg)' : 'var(--mm-tint-2)', color: e === 'recibido' ? 'var(--mm-ok)' : e === 'rechazado' ? 'var(--mm-crit)' : e === 'espera' || e === 'hacerOC' ? 'var(--mm-warn-ink)' : 'var(--mm-ink-2)' });
void TONO;

/** Pasos visibles de un requerimiento: la recepción rechazada se muestra en rojo al final. */
const pasosReq = (r: Requerimiento): PasoFlujo[] => {
  const idx = FLUJO_REQ.indexOf(r.estado === 'rechazado' ? 'transporte' : r.estado);
  return FLUJO_REQ.map((e, i) => {
    const rechazado = r.estado === 'rechazado' && e === 'recibido';
    return { nombre: rechazado ? EST_LABEL.rechazado : EST_LABEL[e], resp: EST_RESP[e], estado: rechazado ? 'pend' : i < idx || r.estado === 'recibido' ? 'ok' : i === idx ? 'pend' : 'espera', pendientes: i === idx && r.estado !== 'recibido' && r.estado !== 'rechazado' ? 1 : 0, rojo: rechazado, detalle: rechazado ? 'Rechazada' : undefined };
  });
};

export function Requerimientos() {
  const can = usePerm();
  const reqs = reqStore.use();
  const otrs = otrStore.use();
  const provs = provStore.use();
  const [fOtr, setFOtr] = useState('todas');
  const [fEst, setFEst] = useState('todos');
  const [fTipo, setFTipo] = useState<'todos' | TipoExp>('todos');
  const [fPri, setFPri] = useState('todas');
  const [q, setQ] = useState('');
  const [cerrados, setCerrados] = useState(false);
  const [selId, setSelId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [of, setOf] = useState<{ prov: string | null; precio: number | string; dias: number | string }>({ prov: null, precio: 0, dias: 15 });
  const [nota, setNota] = useState('');
  const [oc, setOc] = useState('');
  const [transp, setTransp] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');

  const sel = reqs.find((r) => r.id === selId) ?? null;
  const texto = q.trim().toLowerCase();
  const lista = reqs.filter((r) => (fTipo === 'todos' || r.tipo === fTipo) && (fOtr === 'todas' || r.otrId === fOtr) && (fEst === 'todos' || r.estado === fEst) && (fPri === 'todas' || r.prioridad === fPri)
    && (cerrados || r.estado !== 'recibido') && (!texto || `${r.descripcion} ${r.exp ?? ''} ${r.ocNumero ?? ''} ${r.tipo === 'OTR' ? otrs.find((o) => o.id === r.otrId)?.otr ?? '' : ''}`.toLowerCase().includes(texto)))
    .sort((a, b) => (a.estado === 'rechazado' ? -1 : 0) - (b.estado === 'rechazado' ? -1 : 0) || a.prioridad.localeCompare(b.prioridad) || a.necesidad.localeCompare(b.necesidad));
  const diasA = (r: Requerimiento) => Math.round((Date.parse(r.necesidad + 'T12:00:00Z') - Date.parse(HOY + 'T12:00:00Z')) / 86400000);
  const abiertas = reqs.filter((r) => r.estado !== 'recibido');
  const expedientes = new Set(abiertas.map((r) => (r.tipo === 'OTR' ? r.otrId : r.exp))).size;
  const cuentaTipo = (t: TipoExp) => reqs.filter((r) => r.tipo === t).length;
  const otrN = (id: string) => otrs.find((o) => o.id === id)?.otr ?? '—';
  const expDe = (r: Requerimiento) => (r.tipo === 'OTR' ? `OTR ${otrN(r.otrId)}` : r.exp ?? r.tipo);
  const provN = (id: string) => provs.find((p) => p.id === id)?.nombre ?? '—';
  const pendientesAccion = reqs.filter((r) => !['recibido'].includes(r.estado)).length;

  const accion = (fn: () => string | null, ok?: string) => { const e = fn(); setError(e ?? ''); if (!e && ok) notifications.show({ message: ok, color: 'teal' }); };
  const abrir = (id: string) => { setSelId(id); setError(''); setNota(''); setOc(''); setTransp(null); setMotivo(''); };

  return (
    <>
      <div className={classes.subtabs}>
        {(['todos', 'OTR', 'MAN', 'INT', 'COT'] as const).map((t) => (
          <button key={t} data-on={fTipo === t || undefined} onClick={() => setFTipo(t)}>{t === 'todos' ? 'Todos' : TIPO_LABEL[t]} <em>{t === 'todos' ? reqs.length : cuentaTipo(t)}</em></button>
        ))}
      </div>
      <div className={classes.reqKpis}>
        <div><span className="cap">Expedientes activos con líneas</span><b className="num">{expedientes}</b></div>
        <div><span className="cap">Pendientes</span><b className="num">{abiertas.length}</b></div>
        <div data-hot={abiertas.some((r) => diasA(r) < 0) || undefined}><span className="cap">Vencidos</span><b className="num">{abiertas.filter((r) => diasA(r) < 0).length}</b></div>
        <div><span className="cap">Próximos 3 días</span><b className="num">{abiertas.filter((r) => diasA(r) >= 0 && diasA(r) <= 3).length}</b></div>
        <div data-hot={reqs.some((r) => r.estado === 'rechazado') || undefined}><span className="cap">Errores / rechazos</span><b className="num">{reqs.filter((r) => r.estado === 'rechazado').length}</b></div>
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <Select size="sm" w={180} allowDeselect={false} aria-label="Filtrar por OTR" value={fOtr} onChange={(v) => setFOtr(v ?? 'todas')} data={[{ value: 'todas', label: 'Todas las OTR' }, ...otrs.filter((o, i, a) => a.findIndex((x) => x.otr === o.otr) === i).map((o) => ({ value: o.id, label: `OTR ${o.otr}` }))]} />
        <Select size="sm" w={220} allowDeselect={false} aria-label="Filtrar por estado" value={fEst} onChange={(v) => setFEst(v ?? 'todos')} data={[{ value: 'todos', label: 'Todos los estados' }, ...(Object.keys(EST_LABEL) as EstReq[]).map((e) => ({ value: e, label: EST_LABEL[e] }))]} />
        <Select size="sm" w={150} allowDeselect={false} aria-label="Filtrar por prioridad" value={fPri} onChange={(v) => setFPri(v ?? 'todas')} data={[{ value: 'todas', label: 'Toda prioridad' }, 'P0', 'P1', 'P2', 'P3']} />
        <TextInput size="sm" w={240} aria-label="Buscar requerimiento" placeholder="Buscar material, expediente u OC" value={q} onChange={(e) => setQ(e.currentTarget.value)} />
        <Checkbox size="sm" color="forja" label="Incluir cerrados" checked={cerrados} onChange={(e) => setCerrados(e.currentTarget.checked)} style={{ alignSelf: 'center' }} />
        <Button size="sm" variant="default" onClick={() => { setFOtr('todas'); setFEst('todos'); setFPri('todas'); setQ(''); setCerrados(false); setFTipo('todos'); }}>Restablecer</Button>
      </div>

      <div className={classes.table}>
        <div className={classes.reqTh}><span>Expediente</span><span>Prior.</span><span>Material o servicio</span><span>Cant.</span><span>Estado</span><span>Acción de</span><span>Fecha necesidad</span><span>Monto</span></div>
        {lista.map((r) => (
          <button key={r.id} className={classes.reqRow} onClick={() => abrir(r.id)}>
            <span className="mono" style={{ fontSize: 12 }}>{expDe(r)}</span>
            <span className="num">{r.prioridad}</span>
            <span><b>{r.descripcion}</b><small style={{ display: 'block', color: 'var(--mm-ink-3)', fontSize: 12 }}>{r.origen === 'stock' ? 'Desde stock' : `${r.ofertas.length} oferta(s)`}{r.ocNumero ? ` · ${r.ocNumero}` : ''}</small></span>
            <span className="num">{r.cant}</span>
            <span><span style={chipStyle(r.estado)}>{EST_LABEL[r.estado]}</span></span>
            <span>{EST_RESP[r.estado]}</span>
            <span className={`num ${!['recibido'].includes(r.estado) && diasA(r) < 0 ? classes.venc : ''}`}>{r.necesidad.split('-').reverse().join('-')}{r.estado !== 'recibido' && diasA(r) < 0 ? ` · ${-diasA(r)} d` : ''}</span>
            <span className="num">{montoReq(r) ? CLP(montoReq(r)) : '—'}</span>
          </button>
        ))}
        {lista.length === 0 && <p style={{ padding: 24, textAlign: 'center', color: 'var(--mm-ink-3)' }}>Ningún requerimiento coincide.</p>}
      </div>
      <p className="cap" style={{ marginTop: 8 }}>Cada material pasa por Adquisiciones (cotiza), Oficina Técnica (aprueba la oferta) y Finanzas (autoriza) antes de emitir la orden de compra.</p>

      <Drawer opened={!!sel} onClose={() => setSelId(null)} position="right" size="min(760px, 100vw)" padding="xl" title={<b>{sel?.descripcion}</b>}>
        {sel && (
          <div style={{ display: 'grid', gap: 12 }}>
            <p style={{ margin: 0 }} className="cap">{expDe(sel)} · {sel.cant} unidades · {sel.origen === 'stock' ? 'se despacha desde stock' : 'compra'}</p>
            <FlujoEtapas pasos={pasosReq(sel)} actual={FLUJO_REQ.indexOf(sel.estado === 'rechazado' ? 'recibido' : sel.estado) + 1} etiqueta="Estados del requerimiento" />
            {sel.estado === 'rechazado' && <p className={flujo.aviso} data-t="crit">Recepción rechazada: {sel.motivo}</p>}

            {sel.origen === 'compra' && (
              <section>
                <b>Ofertas</b>
                <table className={flujo.revision}>
                  <thead><tr><th>Proveedor</th><th>Precio c/u</th><th>Vigencia</th><th>Estado</th><th /></tr></thead>
                  <tbody>
                    {sel.ofertas.map((o) => (
                      <tr key={o.id}>
                        <td>{provN(o.proveedorId)}</td><td className="num">{CLP(o.precio)}</td>
                        <td className="num" style={{ color: o.vigenciaHasta < HOY ? 'var(--mm-crit)' : undefined }}>{o.vigenciaHasta.split('-').reverse().join('-')}{o.vigenciaHasta < HOY ? ' (vencida)' : ''}</td>
                        <td>{o.estado === 'aprobada' ? 'Aprobada por OT' : o.estado === 'devuelta' ? `Devuelta: ${o.nota}` : 'Por revisar'}</td>
                        <td>{sel.estado === 'cotizado' && can('cub.edit') && o.estado !== 'devuelta' && <Button size="compact-xs" variant="default" onClick={() => accion(() => revisarOferta(sel, o.id, true, ''), 'Oferta aprobada por Oficina Técnica')}>Aprobar</Button>}
                          {sel.estado === 'cotizado' && can('cub.edit') && o.estado !== 'devuelta' && <Button size="compact-xs" variant="subtle" color="red" onClick={() => accion(() => revisarOferta(sel, o.id, false, nota))}>Devolver</Button>}</td>
                      </tr>
                    ))}
                    {sel.ofertas.length === 0 && <tr><td colSpan={5} style={{ color: 'var(--mm-ink-3)' }}>Sin ofertas todavía.</td></tr>}
                  </tbody>
                </table>
                {sel.estado === 'cotizado' && can('cub.edit') && <TextInput size="xs" mt={6} placeholder="Nota para devolver una oferta (obligatoria al devolver)" value={nota} onChange={(e) => setNota(e.currentTarget.value)} />}
                {['porCotizar', 'cotizado'].includes(sel.estado) && can('compras.edit') && (
                  <div className={flujo.acciones}>
                    <Select size="xs" w={230} label="Proveedor" placeholder="Elige" data={provs.map((p) => ({ value: p.id, label: p.nombre }))} value={of.prov} onChange={(v) => setOf({ ...of, prov: v })} />
                    <NumberInput size="xs" w={120} label="Precio c/u" min={0} hideControls prefix="$" thousandSeparator="." decimalSeparator="," value={of.precio} onChange={(v) => setOf({ ...of, precio: v })} />
                    <NumberInput size="xs" w={90} label="Vigencia (d)" min={1} value={of.dias} onChange={(v) => setOf({ ...of, dias: v })} />
                    <Button size="xs" variant="default" onClick={() => accion(() => agregarOferta(sel, of.prov ?? '', Number(of.precio), Number(of.dias)), 'Oferta registrada')}>Agregar oferta</Button>
                  </div>
                )}
              </section>
            )}

            {sel.estado === 'espera' && (
              <section>
                <p className={flujo.aviso} data-t="warn">Oficina Técnica aprobó una oferta. Falta la autorización de Finanzas por {CLP(montoReq(sel))}.</p>
                {can('fin.edit') ? <Button size="sm" color="forja" onClick={() => accion(() => autorizar(sel), 'Autorizado por Finanzas')}>Autorizar compra</Button> : <p className={flujo.aviso}>La autoriza Finanzas (Gerencia). Tu rol no puede hacerlo.</p>}
              </section>
            )}

            {sel.estado === 'hacerOC' && (
              <section>
                {sel.origen === 'compra' && !autorizadoVigente(sel) && <p className={flujo.aviso} data-t="crit">La autorización ya no coincide con lo que se compra (cambió la cantidad o el precio).</p>}
                {can('compras.edit') && (
                  <div className={flujo.acciones}>
                    {sel.origen === 'compra' && <TextInput size="xs" w={200} label="N.º de OC (vacío = se genera)" value={oc} onChange={(e) => setOc(e.currentTarget.value)} />}
                    <Button size="sm" color="forja" onClick={() => accion(() => emitirOC(sel, oc), sel.origen === 'stock' ? 'Se despachará desde stock' : 'Orden de compra emitida')}>{sel.origen === 'stock' ? 'Confirmar despacho desde stock' : 'Emitir orden de compra'}</Button>
                    {sel.origen === 'compra' && !autorizadoVigente(sel) && can('fin.edit') && <Button size="sm" variant="default" onClick={() => { reqStore.update(sel.id, { estado: 'espera' }); }}>Pedir autorización de nuevo</Button>}
                  </div>
                )}
              </section>
            )}

            {sel.estado === 'ocEmitida' && can('compras.edit') && (
              <div className={flujo.acciones}>
                <Select size="xs" w={200} label="Transporte" placeholder="Propio o externo" data={[{ value: 'propio', label: 'Propio' }, { value: 'externo', label: 'Externo' }]} value={transp} onChange={setTransp} />
                <Button size="sm" color="forja" onClick={() => accion(() => despachar(sel, (transp as 'propio' | 'externo' | null)), 'En transporte')}>Registrar envío</Button>
              </div>
            )}

            {sel.estado === 'transporte' && (can('stock.edit') || can('compras.edit')) && (
              <div className={flujo.acciones}>
                <Button size="sm" color="teal" onClick={() => accion(() => recepcionar(sel, true, ''), 'Recepción aprobada')}>Aprobar recepción</Button>
                <TextInput size="xs" w={260} label="Motivo del rechazo" value={motivo} onChange={(e) => setMotivo(e.currentTarget.value)} />
                <Button size="sm" variant="default" color="red" onClick={() => accion(() => recepcionar(sel, false, motivo))}>Rechazar recepción</Button>
              </div>
            )}

            {sel.estado === 'rechazado' && can('compras.edit') && <div className={flujo.acciones}><Button size="sm" variant="default" onClick={() => reabrir(sel)}>Reabrir para cotizar de nuevo</Button></div>}

            {['porCotizar', 'cotizado', 'espera', 'hacerOC'].includes(sel.estado) && sel.origen === 'compra' && can('compras.edit') && (
              <NumberInput size="xs" w={160} label="Cantidad" min={1} value={sel.cant} onChange={(v) => v && cambiarCantidad(sel, Number(v))} description={sel.estado === 'hacerOC' ? 'Cambiarla invalida la autorización.' : undefined} />
            )}
            {error && <p className={flujo.aviso} data-t="crit" role="alert">{error}</p>}
            <details className={flujo.hist}><summary>Historial ({sel.historial.length})</summary><ul>{[...sel.historial].reverse().map((h, i) => <li key={i}><span className="mono">{h.fecha}</span> {h.texto}</li>)}</ul></details>
          </div>
        )}
      </Drawer>
    </>
  );
}
