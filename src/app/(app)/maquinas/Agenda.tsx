'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { SegmentedControl, Select } from '@mantine/core';
import { AgendaLineal, FilaAgenda, horasOcupadas, ItemAgenda } from '@/components/AgendaLineal';
import classes from '@/components/modulo.module.css';
import { HOY, isoToDmy, maqStore } from '@/lib/data';
import { horasEfectivas } from '@/lib/horarios';
import { diaSemana, estadoDe, Proceso, procStore, Taller, tramos, wFin } from '@/lib/procesos';

const DIA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const addDia = (iso: string, n: number) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const MAQ_TALLER: Partial<Record<Taller, string[]>> = { Corte: ['q1', 'q2'], Armado: ['q5'], Soldadura: ['q6'], Mecanizado: ['q3', 'q4'], Tratamientos: ['q7', 'q8'] };
/** Equipo que usa un proceso: se reparte entre los equipos del taller. */
const equipoDe = (p: Proceso) => { const c = MAQ_TALLER[p.taller]; return c ? c[(p.idx + p.otr) % c.length] : undefined; };
const diasLaborales = (n: number) => Array.from({ length: n * 2 }, (_, i) => addDia(HOY, i)).filter((d) => horasEfectivas(d) > 0).slice(0, n);

/** Agenda de equipos: la misma programación del Centro de procesos, sin registros de reserva duplicados. */
export function AgendaEquipos() {
  const router = useRouter();
  const maqs = maqStore.use();
  const procs = procStore.use();
  const [vista, setVista] = useState('dia');
  const [dia, setDia] = useState(HOY);
  const dias = diasLaborales(15);
  const cap = horasEfectivas(dia);

  const reservasDe = (maqId: string, iso: string) => procs
    .filter((p) => p.pct < 100 && equipoDe(p) === maqId)
    .flatMap((p) => tramos(p.w0, wFin(p)).filter((s) => s.iso === iso).map((s) => ({ p, ...s })));
  /** Bloqueo por estado de la máquina: detenida, hoy; en mantención, hoy y el siguiente día laboral. */
  const bloqueada = (m: (typeof maqs)[number], iso: string) =>
    (m.estado === 'Detenida' && iso === HOY) || (m.estado === 'Mantención' && (iso === HOY || iso === diasLaborales(2)[1]));

  const filas = useMemo<FilaAgenda[]>(() => maqs.map((m) => {
    const res = reservasDe(m.id, dia);
    const cruza = (a: (typeof res)[number]) => res.some((b) => b !== a && b.h0 < a.h1 && a.h0 < b.h1);
    const items: ItemAgenda[] = res.map((r) => {
      const e = estadoDe(r.p);
      return { id: r.p.id, texto: `${r.p.codigo} · ${r.p.nombre}`, h0: r.h0, h1: r.h1, tono: cruza(r) ? 'conflict' : ['working', 'late', 'risk'].includes(e) ? 'working' : 'plan', onClick: () => router.push(`/gantt?proc=${r.p.id}`) };
    });
    const bloq = bloqueada(m, dia);
    if (bloq) items.unshift({ id: `b${m.id}`, texto: m.estado === 'Mantención' ? 'En mantención' : `Detenida${m.causa ? ` · ${m.causa}` : ''}`, h0: 0, h1: cap, tono: 'blocked' });
    const choques = items.filter((i) => i.tono === 'conflict').length;
    return {
      id: m.id, titulo: m.nombre, grupo: m.area, items,
      aviso: choques ? { texto: `Conflicto: ${choques} reservas se cruzan`, tono: 'crit' as const } : bloq ? { texto: m.estado, tono: 'warn' as const } : undefined,
      sub: `${Math.max(0, cap - horasOcupadas(items.filter((i) => i.tono !== 'blocked'))).toFixed(1).replace('.0', '')} h disponibles`,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [maqs, procs, dia, cap, router]);

  const semana = diasLaborales(7);
  return (
    <>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 12 }}>
        <SegmentedControl size="sm" value={vista} onChange={setVista} data={[{ value: 'dia', label: 'Día' }, { value: 'semana', label: '7 días' }]} aria-label="Vista de la agenda" />
        {vista === 'dia' && <Select label="Día" size="sm" w={170} allowDeselect={false} value={dia} onChange={(v) => v && setDia(v)} data={dias.map((d) => ({ value: d, label: `${DIA[diaSemana(d)]} ${isoToDmy(d).slice(0, 5)}${d === HOY ? ' · hoy' : ''}` }))} />}
      </div>
      {vista === 'dia' ? (
        <AgendaLineal filas={filas} cap={cap} etiqueta="Equipo" />
      ) : (
        <section className={classes.panel}>
          <div className={classes.scroll}>
            <table className={classes.tbl}>
              <thead><tr><th>Equipo</th>{semana.map((d) => <th key={d} className={classes.r}>{DIA[diaSemana(d)]} {isoToDmy(d).slice(0, 5)}</th>)}</tr></thead>
              <tbody>
                {maqs.map((m) => (
                  <tr key={m.id}>
                    <td><b>{m.nombre}</b><small>{m.area}</small></td>
                    {semana.map((d) => {
                      const c = horasEfectivas(d);
                      if (bloqueada(m, d)) return <td key={d} className={classes.r}><span className={classes.chip} data-tone="crit">Bloqueada</span></td>;
                      const h = horasOcupadas(reservasDe(m.id, d));
                      const pct = c ? Math.round((h / c) * 100) : 0;
                      return <td key={d} className={`${classes.r} num`}><span className={classes.chip} data-tone={pct > 100 ? 'crit' : pct >= 80 ? 'warn' : pct > 0 ? 'ok' : undefined}>{pct}%</span><small>{h} h de {c}</small></td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <p className={classes.note} style={{ marginTop: 10 }}>Las reservas salen de los procesos del Centro de procesos (taller → equipos); no se registran dos veces. Una máquina detenida o en mantención queda bloqueada. Si dos procesos se cruzan en el mismo equipo, se marcan en rojo.</p>
    </>
  );
}
