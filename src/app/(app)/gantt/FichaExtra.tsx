'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button, Checkbox, MultiSelect, NumberInput, Select, Textarea, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { evStore, isoToDmy } from '@/lib/data';
import { trabStore } from '@/lib/spec';
import {
  agregarNota, asignar, candidatosPred, configurar, disponibles, liberar, Proceso, quitarNota, registrarIncidencia, resolverIncidencia, wFin,
} from '@/lib/procesos';
import classes from './procesos.module.css';

interface Props { p: Proceso; procs: Proceso[]; edit: boolean }
const apagado = { margin: 0, color: 'var(--mm-ink-3)' } as const;

export function Personal({ p, procs, edit }: Props) {
  const trabs = trabStore.use();
  const nombre = (id: string) => trabs.find((t) => t.id === id)?.nombre ?? id;
  const libres = disponibles(p, procs);
  return (
    <>
      {p.personas.length ? p.personas.map((id) => {
        const t = trabs.find((x) => x.id === id);
        return (
          <div key={id} className={classes.linea}>
            <span>{nombre(id)} · <span style={{ color: t?.asistencia === 'Presente' ? 'var(--mm-ok)' : 'var(--mm-crit)' }}>{t?.asistencia}</span> · {t?.cargo}</span>
            {edit && <Button size="compact-xs" variant="default" onClick={() => liberar(p, id)}>Liberar</Button>}
          </div>
        );
      }) : <p style={apagado}>Sin personal reservado.</p>}
      {edit && p.req > 0 && p.pct < 100 && (
        <Select size="sm" label="Asignar trabajador" placeholder={libres.length ? 'Del taller, sin cruce de horario' : 'No hay trabajadores libres en este taller'}
          disabled={!libres.length} value={null} onChange={(v) => v && asignar(p, v)} data={libres.map((id) => ({ value: id, label: nombre(id) }))} />
      )}
    </>
  );
}

export function Incidencias({ p, edit }: Omit<Props, 'procs'>) {
  const [texto, setTexto] = useState('');
  const [bloquea, setBloquea] = useState(false);
  useEffect(() => { setTexto(''); setBloquea(false); }, [p.id]);
  if (p.incidencia) return (
    <>
      <p style={{ margin: 0 }}><b>{p.incidencia.bloquea ? 'Bloquea el proceso' : 'Abierta'}:</b> {p.incidencia.texto}</p>
      {edit && <div className={classes.acciones}><Button size="sm" variant="default" onClick={() => resolverIncidencia(p)}>Marcar resuelta</Button></div>}
    </>
  );
  if (!edit || p.pct >= 100) return <p style={apagado}>Sin incidencias abiertas.</p>;
  return (
    <>
      <Textarea size="sm" label="Nueva incidencia" autosize minRows={2} value={texto} onChange={(e) => setTexto(e.currentTarget.value)} />
      <div className={classes.acciones}>
        <Checkbox label="Bloquea el proceso" checked={bloquea} onChange={(e) => setBloquea(e.currentTarget.checked)} mb={6} />
        <Button size="sm" variant="default" disabled={!texto.trim()} onClick={() => { registrarIncidencia(p, texto.trim(), bloquea); setTexto(''); }}>Registrar incidencia</Button>
      </div>
    </>
  );
}

export function Evidencias({ p }: { p: Proceso }) {
  const fotos = evStore.use().filter((e) => e.otr === p.otr);
  return (
    <>
      <p style={{ margin: 0 }}>{fotos.length ? `${fotos.length} registro(s) fotográfico(s) de la OTR ${p.otr}.` : `La OTR ${p.otr} aún no tiene fotos.`}</p>
      {fotos.slice(0, 4).map((f) => <p key={f.id} style={apagado}>{f.etapa ? `${f.etapa} · ` : ''}{f.nota}</p>)}
      <Link href="/evidencia/nueva">Capturar evidencia</Link>
    </>
  );
}

export function Tecnica({ p, procs, edit }: Props) {
  const [desc, setDesc] = useState(p.descripcion);
  const [dur, setDur] = useState<number | string>(p.dur);
  const [req, setReq] = useState<number | string>(p.req);
  useEffect(() => { setDesc(p.descripcion); setDur(p.dur); setReq(p.req); }, [p.id, p.descripcion, p.dur, p.req]);
  const cambiado = desc !== p.descripcion || Number(dur) !== p.dur || Number(req) !== p.req;
  const guardar = () => {
    configurar(p, { descripcion: desc.trim(), dur: Math.max(0.5, Number(dur) || p.dur), req: Math.max(0, Math.round(Number(req) || 0)) });
    notifications.show({ message: 'Configuración del proceso guardada.', color: 'teal' });
  };
  return (
    <>
      <Textarea size="sm" label="Descripción de la actividad" autosize minRows={2} disabled={!edit} value={desc} onChange={(e) => setDesc(e.currentTarget.value)} />
      <div className={classes.acciones}>
        <NumberInput size="sm" w={140} label="Duración (h hábiles)" min={0.5} step={0.5} disabled={!edit} value={dur} onChange={setDur} />
        <NumberInput size="sm" w={120} label="Personas" min={0} allowDecimal={false} disabled={!edit} value={req} onChange={setReq} />
        <Select size="sm" w={210} label="Material propio" disabled={!edit} allowDeselect={false} value={p.material ?? 'no'}
          onChange={(v) => v && configurar(p, { material: v === 'no' ? undefined : (v as Proceso['material']) })}
          data={[{ value: 'no', label: 'No requiere' }, { value: 'rojo', label: 'Falta, sin compra' }, { value: 'amarillo', label: 'Compra incompleta' }, { value: 'verde', label: 'Disponible' }]} />
      </div>
      <Select size="sm" w={230} label="Horas extraordinarias" disabled={!edit} allowDeselect={false} value={p.he ?? 'no'}
        onChange={(v) => v && configurar(p, { he: v === 'no' ? undefined : (v as Proceso['he']) })}
        data={[{ value: 'no', label: 'Sin horas extra' }, { value: '←', label: 'Antes de la jornada' }, { value: '→', label: 'Después de la jornada' }, { value: '↗', label: 'Fin de semana' }]} />
      {edit && cambiado && <div className={classes.acciones}><Button size="sm" color="forja" onClick={guardar}>Guardar cambios</Button></div>}
      <p style={apagado}>Cambiar la duración no mueve a los procesos siguientes.</p>
    </>
  );
}

export function EditorPreds({ p, procs, edit }: Props) {
  if (!edit) return null;
  const cruzados = p.preds.map((k) => procs.find((x) => x.id === k)!).filter((x) => x && wFin(x) > p.w0 + 0.01);
  return (
    <>
      <MultiSelect size="sm" label="Editar predecesores" value={p.preds} onChange={(preds) => configurar(p, { preds })}
        data={candidatosPred(p, procs).map((x) => ({ value: x.id, label: `${x.codigo} · ${x.nombre}` }))} />
      {cruzados.length > 0 && <p className={classes.err}>Parte antes de que termine: {cruzados.map((x) => x.nombre).join(', ')}.</p>}
    </>
  );
}

export function Notas({ p, edit, autor }: Omit<Props, 'procs'> & { autor: string }) {
  const [texto, setTexto] = useState('');
  useEffect(() => { setTexto(''); }, [p.id]);
  const agregar = () => { if (texto.trim()) { agregarNota(p, texto.trim(), autor); setTexto(''); } };
  return (
    <>
      {p.notas.length ? p.notas.map((n) => (
        <div key={n.id} className={classes.linea}>
          <span>{n.texto}<br /><small style={{ color: 'var(--mm-ink-3)' }}>{n.autor} · {isoToDmy(n.fecha)}</small></span>
          {edit && <Button size="compact-xs" variant="subtle" color="red" onClick={() => quitarNota(p, n.id)}>Quitar</Button>}
        </div>
      )) : <p style={apagado}>Sin anotaciones.</p>}
      {edit && (
        <div className={classes.acciones}>
          <TextInput size="sm" w={300} label="Nueva anotación" value={texto} onChange={(e) => setTexto(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') agregar(); }} />
          <Button size="sm" variant="default" onClick={agregar}>Agregar</Button>
        </div>
      )}
    </>
  );
}
