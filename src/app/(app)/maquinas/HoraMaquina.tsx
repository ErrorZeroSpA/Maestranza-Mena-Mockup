'use client';

import { NumberInput } from '@mantine/core';
import classes from '@/components/modulo.module.css';
import { energiaStore, Equipo, equipoStore, horaMaquina } from '@/lib/horaMaquina';
import { usePerm } from '@/lib/roles';
import { clp } from '@/lib/spec';

const CAMPOS: { k: keyof Omit<Equipo, 'id' | 'nombre'>; t: string; w: number; min: number; plata?: boolean }[] = [
  { k: 'compra', t: 'Compra', w: 118, min: 0, plata: true }, { k: 'reposicion', t: 'Reposición', w: 118, min: 0, plata: true }, { k: 'residual', t: 'Residual', w: 108, min: 0, plata: true },
  { k: 'anios', t: 'Años', w: 60, min: 1 }, { k: 'horas', t: 'Horas/año', w: 76, min: 1 }, { k: 'kw', t: 'kW medio', w: 66, min: 0 }, { k: 'mant', t: 'Mant. %', w: 62, min: 0 }, { k: 'otros', t: 'Otros $/h', w: 80, min: 0, plata: true },
];

export function HoraMaquina() {
  const edita = usePerm()('maq.edit');
  const equipos = equipoStore.use();
  const kwh = energiaStore.use()[0]?.clpKwh ?? 0;
  return (
    <>
      <div style={{ marginBottom: 12 }}><NumberInput w={180} label="Energía (CLP por kWh)" min={0} disabled={!edita} value={kwh} onChange={(v) => energiaStore.update('energia', { clpKwh: Number(v) || 0 })} /></div>
      <section className={classes.panel}>
        <header><h2>Costo de la hora máquina por equipo</h2><span className="cap">CLP sin IVA</span></header>
        <div className={classes.scroll}>
          <table className={classes.tbl}>
            <thead><tr><th>Equipo</th><th className={classes.r}>Hora máquina</th>{CAMPOS.map((c) => <th key={c.k}>{c.t}</th>)}</tr></thead>
            <tbody>
              {equipos.map((e) => {
                const h = horaMaquina(e, kwh);
                return (
                  <tr key={e.id}>
                    <td><b>{e.nombre}</b></td>
                    <td className={`${classes.r} num`} title={`Capital ${clp(h.capital)} · mantención ${clp(h.mantencion)} · energía ${clp(h.energia)} · otros ${clp(h.otros)}`}>
                      <b>{clp(h.total)}</b><small>cap. {clp(h.capital)} · mant. {clp(h.mantencion)} · en. {clp(h.energia)}</small>
                    </td>
                    {CAMPOS.map((c) => (
                      <td key={c.k}><NumberInput size="xs" w={c.w} min={c.min} hideControls disabled={!edita} thousandSeparator="." decimalSeparator="," prefix={c.plata ? '$' : undefined} aria-label={`${c.t} de ${e.nombre}`} value={e[c.k]} onChange={(v) => equipoStore.update(e.id, { [c.k]: Math.max(c.min, Number(v) || 0) })} /></td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <p className={classes.note}>Hora máquina = (compra − residual) ÷ (años × horas anuales) + reposición × % de mantención ÷ horas anuales + kW medio × precio del kWh + otros. Los valores son de ejemplo y se deben validar.</p>
    </>
  );
}
