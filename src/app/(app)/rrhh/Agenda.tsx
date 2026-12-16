'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Select, TextInput } from '@mantine/core';
import { AgendaLineal, FilaAgenda, horasOcupadas, ItemAgenda } from '@/components/AgendaLineal';
import { HOY, isoToDmy } from '@/lib/data';
import { horasEfectivas } from '@/lib/horarios';
import { diaSemana, estadoDe, procStore, sumaDias, tramos, wFin } from '@/lib/procesos';
import { heStore, trabStore } from '@/lib/spec';
import classes from '@/components/modulo.module.css';

const DIA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
export const diasLaborales = (desde: string, n: number) => Array.from({ length: n }, (_, i) => sumaDias(desde, i)).filter((d) => horasEfectivas(d) > 0);

/** Agenda lineal por trabajador: reservas de todas las OTR en el día elegido. */
export function AgendaTrabajadores() {
  const router = useRouter();
  const trabs = trabStore.use();
  const procs = procStore.use();
  const hes = heStore.use();
  const [dia, setDia] = useState(HOY);
  const [area, setArea] = useState('todas');
  const [q, setQ] = useState('');
  const cap = horasEfectivas(dia);

  const filas = useMemo<FilaAgenda[]>(() => {
    const lista = trabs.filter((t) => (area === 'todas' || t.area === area) && t.nombre.toLowerCase().includes(q.toLowerCase()));
    return lista.map((t) => {
      const reservas = procs.filter((p) => p.personas.includes(t.id)).flatMap((p) => tramos(p.w0, wFin(p)).filter((s) => s.iso === dia).map((s) => ({ p, ...s })));
      const cruzan = (a: (typeof reservas)[number]) => reservas.some((b) => b !== a && b.h0 < a.h1 && a.h0 < b.h1);
      const items: ItemAgenda[] = reservas.map((r) => {
        const e = estadoDe(r.p);
        return {
          id: r.p.id, texto: `${r.p.codigo} · ${r.p.nombre}`, h0: r.h0, h1: r.h1, tono: cruzan(r) ? 'conflict' : e === 'done' ? 'done' : ['working', 'late', 'risk'].includes(e) ? 'working' : 'plan',
          titulo: `OTR ${r.p.otr} · ${r.p.nombre}`, onClick: () => router.push(`/gantt?proc=${r.p.id}`),
        };
      });
      const libre = Math.max(0, cap - horasOcupadas(items));
      const ausente = dia === HOY && t.asistencia !== 'Presente';
      const he = hes.filter((h) => h.trabId === t.id && h.fecha === dia);
      return {
        id: t.id, titulo: t.nombre, grupo: t.area, items,
        aviso: ausente ? { texto: `${t.asistencia}${t.motivo ? ` · ${t.motivo}` : ''}${items.length ? ` · reprogramar ${items.length} reserva(s)` : ''}`, tono: items.length ? ('crit' as const) : ('warn' as const) } : undefined,
        sub: `${libre} h sin reservar · ${t.cargo}`,
        extra: he.length ? <span style={{ marginLeft: 6, padding: '0 6px', borderRadius: 3, background: 'var(--mm-warn-bg)', color: 'var(--mm-warn-ink)', fontSize: 10, fontWeight: 700 }}>HE +{he.reduce((a, h) => a + h.horas, 0)} h</span> : undefined,
      };
    });
  }, [trabs, procs, hes, dia, area, q, cap, router]);

  const dias = diasLaborales(HOY, 21);
  return (
    <>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 12 }}>
        <Select label="Día" size="sm" w={170} allowDeselect={false} value={dia} onChange={(v) => v && setDia(v)}
          data={dias.map((d) => ({ value: d, label: `${DIA[diaSemana(d)]} ${isoToDmy(d).slice(0, 5)}${d === HOY ? ' · hoy' : ''}` }))} />
        <Select label="Área" size="sm" w={230} allowDeselect={false} value={area} onChange={(v) => setArea(v ?? 'todas')}
          data={[{ value: 'todas', label: 'Todas las áreas' }, ...[...new Set(trabs.map((t) => t.area))].map((a) => ({ value: a, label: a }))]} />
        <TextInput label="Buscar" size="sm" w={200} placeholder="Nombre" value={q} onChange={(e) => setQ(e.currentTarget.value)} />
      </div>
      <AgendaLineal filas={filas} cap={cap} etiqueta="Trabajador" vacio="Ningún trabajador coincide." />
      <p className={classes.note} style={{ marginTop: 10 }}>Cada barra es una reserva en un proceso de una OTR; al hacer clic abre su ficha en el Centro de procesos. Si dos reservas de una misma persona se cruzan, se marcan en rojo.</p>
    </>
  );
}
