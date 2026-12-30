'use client';

import { useMemo, useState } from 'react';
import { Button, Checkbox, NumberInput, Select, Tabs, TextInput } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { notifications } from '@mantine/notifications';
import { IconBolt } from '@tabler/icons-react';
import { PageHead } from '@/components/PageHead';
import { toastUndo } from '@/lib/undo';
import formClasses from '@/components/forms.module.css';
import classes from '@/components/modulo.module.css';
import { HOY, clienteStore, logEvent, otrStore, uid } from '@/lib/data';
import { usePerm } from '@/lib/roles';
import { clp, emergStore } from '@/lib/spec';
import { aplicar, simular } from '@/lib/emergencia';
import { PASOS_REANUDACION, reanudStore, revStore, Revision } from '@/lib/revisiones';
import { TALLERES, fechaDe, procStore } from '@/lib/procesos';
import mine from './emergencias.module.css';

const TARIFA_HH = 15000;
const dmy = (iso: string) => iso.split('-').reverse().join('-');

interface Form { titulo: string; cliente: string | null; taller: string; limite: string; horas: number | string; margen: number | string; prioridad: string; horizonte: string; pausas: boolean }

export default function EmergenciasPage() {
  const edita = usePerm()('emerg.edit');
  const otrs = otrStore.use();
  const clientes = clienteStore.use();
  const hist = emergStore.use();
  const [f, setF] = useState<Form>({ titulo: '', cliente: null, taller: 'Mecanizado', limite: '2026-10-28', horas: 24, margen: 30, prioridad: 'P0', horizonte: '120', pausas: true });
  const [tab, setTab] = useState<string | null>('sim');
  const revs = revStore.use();
  const reanud = reanudStore.use();
  const [sim, setSim] = useState<boolean>(false);
  // autorización cambio por cambio: la clave incluye el destino, así un recálculo pide aprobar de nuevo
  const [ok, setOk] = useState<Record<string, boolean>>({});

  const horasBase = Number(f.horas) || 0;
  const procs = procStore.use();
  // evaluar pausas: cada proceso en curso del taller pierde 30 min de reinicio
  const horas = horasBase + (f.pausas ? 0.5 * procs.filter((p) => p.taller === f.taller && p.pct > 0 && p.pct < 100).length : 0);
  // Simulación sobre los procesos reales del Gantt, en una copia aislada.
  const impacto = useMemo(() => {
    const sim = simular(f.taller, horas, procs);
    const dias = Math.max(1, Math.ceil(horas / 8));
    const costoInsercion = horas * TARIFA_HH * 1.25; // HH con recargo de inserción
    const costoDespl = sim.otrs.length * dias * 120000; // reinicio y variación de HH desplazadas
    const costo = costoInsercion + costoDespl;
    const venta = costo / (1 - (Number(f.margen) || 0) / 100);
    const llega = sim.finIso <= f.limite;
    return { ...sim, dias, costo, venta, llega, riesgo: sim.otrs.filter((o) => o.dias > 3) };
  }, [procs, f.taller, f.margen, f.limite, horas]);

  const clave = (c: { p: { id: string }; nuevoW0: number }) => `${c.p.id}@${c.nuevoW0}`;
  const aprobados = impacto.cambios.filter((c) => ok[clave(c)]).length;
  const todos = aprobados === impacto.cambios.length;

  const listo = f.titulo.trim() && f.cliente && horasBase > 0;
  const guardarRev = () => {
    revStore.add({ id: uid('rv'), fecha: HOY, titulo: f.titulo, clienteId: f.cliente, taller: f.taller, limite: f.limite, horas: horasBase, margen: Number(f.margen) || 0, prioridad: f.prioridad, horizonte: Number(f.horizonte), pausas: f.pausas, desplazadas: impacto.cambios.length, costo: Math.round(impacto.costo), llega: impacto.llega });
    notifications.show({ message: 'Revisión guardada. Está en la pestaña «Revisiones guardadas».', color: 'teal' });
  };
  const cargarRev = (r: Revision) => { setF({ titulo: r.titulo, cliente: r.clienteId, taller: r.taller, limite: r.limite, horas: r.horas, margen: r.margen, prioridad: r.prioridad, horizonte: String(r.horizonte), pausas: r.pausas }); setSim(true); setOk({}); setTab('sim'); };
  const decidir = (estado: 'Autorizada' | 'Rechazada') => {
    if (estado === 'Autorizada') {
      const antes = procStore.get();
      aplicar(impacto);
      if (impacto.cambios.length) toastUndo('Plan publicado', `${impacto.cambios.length} proceso(s) reprogramados`, () => { procStore.restore(antes); logEvent(`Publicación de emergencia revertida: ${f.titulo}`, 'otr'); });
    }
    setOk({});
    const eid = uid('em');
    if (estado === 'Autorizada') PASOS_REANUDACION.forEach((t) => reanudStore.add({ id: uid('rn'), emergId: eid, texto: t, hecha: false }));
    emergStore.add({ id: eid, fecha: HOY, titulo: f.titulo, cliente: clientes.find((c) => c.id === f.cliente)?.nombre ?? '', area: procs.find((p) => p.taller === f.taller)?.area ?? 'Mecanizado CNC', limite: f.limite, horas: horasBase, estado, desplazadas: impacto.cambios.length, costo: Math.round(impacto.costo), autor: 'Gerencia' });
    logEvent(`Emergencia ${estado.toLowerCase()}: ${f.titulo}`, 'otr');
    notifications.show({ title: estado === 'Autorizada' ? 'Emergencia autorizada' : 'Emergencia rechazada', message: estado === 'Autorizada' ? `Plan publicado: ${impacto.cambios.length} proceso(s) reprogramados en el Centro de procesos.` : 'El plan vigente no se modificó.', color: estado === 'Autorizada' ? 'teal' : 'gray' });
    setSim(false);
    setF({ ...f, titulo: '', cliente: null });
  };

  return (
    <>
      <PageHead title="Gestión de emergencias" sub="Insertar una urgencia (P0) sin desordenar el plan vigente · simulación en copia aislada" />
      <Tabs value={tab} onChange={setTab} color="forja" keepMounted={false}>
      <Tabs.List mb="md">
        <Tabs.Tab value="sim">Simular y autorizar</Tabs.Tab>
        <Tabs.Tab value="lista">Mi lista de trabajo{reanud.filter((t) => !t.hecha).length > 0 && ` (${reanud.filter((t) => !t.hecha).length})`}</Tabs.Tab>
        <Tabs.Tab value="rev">Revisiones guardadas ({revs.length})</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="sim">
      <p className={classes.note} style={{ marginBottom: 12 }}>Modo ensayo aislado: la simulación no modifica el plan ni Finanzas hasta que autorices. Se respetan compras, recepción y controles de calidad.</p>
      <div className={classes.twocol}>
        <section className={classes.panel}>
          <header><h2>Nueva urgencia</h2></header>
          <div className="body" style={{ padding: '16px 18px' }}>
            <div className={formClasses.form}>
              <TextInput label="Descripción del trabajo" placeholder="Ej.: reparación de eje de molino detenido" value={f.titulo} onChange={(e) => { setF({ ...f, titulo: e.currentTarget.value }); setSim(false); }} />
              <div className={formClasses.row2}>
                <Select label="Cliente" searchable placeholder="Selecciona" data={clientes.map((c) => ({ value: c.id, label: c.nombre }))} value={f.cliente} onChange={(v) => { setF({ ...f, cliente: v }); setSim(false); }} />
                <Select label="Taller que ejecuta" allowDeselect={false} data={TALLERES.filter((t) => !['Abastecimiento', 'Calidad'].includes(t))} value={f.taller} onChange={(v) => { v && setF({ ...f, taller: v }); setSim(false); }} />
              </div>
              <div className={formClasses.row2}>
                <NumberInput label="Horas de trabajo estimadas" min={1} value={f.horas} onChange={(v) => { setF({ ...f, horas: v }); setSim(false); }} />
                <NumberInput label="Margen de venta (%)" min={0} max={80} value={f.margen} onChange={(v) => { setF({ ...f, margen: v }); setSim(false); }} />
              </div>
              <div className={formClasses.row2}>
                <Select label="Prioridad" allowDeselect={false} data={[{ value: 'P0', label: 'P0 · Emergencia por insertar' }, { value: 'P1', label: 'P1 · Urgente' }, { value: 'P2', label: 'P2 · Normal' }, { value: 'P3', label: 'P3 · Baja' }]} value={f.prioridad} onChange={(v) => { v && setF({ ...f, prioridad: v }); setSim(false); }} />
                <Select label="Horizonte de búsqueda" allowDeselect={false} data={[{ value: '30', label: '30 días' }, { value: '60', label: '60 días' }, { value: '120', label: '120 días' }]} value={f.horizonte} onChange={(v) => { v && setF({ ...f, horizonte: v }); setSim(false); }} />
              </div>
              <Checkbox size="sm" color="forja" label="Evaluar pausas de operaciones activas (30 min de reinicio por proceso en curso)" checked={f.pausas} onChange={(e) => { setF({ ...f, pausas: e.currentTarget.checked }); setSim(false); }} />
              <DateInput label="Fecha límite del cliente" valueFormat="DD-MM-YYYY" minDate={HOY} value={f.limite} onChange={(v) => { if (v) { setF({ ...f, limite: v }); setSim(false); } }} />
              <div className={formClasses.foot}>
                <Button color="forja" leftSection={<IconBolt size={16} />} disabled={!listo} onClick={() => setSim(true)}>Simular inserción</Button>
              </div>
            </div>
          </div>
        </section>

        <section className={classes.panel} aria-live="polite">
          <header><h2>Impacto</h2>{sim && <span className={classes.chip} data-tone={!impacto.llega || impacto.riesgo.length ? 'crit' : 'warn'}>{!impacto.llega ? 'No llega' : impacto.riesgo.length ? 'Atrasa trabajos' : 'Viable'}</span>}</header>
          <div className="body" style={{ padding: '10px 18px 16px' }}>
            {!sim ? <p className={classes.empty}>Completa los datos y simula. No se modifica el plan operativo hasta autorizar.</p> : (
              <div className={classes.impacto}>
                <div className="row" style={{ display: 'flex', justifyContent: 'space-between' }}><span>Duración de la inserción</span><b className="num">{impacto.dias} {impacto.dias === 1 ? 'día' : 'días'} hábiles</b></div>
                <div className="row" style={{ display: 'flex', justifyContent: 'space-between' }}><span>Costo provisional</span><b className="num">{clp(impacto.costo)}</b></div>
                <div className="row" style={{ display: 'flex', justifyContent: 'space-between' }}><span>Venta con {f.margen}% de margen</span><b className="num">{clp(impacto.venta)}</b></div>
                <div className="row" style={{ display: 'flex', justifyContent: 'space-between' }}><span>La urgencia termina</span><b className="num">{fechaDe(impacto.fin - 1).iso.split('-').reverse().join('-')}</b></div>
                {!impacto.llega && <p className={classes.note} style={{ color: 'var(--mm-crit)', fontWeight: 600 }}>No llega a la fecha límite del cliente ({dmy(f.limite)}).</p>}
                <div>
                  <span className="cap">Procesos reprogramados ({impacto.cambios.length}) · OTR afectadas ({impacto.otrs.length})</span>
                  {impacto.cambios.length === 0 ? <p className={classes.note}>Sin conflicto en {f.taller}: se inserta sin mover nada.</p> : (
                    <>
                      <MiniGantt sim={impacto} />
                      <ul className={classes.items}>
                        {impacto.otrs.map((o) => (
                          <li key={o.otrId}><span><b className="num">OTR {o.otr}</b><small style={{ display: 'block', color: 'var(--mm-ink-3)' }}>entrega {dmy(o.finAntes)} → {dmy(o.finDespues)}</small></span>
                            <span className={classes.chip} data-tone={o.dias > 3 ? 'crit' : 'warn'}>{o.dias === 0 ? 'sin atraso' : `+${o.dias} d`}</span></li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
                {edita && impacto.cambios.length > 0 && (
                  <fieldset className={mine.aprob}>
                    <legend className="cap">Autorización cambio por cambio · {aprobados} de {impacto.cambios.length}</legend>
                    <Button size="compact-xs" variant="default" onClick={() => setOk(todos ? {} : Object.fromEntries(impacto.cambios.map((c) => [clave(c), true])))}>{todos ? 'Desmarcar todos' : 'Aprobar todos'}</Button>
                    <div>
                      {impacto.cambios.map((c) => (
                        <Checkbox key={clave(c)} size="xs" color="forja" checked={!!ok[clave(c)]} onChange={(e) => { const v = e.currentTarget.checked; setOk((x) => ({ ...x, [clave(c)]: v })); }}
                          label={`OTR ${c.p.otr} · ${c.p.nombre}: ${dmy(fechaDe(c.w0).iso)} → ${dmy(fechaDe(c.nuevoW0).iso)} (${c.causa === 'taller' ? 'taller ocupado' : 'por dependencia'})`} />
                      ))}
                    </div>
                  </fieldset>
                )}
                <p className={classes.note}>Se respetan compras, recepción y controles de calidad. Un trabajo con avance no se interrumpe.</p>
                {edita && (
                  <div className={formClasses.foot}>
                    <Button variant="subtle" color="gray" onClick={guardarRev}>Guardar revisión</Button>
                    <Button variant="default" onClick={() => decidir('Rechazada')}>Rechazar</Button>
                    <Button color="forja" disabled={!todos} onClick={() => decidir('Autorizada')}>Autorizar y publicar</Button>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      </Tabs.Panel>

      <Tabs.Panel value="lista">
        <section className={classes.panel}>
          <header><h2>Reanudación tras una emergencia autorizada</h2></header>
          <div className="body" style={{ padding: '10px 18px 16px' }}>
            {reanud.length === 0 ? <p className={classes.empty}>No tienes tareas pendientes. Al autorizar una emergencia aparecen aquí los pasos para reanudar el trabajo.</p> : (
              [...new Set(reanud.map((t) => t.emergId))].map((id) => {
                const e = hist.find((h) => h.id === id);
                return (
                  <fieldset key={id} className={mine.aprob}>
                    <legend className="cap">{e ? `${e.titulo} · ${dmy(e.fecha)}` : 'Emergencia'}</legend>
                    {reanud.filter((t) => t.emergId === id).slice().reverse().map((t) => (
                      <Checkbox key={t.id} size="sm" color="forja" label={t.texto} checked={t.hecha} onChange={(ev) => reanudStore.update(t.id, { hecha: ev.currentTarget.checked })} />
                    ))}
                  </fieldset>
                );
              })
            )}
          </div>
        </section>
      </Tabs.Panel>

      <Tabs.Panel value="rev">
        <section className={classes.panel}>
          <header><h2>Revisiones guardadas</h2></header>
          {revs.length === 0 ? <p className={classes.empty} style={{ padding: '10px 18px 16px' }}>Aún no hay revisiones. Simula una urgencia y usa «Guardar revisión» para retomarla después.</p> : (
            <div className={classes.scroll}>
              <table className={classes.tbl}>
                <thead><tr><th>Fecha</th><th>Trabajo</th><th>Taller</th><th>Prioridad</th><th className={classes.r}>Horas</th><th className={classes.r}>Desplazadas</th><th className={classes.r}>Costo</th><th>Resultado</th><th /></tr></thead>
                <tbody>
                  {revs.map((r) => (
                    <tr key={r.id}>
                      <td className="num">{dmy(r.fecha)}</td><td><b>{r.titulo}</b></td><td>{r.taller}</td><td>{r.prioridad}</td>
                      <td className={`${classes.r} num`}>{r.horas}</td><td className={`${classes.r} num`}>{r.desplazadas}</td><td className={`${classes.r} num`}>{clp(r.costo)}</td>
                      <td><span className={classes.chip} data-tone={r.llega ? 'ok' : 'crit'}>{r.llega ? 'Llega' : 'No llega'}</span></td>
                      <td><Button size="compact-xs" variant="default" onClick={() => cargarRev(r)}>Cargar</Button> <Button size="compact-xs" variant="subtle" color="red" onClick={() => revStore.remove(r.id)}>Eliminar</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </Tabs.Panel>
      </Tabs>

      <section className={classes.panel} style={{ marginTop: 14 }}>
        <header><h2>Historial de emergencias</h2></header>
        <div className={classes.scroll}>
          <table className={classes.tbl}>
            <thead><tr><th>Fecha</th><th>Trabajo</th><th>Área</th><th className={classes.r}>Horas</th><th className={classes.r}>Desplazadas</th><th className={classes.r}>Costo</th><th>Estado</th></tr></thead>
            <tbody>
              {hist.map((e) => (
                <tr key={e.id}>
                  <td className="num">{dmy(e.fecha)}</td><td><b>{e.titulo}</b><small>{e.cliente} · límite {dmy(e.limite)}</small></td><td>{e.area}</td>
                  <td className={`${classes.r} num`}>{e.horas}</td><td className={`${classes.r} num`}>{e.desplazadas}</td><td className={`${classes.r} num`}>{clp(e.costo)}</td>
                  <td><span className={classes.chip} data-tone={e.estado === 'Autorizada' ? 'ok' : 'warn'}>{e.estado}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

/** Antes (gris) y después (naranjo) de cada proceso reprogramado; la franja roja es la urgencia. */
function MiniGantt({ sim }: { sim: ReturnType<typeof simular> }) {
  const filas = sim.cambios.slice(0, 8);
  const t0 = sim.inicio;
  const t1 = Math.max(sim.fin, ...filas.map((c) => c.nuevoFin)) + 4;
  const pct = (w: number) => `${(Math.max(0, w - t0) / (t1 - t0)) * 100}%`;
  const ancho = (a: number, b: number) => `${(Math.max(1, b - a) / (t1 - t0)) * 100}%`;
  return (
    <div className={mine.mini} role="img" aria-label="Procesos reprogramados: posición anterior y nueva">
      {filas.map((c) => (
        <div key={c.p.id} className={mine.fila}>
          <span className={mine.lbl}><b className="num">{c.p.otr}</b> {c.p.nombre}</span>
          <div className={mine.pista}>
            <i className={mine.urg} style={{ left: 0, width: ancho(t0, sim.fin) }} />
            <i className={mine.antes} style={{ left: pct(c.w0), width: ancho(Math.max(c.w0, t0), c.fin) }} />
            <i className={mine.despues} style={{ left: pct(c.nuevoW0), width: ancho(c.nuevoW0, c.nuevoFin) }} />
          </div>
        </div>
      ))}
      {sim.cambios.length > filas.length && <p className="cap">y {sim.cambios.length - filas.length} más</p>}
      <p className="cap"><i className={mine.kAntes} /> antes · <i className={mine.kDesp} /> después · <i className={mine.kUrg} /> urgencia</p>
    </div>
  );
}
