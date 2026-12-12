'use client';

import { useMemo, useState } from 'react';
import { Button, NumberInput, Select, TextInput } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { notifications } from '@mantine/notifications';
import { IconBolt } from '@tabler/icons-react';
import { PageHead } from '@/components/PageHead';
import formClasses from '@/components/forms.module.css';
import classes from '@/components/modulo.module.css';
import { HOY, clienteStore, logEvent, otrStore, uid } from '@/lib/data';
import { Area, AREA_COLOR } from '@/lib/mock';
import { usePerm } from '@/lib/roles';
import { clp, emergStore } from '@/lib/spec';

const AREAS = Object.keys(AREA_COLOR) as Area[];
const TARIFA_HH = 15000;
const dmy = (iso: string) => iso.split('-').reverse().join('-');

interface Form { titulo: string; cliente: string | null; area: Area; limite: string; horas: number | string; margen: number | string }

export default function EmergenciasPage() {
  const edita = usePerm()('emerg.edit');
  const otrs = otrStore.use();
  const clientes = clienteStore.use();
  const hist = emergStore.use();
  const [f, setF] = useState<Form>({ titulo: '', cliente: null, area: 'Mecanizado CNC', limite: '2026-10-28', horas: 24, margen: 30 });
  const [sim, setSim] = useState<boolean>(false);

  const horas = Number(f.horas) || 0;
  // Simulación: las OTR del mismo área con menos holgura se desplazan, sin tocar el plan vigente.
  const impacto = useMemo(() => {
    const dias = Math.max(1, Math.ceil(horas / 8));
    const afectadas = otrs.filter((o) => o.area === f.area && o.avance < 100 && o.plazoDias >= 0).sort((a, b) => b.avance - a.avance).slice(0, horas > 40 ? 3 : horas > 16 ? 2 : 1);
    const costoInsercion = horas * TARIFA_HH * 1.25; // HH con recargo de inserción
    const costoDespl = afectadas.length * dias * 120000; // reinicio y variación de HH desplazadas
    const costo = costoInsercion + costoDespl;
    const venta = costo / (1 - (Number(f.margen) || 0) / 100);
    return { dias, afectadas, costo, venta, riesgo: afectadas.filter((o) => o.plazoDias - dias < 5) };
  }, [otrs, f.area, f.margen, horas]);

  const listo = f.titulo.trim() && f.cliente && horas > 0;
  const decidir = (estado: 'Autorizada' | 'Rechazada') => {
    emergStore.add({ id: uid('em'), fecha: HOY, titulo: f.titulo, cliente: clientes.find((c) => c.id === f.cliente)?.nombre ?? '', area: f.area, limite: f.limite, horas, estado, desplazadas: impacto.afectadas.length, costo: Math.round(impacto.costo), autor: 'Gerencia' });
    logEvent(`Emergencia ${estado.toLowerCase()}: ${f.titulo}`, 'otr');
    notifications.show({ title: estado === 'Autorizada' ? 'Emergencia autorizada' : 'Emergencia rechazada', message: estado === 'Autorizada' ? 'En producción, la OTR pasa de P0 a P1 al publicarse el plan.' : 'El plan vigente no se modificó.', color: estado === 'Autorizada' ? 'teal' : 'gray' });
    setSim(false);
    setF({ ...f, titulo: '', cliente: null });
  };

  return (
    <>
      <PageHead title="Gestión de emergencias" sub="Insertar una urgencia (P0) sin desordenar el plan vigente · simulación en copia aislada" />
      <div className={classes.twocol}>
        <section className={classes.panel}>
          <header><h2>Nueva urgencia</h2></header>
          <div className="body" style={{ padding: '16px 18px' }}>
            <div className={formClasses.form}>
              <TextInput label="Descripción del trabajo" placeholder="Ej.: reparación de eje de molino detenido" value={f.titulo} onChange={(e) => { setF({ ...f, titulo: e.currentTarget.value }); setSim(false); }} />
              <div className={formClasses.row2}>
                <Select label="Cliente" searchable placeholder="Selecciona" data={clientes.map((c) => ({ value: c.id, label: c.nombre }))} value={f.cliente} onChange={(v) => { setF({ ...f, cliente: v }); setSim(false); }} />
                <Select label="Área que ejecuta" allowDeselect={false} data={AREAS} value={f.area} onChange={(v) => { v && setF({ ...f, area: v as Area }); setSim(false); }} />
              </div>
              <div className={formClasses.row2}>
                <NumberInput label="Horas de trabajo estimadas" min={1} value={f.horas} onChange={(v) => { setF({ ...f, horas: v }); setSim(false); }} />
                <NumberInput label="Margen de venta (%)" min={0} max={80} value={f.margen} onChange={(v) => { setF({ ...f, margen: v }); setSim(false); }} />
              </div>
              <DateInput label="Fecha límite del cliente" valueFormat="DD-MM-YYYY" minDate={HOY} value={f.limite} onChange={(v) => { if (v) { setF({ ...f, limite: v }); setSim(false); } }} />
              <div className={formClasses.foot}>
                <Button color="forja" leftSection={<IconBolt size={16} />} disabled={!listo} onClick={() => setSim(true)}>Simular inserción</Button>
              </div>
            </div>
          </div>
        </section>

        <section className={classes.panel} aria-live="polite">
          <header><h2>Impacto</h2>{sim && <span className={classes.chip} data-tone={impacto.riesgo.length ? 'crit' : 'warn'}>{impacto.riesgo.length ? 'Atrasa trabajos' : 'Viable'}</span>}</header>
          <div className="body" style={{ padding: '10px 18px 16px' }}>
            {!sim ? <p className={classes.empty}>Completa los datos y simula. No se modifica el plan operativo hasta autorizar.</p> : (
              <div className={classes.impacto}>
                <div className="row" style={{ display: 'flex', justifyContent: 'space-between' }}><span>Duración de la inserción</span><b className="num">{impacto.dias} {impacto.dias === 1 ? 'día' : 'días'} hábiles</b></div>
                <div className="row" style={{ display: 'flex', justifyContent: 'space-between' }}><span>Costo provisional</span><b className="num">{clp(impacto.costo)}</b></div>
                <div className="row" style={{ display: 'flex', justifyContent: 'space-between' }}><span>Venta con {f.margen}% de margen</span><b className="num">{clp(impacto.venta)}</b></div>
                <div>
                  <span className="cap">Trabajos desplazados ({impacto.afectadas.length})</span>
                  {impacto.afectadas.length === 0 ? <p className={classes.note}>Sin conflicto de recursos: se inserta sin mover nada.</p> : (
                    <ul className={classes.items}>
                      {impacto.afectadas.map((o) => (
                        <li key={o.id}><span><b className="num">OTR {o.otr}</b><small style={{ display: 'block', color: 'var(--mm-ink-3)' }}>{o.titulo.slice(0, 40)}</small></span>
                          <span className={classes.chip} data-tone={o.plazoDias - impacto.dias < 5 ? 'crit' : 'warn'}>+{impacto.dias} d · quedan {o.plazoDias - impacto.dias}</span></li>
                      ))}
                    </ul>
                  )}
                </div>
                <p className={classes.note}>Se respetan compras, recepción y controles de calidad. Un trabajo con avance no se interrumpe.</p>
                {edita && (
                  <div className={formClasses.foot}>
                    <Button variant="default" onClick={() => decidir('Rechazada')}>Rechazar</Button>
                    <Button color="forja" onClick={() => decidir('Autorizada')}>Autorizar y publicar</Button>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      <section className={classes.panel}>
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
