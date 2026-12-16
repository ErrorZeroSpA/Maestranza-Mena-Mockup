'use client';

import { useState } from 'react';
import { NumberInput, Select, Textarea } from '@mantine/core';
import { areaDe, Figura, FIGURAS } from '@/lib/calculo';
import classes from './herramientas.module.css';

const EJEMPLO = { poligono: '0,0\n1000,0\n1000,400\n450,650\n0,400', compuesta: '+rect 1000 500\n-circulo 100' };
const fmt = (n: number, d: number) => n.toLocaleString('es-CL', { maximumFractionDigits: d });

export function Areas() {
  const [figura, setFigura] = useState<Figura>('rect');
  const [dims, setDims] = useState([1000, 600, 400]);
  const [textos, setTextos] = useState(EJEMPLO);
  const conTexto = figura === 'poligono' || figura === 'compuesta';
  let res: { area: number } | { error: string };
  try { res = { area: areaDe(figura, dims, conTexto ? textos[figura] : '') }; }
  catch (e) { res = { error: (e as Error).message }; }

  return (
    <section className={classes.card}>
      <h3>Área de figuras</h3>
      <Select label="Geometría" allowDeselect={false} value={figura} onChange={(v) => v && setFigura(v as Figura)} data={FIGURAS.map(({ value, label }) => ({ value, label }))} />
      {conTexto ? (
        <Textarea label={figura === 'poligono' ? 'Vértices «x,y» en mm, uno por línea' : 'Piezas: +rect largo ancho · -circulo diámetro · +triangulo base altura'}
          autosize minRows={4} value={textos[figura]} classNames={{ input: 'mono' }}
          onChange={(e) => { const v = e.currentTarget.value; setTextos((t) => ({ ...t, [figura]: v })); }} />
      ) : (
        <div className={classes.dims}>
          {FIGURAS.find((f) => f.value === figura)!.campos.map((label, i) => (
            <NumberInput key={label} label={label} min={0} decimalScale={2} value={dims[i]} onChange={(v) => setDims((d) => d.map((x, j) => (j === i ? Number(v) || 0 : x)))} />
          ))}
        </div>
      )}
      <output className={classes.res} data-error={'error' in res || undefined}>
        {'error' in res ? res.error : <>{fmt(res.area / 1e6, 4)} m² <small>{fmt(res.area, 2)} mm²</small></>}
      </output>
    </section>
  );
}
