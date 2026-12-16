'use client';

import { useState } from 'react';
import { NumberInput, Select } from '@mantine/core';
import { costoPaso, costoRuta, NIVEL, Paso, precio, Ruta, rutaStore, URGENCIA } from '@/lib/cubicacion';
import { clp } from '@/lib/spec';
import mod from '@/components/modulo.module.css';
import classes from './procesos-config.module.css';

const COLS: [k: keyof Paso, label: string, w: number][] = [
  ['clpHH', 'Valor HH', 95], ['horasMaq', 'Horas máquina', 70], ['clpHM', 'Valor HM', 90], ['materiales', 'Materiales', 110], ['externo', 'Externo y terreno', 100], ['km', 'Km', 70], ['clpKm', 'Valor km', 80],
];

export function Cubicacion({ ruta, edita }: { ruta: Ruta; edita: boolean }) {
  const [seg, setSeg] = useState(10);
  const [margen, setMargen] = useState(20);
  const [u, setU] = useState('U1');
  const [e, setE] = useState('E2');
  const base = costoRuta(ruta.pasos);
  const r = precio(base, seg, margen, u, e);
  const cambiar = (id: string, k: keyof Paso, v: number) => rutaStore.update(ruta.id, { pasos: ruta.pasos.map((p) => (p.id === id ? { ...p, [k]: v } : p)) });
  return (
    <>
      <section className={mod.panel}>
        <header><h2>Costo directo por operación</h2><span className="cap">sin margen</span></header>
        <div className={mod.scroll}>
          <table className={mod.tbl}>
            <thead><tr><th>Proceso</th><th className={mod.r}>HH</th>{COLS.map(([k, l]) => <th key={k}>{l}</th>)}<th className={mod.r}>Costo directo</th></tr></thead>
            <tbody>
              {ruta.pasos.map((p) => (
                <tr key={p.id}>
                  <td><b>{p.nombre}</b><small>{p.id}</small></td>
                  <td className={`${mod.r} num`}>{p.dur * p.personas}</td>
                  {COLS.map(([k, l, w]) => (
                    <td key={k}><NumberInput size="xs" w={w} min={0} hideControls thousandSeparator="." decimalSeparator="," disabled={!edita} aria-label={`${l} de ${p.id}`} value={p[k] as number} onChange={(v) => cambiar(p.id, k, Number(v) || 0)} /></td>
                  ))}
                  <td className={`${mod.r} num`}><b>{clp(costoPaso(p))}</b></td>
                </tr>
              ))}
              <tr><td colSpan={COLS.length + 2}><b>Costo base</b></td><td className={`${mod.r} num`}><b>{clp(base)}</b></td></tr>
            </tbody>
          </table>
        </div>
      </section>
      <section className={mod.panel}>
        <header><h2>Formación de precio</h2><span className="cap">urgencia y nivel económico</span></header>
        <div className={classes.precio}>
          <NumberInput label="Seguridad (%)" w={130} min={0} max={100} value={seg} onChange={(v) => setSeg(Number(v) || 0)} />
          <NumberInput label="Margen base (%)" w={130} min={0} max={80} value={margen} onChange={(v) => setMargen(Number(v) || 0)} />
          <Select label="Urgencia" w={180} allowDeselect={false} value={u} onChange={(v) => v && setU(v)} data={URGENCIA.map((x) => ({ value: x.value, label: `${x.label} (+${x.m} %)` }))} />
          <Select label="Nivel económico" w={270} allowDeselect={false} value={e} onChange={(v) => v && setE(v)} data={NIVEL.map((x) => ({ value: x.value, label: `${x.label} (${x.m > 0 ? '+' : ''}${x.m} %)` }))} />
          <dl className={classes.total}>
            <div><dt>Costo con seguridad</dt><dd className="num">{clp(Math.round(r.protegido))}</dd></div>
            <div><dt>Margen objetivo</dt><dd className="num">{r.margen} %</dd></div>
            <div><dt>Precio neto</dt><dd className="num">{clp(r.precio)}</dd></div>
          </dl>
        </div>
      </section>
      <p className={mod.note}>Precio = costo base × (1 + seguridad) ÷ (1 − margen). Los porcentajes son de ejemplo, no una política aprobada.</p>
    </>
  );
}
