'use client';

import { useState } from 'react';
import { Button, Modal, Select } from '@mantine/core';
import { isoToDmy, kardexStore } from '@/lib/data';
import classes from '@/components/modulo.module.css';

export function Kardex() {
  const movs = kardexStore.use();
  const [abierto, setAbierto] = useState(false);
  const [mat, setMat] = useState<string | null>(null);
  const materiales = [...new Map(movs.map((m) => [m.matId, m.descripcion])).entries()];
  const lista = mat ? movs.filter((m) => m.matId === mat) : movs;
  return (
    <>
      <Button size="sm" variant="default" onClick={() => setAbierto(true)}>Libro de movimientos</Button>
      <Modal opened={abierto} onClose={() => setAbierto(false)} size={780} padding="lg" title={<b>Libro de movimientos</b>}>
        <Select mb="sm" clearable searchable aria-label="Filtrar por material" placeholder="Todos los materiales" value={mat} onChange={setMat} data={materiales.map(([value, label]) => ({ value, label }))} />
        <div className={classes.scroll} style={{ maxHeight: '55vh', overflow: 'auto' }}>
          <table className={classes.tbl}>
            <thead><tr><th>Fecha</th><th>Material</th><th>Motivo</th><th className={classes.r}>Entrada</th><th className={classes.r}>Salida</th><th className={classes.r}>Saldo</th></tr></thead>
            <tbody>
              {lista.map((m) => (
                <tr key={m.id}>
                  <td className="num">{isoToDmy(m.fecha)}</td><td>{m.descripcion}</td><td>{m.motivo}</td>
                  <td className={`${classes.r} num`}>{m.delta > 0 ? m.delta : ''}</td><td className={`${classes.r} num`}>{m.delta < 0 ? -m.delta : ''}</td><td className={`${classes.r} num`}><b>{m.saldo}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Modal>
    </>
  );
}
