'use client';

import { useState } from 'react';
import { Button, NumberInput, Select, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import classes from '@/components/modulo.module.css';
import { HOY, isoToDmy, logEvent, maqStore, uid } from '@/lib/data';
import { clpKm, diasPara, ejecucionStore, Plan, planStore, proxima, Vehiculo, vehiculoStore } from '@/lib/mantencion';
import { usePerm } from '@/lib/roles';
import { clp } from '@/lib/spec';

const CAMPOS: [k: keyof Vehiculo, label: string][] = [
  ['reposicion', 'Reposición'], ['reventa', 'Reventa'], ['vidaKm', 'Vida útil km'], ['mantKm', 'Mantención $/km'], ['kmLitro', 'Km por litro'], ['litro', 'Precio litro'], ['kmMes', 'Km al mes'], ['saldo', 'Fondo actual'],
];

export function Mantencion() {
  const edita = usePerm()('maq.edit');
  const maqs = maqStore.use();
  const planes = planStore.use();
  const hechas = ejecucionStore.use();
  const vehiculos = vehiculoStore.use();
  const [maqId, setMaqId] = useState<string | null>(null);
  const [tarea, setTarea] = useState('');
  const [dias, setDias] = useState<number | string>(90);
  const [costo, setCosto] = useState<number | string>(0);
  const nombre = (id: string) => maqs.find((m) => m.id === id)?.nombre ?? id;
  const lista = [...planes].sort((a, b) => diasPara(a) - diasPara(b));
  const vencidas = lista.filter((p) => diasPara(p) < 0).length;

  const programar = () => {
    if (!maqId || !tarea.trim()) return;
    planStore.add({ id: uid('mp'), maqId, tarea: tarea.trim(), cadaDias: Math.max(1, Number(dias) || 90), ultima: HOY, costo: Number(costo) || 0 });
    setTarea(''); setMaqId(null);
  };
  const registrar = (p: Plan) => {
    ejecucionStore.add({ id: uid('me'), planId: p.id, maqId: p.maqId, tarea: p.tarea, fecha: HOY, costo: p.costo });
    planStore.update(p.id, { ultima: HOY });
    logEvent(`Mantención ejecutada: ${p.tarea} · ${nombre(p.maqId)}`, 'otr');
    notifications.show({ message: 'Mantención registrada.', color: 'teal' });
  };

  return (
    <>
      {edita && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 12 }}>
          <Select label="Equipo" w={230} searchable value={maqId} onChange={setMaqId} data={maqs.map((m) => ({ value: m.id, label: m.nombre }))} />
          <TextInput label="Tarea de mantención" w={230} value={tarea} onChange={(e) => setTarea(e.currentTarget.value)} />
          <NumberInput label="Cada (días)" w={110} min={1} value={dias} onChange={setDias} />
          <NumberInput label="Costo estimado" w={140} min={0} prefix="$" thousandSeparator="." decimalSeparator="," value={costo} onChange={setCosto} />
          <Button variant="default" disabled={!maqId || !tarea.trim()} onClick={programar}>Programar</Button>
        </div>
      )}
      <section className={classes.panel}>
        <header><h2>Mantenimiento programado</h2><span className="cap">{vencidas} vencida(s)</span></header>
        <div className={classes.scroll}>
          <table className={classes.tbl}>
            <thead><tr><th>Equipo y tarea</th><th>Frecuencia</th><th>Última</th><th>Próxima</th><th>Estado</th><th className={classes.r}>Costo</th><th /></tr></thead>
            <tbody>
              {lista.map((p) => {
                const d = diasPara(p);
                return (
                  <tr key={p.id}>
                    <td><b>{nombre(p.maqId)}</b><small>{p.tarea}</small></td><td className="num">{p.cadaDias} d</td><td className="num">{isoToDmy(p.ultima)}</td><td className="num">{isoToDmy(proxima(p))}</td>
                    <td><span className={classes.chip} data-tone={d < 0 ? 'crit' : d <= 14 ? 'warn' : 'ok'}>{d < 0 ? `Vencida ${-d} d` : `En ${d} d`}</span></td>
                    <td className={`${classes.r} num`}>{clp(p.costo)}</td>
                    <td>{edita && <Button size="compact-xs" variant="default" onClick={() => registrar(p)}>Registrar ejecución</Button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      {hechas.length > 0 && <p className={classes.note}>Ejecutadas en esta sesión: {hechas.map((h) => `${h.tarea} · ${nombre(h.maqId)} (${clp(h.costo)})`).join('; ')}.</p>}
      <section className={classes.panel}>
        <header><h2>Costo por kilómetro y fondo de mantención</h2><span className="cap">vehículos</span></header>
        <div className={classes.scroll}>
          <table className={classes.tbl}>
            <thead><tr><th>Vehículo</th>{CAMPOS.map(([k, l]) => <th key={k}>{l}</th>)}<th className={classes.r}>Costo por km</th><th className={classes.r}>Aporte al fondo al mes</th></tr></thead>
            <tbody>
              {vehiculos.map((v) => {
                const c = clpKm(v);
                return (
                  <tr key={v.id}>
                    <td><b>{v.nombre}</b></td>
                    {CAMPOS.map(([k, l]) => <td key={k}><NumberInput size="xs" w={100} min={0} hideControls thousandSeparator="." decimalSeparator="," disabled={!edita} aria-label={`${l} de ${v.nombre}`} value={v[k] as number} onChange={(x) => vehiculoStore.update(v.id, { [k]: Number(x) || 0 })} /></td>)}
                    <td className={`${classes.r} num`}><b>{clp(Math.round(c.total))}</b><small>capital {clp(Math.round(c.capital))} · combustible {clp(Math.round(c.combustible))}</small></td>
                    <td className={`${classes.r} num`}>{clp(v.mantKm * v.kmMes)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <p className={classes.note}>Datos de ejemplo. Costo por km = (reposición − reventa) ÷ vida útil + mantención + combustible.</p>
    </>
  );
}
