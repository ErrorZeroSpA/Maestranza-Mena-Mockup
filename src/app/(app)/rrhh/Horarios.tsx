'use client';

import { useMemo, useState } from 'react';
import { Button, Select, TextInput } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { notifications } from '@mantine/notifications';
import classes from '@/components/modulo.module.css';
import { HOY, isoToDmy, logEvent, uid } from '@/lib/data';
import { asigGrupoStore, DiaJornada, excepcionStore, grupoStore, horasEfectivas, horasNetas, horasSemana, TipoExcepcion } from '@/lib/horarios';
import { usePerm } from '@/lib/roles';
import { CAL, diaSemana, idxDia, procStore, tramos, wFin } from '@/lib/procesos';
import { trabStore } from '@/lib/spec';
import cal from './calendario.module.css';

const DIAS = [[1, 'Lunes'], [2, 'Martes'], [3, 'Miércoles'], [4, 'Jueves'], [5, 'Viernes']] as const;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Jornada semanal por grupo, con almuerzo escalonado. Horas netas = (fin − inicio − almuerzo) / 60. */
export function Horarios() {
  const edita = usePerm()('rrhh.edit');
  const grupos = grupoStore.use();
  const asig = asigGrupoStore.use();
  const trabs = trabStore.use();

  const cambiar = (gid: string, d: number, campo: keyof DiaJornada, v: string) => {
    const g = grupos.find((x) => x.id === gid)!;
    const dia = { ...g.dias[d], [campo]: campo === 'alm' ? Math.max(0, Number(v) || 0) : v };
    grupoStore.update(gid, { dias: { ...g.dias, [d]: dia } });
  };
  return (
    <>
      {grupos.map((g) => (
        <section key={g.id} className={classes.panel}>
          <header><h2>{g.nombre}</h2><span className={classes.chip} data-tone="ok">{horasSemana(g)} h netas por semana</span></header>
          <div className={classes.scroll}>
            <table className={classes.tbl}>
              <thead><tr><th>Día</th><th>Inicio</th><th>Término</th><th>Inicio almuerzo</th><th className={classes.r}>Almuerzo (min)</th><th className={classes.r}>Horas netas</th></tr></thead>
              <tbody>
                {DIAS.map(([n, nombre]) => {
                  const d = g.dias[n];
                  return (
                    <tr key={n}>
                      <td><b>{nombre}</b></td>
                      {(['ini', 'fin', 'almIni'] as const).map((c) => (
                        <td key={c}><TextInput size="xs" w={90} type="time" disabled={!edita} aria-label={`${nombre} ${c}`} value={d[c]} onChange={(e) => cambiar(g.id, n, c, e.currentTarget.value)} /></td>
                      ))}
                      <td className={classes.r}><TextInput size="xs" w={70} type="number" min={0} disabled={!edita} aria-label={`${nombre} almuerzo`} value={String(d.alm)} onChange={(e) => cambiar(g.id, n, 'alm', e.currentTarget.value)} style={{ marginLeft: 'auto' }} /></td>
                      <td className={`${classes.r} num`}><b>{horasNetas(d)} h</b></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      <section className={classes.panel}>
        <header><h2>Grupo de cada trabajador</h2></header>
        <div className={classes.scroll}>
          <table className={classes.tbl}>
            <thead><tr><th>Trabajador</th><th>Cargo</th><th>Grupo de horario</th></tr></thead>
            <tbody>
              {trabs.map((t) => (
                <tr key={t.id}>
                  <td><b>{t.nombre}</b></td><td>{t.cargo}</td>
                  <td><Select size="xs" w={240} allowDeselect={false} disabled={!edita} aria-label={`Grupo de ${t.nombre}`} value={asig.find((a) => a.id === t.id)?.grupo ?? 'ga'}
                    data={grupos.map((g) => ({ value: g.id, label: g.nombre }))} onChange={(v) => v && asigGrupoStore.update(t.id, { grupo: v })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <p className={classes.note}>Los horarios son los iniciales de ejemplo. El Centro de procesos usa por ahora la jornada estándar (lun 7 h, mar–jue 9 h, vie 6 h).</p>
    </>
  );
}

/** Calendario mensual con feriados y excepciones. Avisa de reservas en días sin jornada, sin borrarlas. */
export function Calendario() {
  const edita = usePerm()('rrhh.edit');
  const ex = excepcionStore.use();
  const procs = procStore.use();
  const [mes, setMes] = useState(HOY.slice(0, 7));
  const [f, setF] = useState<{ fecha: string; tipo: TipoExcepcion; nota: string }>({ fecha: HOY, tipo: 'Feriado', nota: '' });

  const [anio, m] = mes.split('-').map(Number);
  const primer = `${mes}-01`;
  const offset = (diaSemana(primer) + 6) % 7;
  const nDias = new Date(anio, m, 0).getDate();
  const celdas = [...Array(offset).fill(null), ...Array.from({ length: nDias }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`)];
  const reservasEn = (iso: string) => new Set(procs.filter((p) => tramos(p.w0, wFin(p)).some((t) => t.iso === iso)).map((p) => p.id)).size;
  const horasMes = celdas.reduce((a, iso) => a + (iso ? horasEfectivas(iso, ex) : 0), 0);
  const meses = Array.from({ length: 6 }, (_, i) => { const d = new Date(2026, 9 + i, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; });
  const afectadas = ex.filter((e) => horasEfectivas(e.fecha, ex) < (CAL[idxDia(e.fecha)]?.cap ?? 0) && reservasEn(e.fecha) > 0);

  const agregar = () => {
    if (ex.some((e) => e.fecha === f.fecha)) { notifications.show({ title: 'Ya existe una excepción ese día', message: 'Elimínala primero para cambiarla.', color: 'red' }); return; }
    excepcionStore.add({ id: uid('x'), ...f });
    logEvent(`Calendario: ${f.tipo.toLowerCase()} el ${isoToDmy(f.fecha)}${f.nota ? ` (${f.nota})` : ''}`, 'otr');
    const n = reservasEn(f.fecha);
    notifications.show({ title: 'Excepción registrada', message: n && f.tipo !== 'Medio día' ? `Hay reservas en ese día (${n} procesos). No se borran: reprograma desde el Centro de procesos.` : f.fecha, color: n ? 'orange' : 'teal' });
    setF({ ...f, nota: '' });
  };

  return (
    <>
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 12 }}>
        <Select label="Mes" size="sm" w={200} allowDeselect={false} value={mes} onChange={(v) => v && setMes(v)} data={meses.map((x) => ({ value: x, label: `${MESES[Number(x.slice(5)) - 1]} ${x.slice(0, 4)}` }))} />
        <span className={classes.chip} data-tone="ok">{horasMes} h ordinarias en el mes</span>
      </div>
      <div className={cal.leyenda}>
        <span data-k="lab">Día laboral</span><span data-k="med">Medio día</span><span data-k="no">Sin jornada (fin de semana, feriado o no laborable)</span><span data-k="hoy">Hoy</span>
      </div>
      <div className={cal.grilla}>
        {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => <div key={d} className={cal.cab}>{d}</div>)}
        {celdas.map((iso, i) => {
          if (!iso) return <div key={`v${i}`} />;
          const h = horasEfectivas(iso, ex);
          const base = CAL[idxDia(iso)]?.cap ?? 0;
          const e = ex.find((x) => x.fecha === iso);
          const k = h === 0 ? 'no' : h < base ? 'med' : 'lab';
          const n = reservasEn(iso);
          return (
            <div key={iso} className={cal.dia} data-k={k} data-hoy={iso === HOY || undefined}>
              <b>{Number(iso.slice(8))}</b>
              <span>{h} h</span>
              {e && <em title={e.nota}>{e.tipo}{e.nota ? ` · ${e.nota}` : ''}</em>}
              {n > 0 && h === 0 && <em data-w>⚠ {n} reservas</em>}
            </div>
          );
        })}
      </div>
      {afectadas.length > 0 && <p className={classes.note} style={{ marginTop: 10 }}>⚠ Hay reservas en días con jornada reducida: {afectadas.map((e) => isoToDmy(e.fecha)).join(', ')}. No se borran; hay que reprogramarlas.</p>}

      <section className={classes.panel} style={{ marginTop: 16 }}>
        <header><h2>Excepciones del calendario</h2></header>
        {edita && (
          <div className={classes.body} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <DateInput label="Fecha" size="sm" w={150} valueFormat="DD-MM-YYYY" value={f.fecha} onChange={(v) => v && setF({ ...f, fecha: v })} />
            <Select label="Tipo" size="sm" w={160} allowDeselect={false} data={['Feriado', 'Medio día', 'No laborable']} value={f.tipo} onChange={(v) => v && setF({ ...f, tipo: v as TipoExcepcion })} />
            <TextInput label="Nota" size="sm" w={240} value={f.nota} onChange={(e) => setF({ ...f, nota: e.currentTarget.value })} />
            <Button color="forja" size="sm" onClick={agregar}>Agregar excepción</Button>
          </div>
        )}
        <div className={classes.scroll}>
          <table className={classes.tbl}>
            <thead><tr><th>Fecha</th><th>Tipo</th><th>Nota</th><th className={classes.r}>Reservas ese día</th><th /></tr></thead>
            <tbody>
              {[...ex].sort((a, b) => a.fecha.localeCompare(b.fecha)).map((e) => (
                <tr key={e.id}>
                  <td className="num">{isoToDmy(e.fecha)}</td><td>{e.tipo}</td><td>{e.nota || '—'}</td>
                  <td className={`${classes.r} num`}>{reservasEn(e.fecha)}</td>
                  <td>{edita && <Button size="compact-xs" variant="subtle" color="red" onClick={() => excepcionStore.remove(e.id)}>Quitar</Button>}</td>
                </tr>
              ))}
              {ex.length === 0 && <tr><td colSpan={5} className={classes.empty}>Sin excepciones.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      <p className={classes.note}>No hay feriados oficiales cargados: los de ejemplo son los de diciembre y enero. El Centro de procesos usa por ahora el calendario estándar; las excepciones se reflejan aquí, en la agenda y en la Hora Hombre.</p>
    </>
  );
}
