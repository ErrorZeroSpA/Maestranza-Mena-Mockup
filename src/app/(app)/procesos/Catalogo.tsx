'use client';

import { useState } from 'react';
import { Button, NumberInput, Select, Switch, TextInput } from '@mantine/core';
import { catalogoStore, Operacion } from '@/lib/cubicacion';
import { Taller, TALLERES } from '@/lib/procesos';
import classes from '@/components/modulo.module.css';

export function Catalogo({ edita }: { edita: boolean }) {
  const ops = catalogoStore.use();
  const [q, setQ] = useState('');
  const [nombre, setNombre] = useState('');
  const [taller, setTaller] = useState<Taller>('Mecanizado');
  const lista = ops.filter((o) => `${o.id} ${o.nombre} ${o.taller} ${o.maquina}`.toLowerCase().includes(q.toLowerCase()));
  const clp = (o: Operacion, k: 'clpHH' | 'clpHM') => (
    <NumberInput size="xs" w={110} min={0} hideControls prefix="$" thousandSeparator="." decimalSeparator="," disabled={!edita} aria-label={`${k === 'clpHH' ? 'Valor hora hombre' : 'Valor hora máquina'} de ${o.nombre}`}
      value={o[k]} onChange={(v) => catalogoStore.update(o.id, { [k]: Number(v) || 0 })} />
  );
  const agregar = () => {
    const n = nombre.trim();
    if (!n || ops.some((o) => o.nombre.toLowerCase() === n.toLowerCase())) return;
    const num = Math.max(0, ...ops.map((o) => Number(o.id.slice(2)))) + 1;
    catalogoStore.add({ id: `PC${String(num).padStart(3, '0')}`, nombre: n, taller, maquina: '', terreno: false, clpHH: 18000, clpHM: 0, activa: true });
    setNombre('');
  };
  return (
    <>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 12 }}>
        <TextInput label="Buscar" w={240} value={q} onChange={(e) => setQ(e.currentTarget.value)} />
        {edita && <>
          <TextInput label="Nueva operación" w={240} value={nombre} onChange={(e) => setNombre(e.currentTarget.value)} />
          <Select label="Taller" w={180} allowDeselect={false} data={TALLERES} value={taller} onChange={(v) => v && setTaller(v as Taller)} />
          <Button variant="default" disabled={!nombre.trim()} onClick={agregar}>Agregar al catálogo</Button>
        </>}
      </div>
      <section className={classes.panel}>
        <header><h2>Catálogo de operaciones</h2><span className="cap">{lista.length} de {ops.length}</span></header>
        <div className={classes.scroll}>
          <table className={classes.tbl}>
            <thead><tr><th>Operación</th><th>Taller</th><th>Máquina o puesto</th><th>Valor HH</th><th>Valor hora máquina</th><th>Activa</th></tr></thead>
            <tbody>
              {lista.map((o) => (
                <tr key={o.id}>
                  <td><b>{o.nombre}</b><small>{o.id}{o.terreno ? ' · en terreno' : ''}</small></td>
                  <td>{o.taller}</td>
                  <td>{o.maquina || <span className={classes.muted}>—</span>}</td>
                  <td>{clp(o, 'clpHH')}</td>
                  <td>{clp(o, 'clpHM')}</td>
                  <td><Switch size="xs" color="forja" disabled={!edita} aria-label={`${o.nombre} activa`} checked={o.activa} onChange={(e) => catalogoStore.update(o.id, { activa: e.currentTarget.checked })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <p className={classes.note}>Valores de ejemplo. Al agregar un proceso a una línea, sus tarifas se copian: cambiarlas aquí no altera estudios anteriores.</p>
    </>
  );
}
