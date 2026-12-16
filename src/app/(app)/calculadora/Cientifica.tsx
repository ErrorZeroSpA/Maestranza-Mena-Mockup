'use client';

import { useState } from 'react';
import { TextInput } from '@mantine/core';
import { evaluar } from '@/lib/calculo';
import classes from './herramientas.module.css';

const TECLAS = ['7', '8', '9', '/', '(', ')', '4', '5', '6', '*', '^', 'sqrt(', '1', '2', '3', '-', 'sin(', 'cos(', '0', '.', 'pi', '+', 'tan(', 'log(', 'C', '⌫', '%', 'ln(', 'abs(', '='];
const ROTULO: Record<string, string> = { '/': '÷', '*': '×', '-': '−', pi: 'π', 'sqrt(': '√(' };

function Calculadora({ n }: { n: number }) {
  const [expr, setExpr] = useState('');
  const [res, setRes] = useState<{ texto: string; error?: boolean }>({ texto: '—' });
  const calcular = () => {
    try { setRes({ texto: evaluar(expr).toLocaleString('es-CL', { maximumFractionDigits: 8 }) }); }
    catch (e) { setRes({ texto: (e as Error).message, error: true }); }
  };
  const pulsar = (k: string) => {
    if (k === 'C') { setExpr(''); setRes({ texto: '—' }); }
    else if (k === '⌫') setExpr((x) => x.slice(0, -1));
    else if (k === '=') calcular();
    else setExpr((x) => x + k);
  };
  return (
    <section className={classes.card}>
      <h3>Calculadora {n}</h3>
      <TextInput aria-label={`Expresión de la calculadora ${n}`} placeholder="Ej. sqrt(144)+sin(pi/2)" value={expr}
        onChange={(e) => setExpr(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') calcular(); }} classNames={{ input: 'mono' }} />
      <output className={classes.res} data-error={res.error || undefined}>{res.texto}</output>
      <div className={classes.teclas}>
        {TECLAS.map((k) => <button key={k} type="button" data-eq={k === '=' || undefined} onClick={() => pulsar(k)}>{ROTULO[k] ?? k}</button>)}
      </div>
      <p className={classes.nota}>Trigonometría en radianes. Enter calcula.</p>
    </section>
  );
}

export function Cientifica() {
  return <div className={classes.par}><Calculadora n={1} /><Calculadora n={2} /></div>;
}
