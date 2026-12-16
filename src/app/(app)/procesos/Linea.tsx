'use client';

import { useState } from 'react';
import { ActionIcon, Button, MultiSelect, NumberInput, Select } from '@mantine/core';
import { IconTrash } from '@tabler/icons-react';
import { catalogoStore, nuevoCodigo, ordenar, Paso, pasoDe, predsPosibles, Ruta, rutaStore } from '@/lib/cubicacion';
import mod from '@/components/modulo.module.css';
import classes from './procesos-config.module.css';

const W = 172, H = 62, GX = 46, GY = 16;

/** Grafo por niveles: cada columna es un nivel de dependencia. */
function Grafo({ pasos }: { pasos: Paso[] }) {
  const { nivel } = ordenar(pasos);
  const filas = new Map<number, number>();
  const pos = new Map(pasos.map((p) => {
    const n = nivel.get(p.id) ?? 0;
    const f = filas.get(n) ?? 0;
    filas.set(n, f + 1);
    return [p.id, { x: n * (W + GX), y: f * (H + GY) }];
  }));
  const ancho = Math.max(W, ...[...pos.values()].map((p) => p.x + W));
  const alto = Math.max(H, ...[...pos.values()].map((p) => p.y + H));
  return (
    <div className={classes.grafo}>
      <div style={{ position: 'relative', width: ancho, height: alto }}>
        <svg width={ancho} height={alto} aria-hidden>
          <defs><marker id="punta" viewBox="0 0 8 8" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0 L8 4 L0 8 Z" fill="currentColor" /></marker></defs>
          {pasos.flatMap((p) => p.preds.map((k) => {
            const a = pos.get(k), b = pos.get(p.id);
            if (!a || !b) return null;
            const x1 = a.x + W, y1 = a.y + H / 2, x2 = b.x - 1, y2 = b.y + H / 2, m = x2 - GX / 2;
            return <path key={`${k}-${p.id}`} d={`M${x1} ${y1} H${m} V${y2} H${x2}`} fill="none" stroke="currentColor" strokeWidth="1.5" markerEnd="url(#punta)" />;
          }))}
        </svg>
        {pasos.map((p) => (
          <div key={p.id} className={classes.nodo} style={{ left: pos.get(p.id)!.x, top: pos.get(p.id)!.y, width: W, height: H }}>
            <b>{p.nombre}</b>
            <small className="mono">{p.id} · {p.dur} h · {p.personas} pers.</small>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Linea({ ruta, edita }: { ruta: Ruta; edita: boolean }) {
  const ops = catalogoStore.use().filter((o) => o.activa);
  const [op, setOp] = useState<string | null>(null);
  const { pasos } = ruta;
  const { errores } = ordenar(pasos);
  const guardar = (nuevos: Paso[]) => rutaStore.update(ruta.id, { pasos: nuevos });
  const cambiar = (id: string, c: Partial<Paso>) => guardar(pasos.map((p) => (p.id === id ? { ...p, ...c } : p)));
  const agregar = () => {
    const o = ops.find((x) => x.id === op);
    if (!o) return;
    const finales = pasos.filter((p) => !pasos.some((x) => x.preds.includes(p.id))).map((p) => p.id);
    guardar([...pasos, pasoDe(o, nuevoCodigo(pasos), finales)]);
    setOp(null);
  };
  const quitar = (id: string) => {
    const fuera = pasos.find((p) => p.id === id)!;
    guardar(pasos.filter((p) => p.id !== id).map((p) => (p.preds.includes(id) ? { ...p, preds: [...new Set([...p.preds.filter((k) => k !== id), ...fuera.preds])] } : p)));
  };
  return (
    <>
      {errores.length > 0 && <p className={classes.alerta} role="status">{errores.join(' ')}</p>}
      {pasos.length > 0 && <Grafo pasos={pasos} />}
      {edita && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 12 }}>
          <Select label="Agregar proceso al final" w={320} searchable value={op} onChange={setOp} data={ops.map((o) => ({ value: o.id, label: `${o.nombre} · ${o.taller}` }))} />
          <Button color="forja" disabled={!op} onClick={agregar}>Agregar</Button>
        </div>
      )}
      <section className={mod.panel}>
        <header><h2>Precedencias</h2><span className="cap">{pasos.length} procesos</span></header>
        <div className={mod.scroll}>
          <table className={mod.tbl}>
            <thead><tr><th>Proceso</th><th>Anteriores</th><th>Duración (h)</th><th>Personas</th><th /></tr></thead>
            <tbody>
              {pasos.map((p) => (
                <tr key={p.id}>
                  <td><b>{p.nombre}</b><small>{p.id} · {p.taller}</small></td>
                  <td><MultiSelect size="xs" w={260} disabled={!edita} aria-label={`Anteriores de ${p.id}`} placeholder={p.preds.length ? undefined : 'Inicio'} value={p.preds}
                    onChange={(v) => cambiar(p.id, { preds: v })} data={predsPosibles(p, pasos).map((x) => ({ value: x.id, label: `${x.id} ${x.nombre}` }))} /></td>
                  <td><NumberInput size="xs" w={80} min={0.5} step={0.5} disabled={!edita} aria-label={`Duración de ${p.id}`} value={p.dur}
                    onChange={(v) => cambiar(p.id, { dur: Number(v) || 0, horasMaq: p.horasMaq ? Number(v) || 0 : 0 })} /></td>
                  <td><NumberInput size="xs" w={70} min={1} allowDecimal={false} disabled={!edita} aria-label={`Personas de ${p.id}`} value={p.personas} onChange={(v) => cambiar(p.id, { personas: Number(v) || 0 })} /></td>
                  <td>{edita && <ActionIcon variant="default" color="red" aria-label={`Quitar ${p.id}`} onClick={() => quitar(p.id)}><IconTrash size={14} /></ActionIcon>}</td>
                </tr>
              ))}
              {!pasos.length && <tr><td colSpan={5} className={mod.muted}>La línea está vacía. Agrega el primer proceso.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
