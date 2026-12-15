'use client';

import { useState } from 'react';
import { TextInput } from '@mantine/core';
import classes from '@/components/modulo.module.css';
import { ADICIONAL_EMPLEADOR, hhContractual, hhEmpresa, horasMes, MESES_HH, SUELDO_SUPUESTO } from '@/lib/horarios';
import { clp, trabStore } from '@/lib/spec';

const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Hora Hombre = sueldo mensual / horas netas del mes (contractual) y con adicional del empleador (empresa). */
export function HoraHombre() {
  const trabs = trabStore.use();
  const [q, setQ] = useState('');
  const lista = trabs.filter((t) => (t.nombre + t.cargo).toLowerCase().includes(q.toLowerCase()));
  const ejemplo = trabs[0];
  const horasEj = horasMes('2026-12');
  return (
    <>
      <div style={{ marginBottom: 12 }}><TextInput size="sm" w={260} label="Buscar" placeholder="Nombre o cargo" value={q} onChange={(e) => setQ(e.currentTarget.value)} /></div>
      <section className={classes.panel}>
        <header><h2>Costo de la hora hombre por mes</h2><span className="cap">CLP por hora</span></header>
        <div className={classes.scroll}>
          <table className={classes.tbl}>
            <thead>
              <tr><th>Trabajador</th><th className={classes.r}>Sueldo mensual</th>{MESES_HH.map((m) => <th key={m} className={classes.r}>{MES[Number(m.slice(5)) - 1]} {m.slice(2, 4)}<small>{horasMes(m)} h netas</small></th>)}</tr>
            </thead>
            <tbody>
              {lista.map((t) => {
                const s = SUELDO_SUPUESTO[t.id] ?? 0;
                return (
                  <tr key={t.id}>
                    <td><b>{t.nombre}</b><small>{t.cargo}</small></td>
                    <td className={`${classes.r} num`}>{clp(s)}</td>
                    {MESES_HH.map((m) => {
                      const h = horasMes(m);
                      return <td key={m} className={`${classes.r} num`}><b>{clp(Math.round(hhEmpresa(s, h)))}</b><small>contractual {clp(Math.round(hhContractual(s, h)))}</small></td>;
                    })}
                  </tr>
                );
              })}
              {lista.length === 0 && <tr><td colSpan={2 + MESES_HH.length} className={classes.empty}>Ningún trabajador coincide.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      <p className={classes.note}>
        HH contractual = sueldo ÷ horas netas del mes. HH empresa = (sueldo + {Math.round(ADICIONAL_EMPLEADOR * 100)} % adicional del empleador) ÷ horas netas. No incluye horas extra ni ausencias.
        {ejemplo && ` Ejemplo: ${ejemplo.nombre} en diciembre = ${clp(SUELDO_SUPUESTO[ejemplo.id])} ÷ ${horasEj} h = ${clp(Math.round(hhContractual(SUELDO_SUPUESTO[ejemplo.id], horasEj)))} por hora.`}
        {' '}Los sueldos son supuestos: no hay contratos reales cargados.
      </p>
    </>
  );
}
