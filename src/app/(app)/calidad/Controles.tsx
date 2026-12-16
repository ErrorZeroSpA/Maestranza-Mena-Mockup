'use client';

import { useState } from 'react';
import { Button, Select, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import classes from '@/components/modulo.module.css';
import { controlStore } from '@/lib/controles';
import { HOY, isoToDmy, logEvent, uid } from '@/lib/data';
import { CALIDAD_SIMBOLO, EstadoCalidad, MODO_CALIDAD, ModoCalidad, Proceso, procStore } from '@/lib/procesos';
import { usePerm, useRolDef } from '@/lib/roles';

const RESULTADOS = (Object.keys(CALIDAD_SIMBOLO) as EstadoCalidad[]).filter((r) => r !== 'Sin revisar');
const nombre = (p: Proceso) => `${p.codigo} · ${p.nombre}`;

export function Controles() {
  const edita = usePerm()('nc.edit');
  const autor = useRolDef().corto;
  const procs = procStore.use();
  const historial = controlStore.use();
  const [sel, setSel] = useState<string | null>(null);
  const [res, setRes] = useState<EstadoCalidad>('Conforme');
  const [obs, setObs] = useState('');
  const [nuevo, setNuevo] = useState<string | null>(null);
  const [modo, setModo] = useState<ModoCalidad>('▤');
  const conControl = procs.filter((p) => p.calidad).sort((a, b) => a.codigo.localeCompare(b.codigo));
  const de = (id: string) => procs.find((p) => p.id === id);
  // un resultado desfavorable exige dejar la observación
  const faltaObs = res !== 'Conforme' && !obs.trim();

  const registrar = () => {
    const p = sel ? de(sel) : undefined;
    if (!p?.calidad || faltaObs) return;
    procStore.update(p.id, { calidad: { ...p.calidad, estado: res } });
    controlStore.add({ id: uid('qc'), procId: p.id, fecha: HOY, resultado: res, observacion: obs.trim(), autor });
    logEvent(`Control ${res.toLowerCase()} en ${nombre(p)}`, 'calidad', p.otrId);
    notifications.show({ message: `Control registrado: ${res}`, color: res === 'Conforme' ? 'teal' : 'orange' });
    setObs(''); setSel(null);
  };
  const planificar = () => {
    if (!nuevo) return;
    procStore.update(nuevo, { calidad: { modo, estado: 'Sin revisar' } });
    setNuevo(null);
  };

  return (
    <>
      {edita && (
        <div style={{ display: 'grid', gap: 10, marginBottom: 14 }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <Select label="Control a registrar" w={300} searchable value={sel} onChange={setSel} data={conControl.map((p) => ({ value: p.id, label: nombre(p) }))} />
            <Select label="Resultado" w={220} allowDeselect={false} value={res} onChange={(v) => v && setRes(v as EstadoCalidad)} data={RESULTADOS} />
            <TextInput label={res === 'Conforme' ? 'Observación' : 'Observación (obligatoria)'} w={300} value={obs} onChange={(e) => setObs(e.currentTarget.value)} />
            <Button color="forja" disabled={!sel || faltaObs} onClick={registrar}>Registrar control</Button>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <Select label="Planificar control en" w={300} searchable value={nuevo} onChange={setNuevo} data={procs.filter((p) => !p.calidad && p.pct < 100).map((p) => ({ value: p.id, label: nombre(p) }))} />
            <Select label="Modalidad" w={300} allowDeselect={false} value={modo} onChange={(v) => v && setModo(v as ModoCalidad)} data={(Object.keys(MODO_CALIDAD) as ModoCalidad[]).map((m) => ({ value: m, label: `${m} ${MODO_CALIDAD[m]}` }))} />
            <Button variant="default" disabled={!nuevo} onClick={planificar}>Planificar</Button>
          </div>
        </div>
      )}
      <section className={classes.panel}>
        <header><h2>Controles por proceso</h2><span className="cap">{conControl.filter((p) => p.calidad!.estado === 'Sin revisar').length} sin revisar de {conControl.length}</span></header>
        <div className={classes.scroll}>
          <table className={classes.tbl}>
            <thead><tr><th>Proceso</th><th>Modalidad</th><th className={classes.r}>Avance</th><th>Resultado vigente</th></tr></thead>
            <tbody>
              {conControl.map((p) => (
                <tr key={p.id}>
                  <td><b>{p.nombre}</b><small>{p.codigo}</small></td><td>{p.calidad!.modo} {MODO_CALIDAD[p.calidad!.modo]}</td><td className={`${classes.r} num`}>{p.pct}%</td>
                  <td><span className={classes.chip} data-tone={p.calidad!.estado === 'Conforme' ? 'ok' : p.calidad!.estado === 'Rechazado' ? 'crit' : 'warn'}>{p.calidad!.estado}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {historial.length > 0 && (
        <section className={classes.panel}>
          <header><h2>Historial de controles</h2></header>
          <div className={classes.scroll}>
            <table className={classes.tbl}>
              <thead><tr><th>Fecha</th><th>Proceso</th><th>Resultado</th><th>Observación</th><th>Registró</th></tr></thead>
              <tbody>{historial.map((h) => <tr key={h.id}><td className="num">{isoToDmy(h.fecha)}</td><td>{de(h.procId) ? nombre(de(h.procId)!) : h.procId}</td><td>{h.resultado}</td><td>{h.observacion || '—'}</td><td>{h.autor}</td></tr>)}</tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
