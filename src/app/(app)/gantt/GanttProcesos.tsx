'use client';

import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Button, Checkbox, Drawer, NumberInput, Select, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { PageHead } from '@/components/PageHead';
import { Perm, usePerm } from '@/lib/roles';
import { HOY, isoToDmy, otrStore } from '@/lib/data';
import { trabStore } from '@/lib/spec';
import {
  CALIDAD_SIMBOLO, cambiarEstadoManual, CAL, cruces, diaSemana, dotacion, ESTADO_LABEL, EstadoCalidad, EstadoProc, estadoDe, fechaDe, FERIADOS,
  hhExtra, hhPres, hhTrab, horaTxt, idxDia, MODO_CALIDAD, nombrePersona, procStore, Proceso, puedeAvanzar, registrarAvance, sucesores, sumaDias,
  TALLERES, tramos, W_AHORA, wFin,
} from '@/lib/procesos';
import classes from './procesos.module.css';

const DIA_CORTO = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const ESTADOS = Object.keys(ESTADO_LABEL) as EstadoProc[];
const SIMBOLO_HE = { '←': 'antes de la jornada', '→': 'después de la jornada', '↗': 'fin de semana' } as const;
const lunes = (iso: string) => sumaDias(iso, -((diaSemana(iso) + 6) % 7));
const fechaHora = (w: number) => { const f = fechaDe(w); return `${isoToDmy(f.iso)} ${horaTxt(f.h)}`; };

export type Vista = 'procesos' | 'lineal' | 'otr';
export function SelectorVista({ vista, onChange }: { vista: Vista; onChange: (v: Vista) => void }) {
  return (
    <Select
      label="Vista" size="sm" w={230} allowDeselect={false} value={vista} onChange={(v) => v && onChange(v as Vista)}
      data={[{ value: 'procesos', label: 'Gantt de procesos' }, { value: 'lineal', label: 'Lineal con dependencias' }, { value: 'otr', label: 'Resumen por OTR (planificar)' }]}
    />
  );
}

export function GanttProcesos({ lineal, vista }: { lineal?: boolean; vista: ReactNode }) {
  const can = usePerm();
  const procs = procStore.use();
  const otrs = otrStore.use();
  const trabs = trabStore.use();
  const wrapRef = useRef<HTMLDivElement>(null);

  const [fOtr, setFOtr] = useState('todas');
  const [fTaller, setFTaller] = useState('todos');
  const [fEstado, setFEstado] = useState('todos');
  const [fPersona, setFPersona] = useState('todas');
  const [agrupar, setAgrupar] = useState('taller');
  const [semanas, setSemanas] = useState('4');
  const [zoom, setZoom] = useState('18');
  const [desde, setDesde] = useState(lunes(HOY));
  const [selId, setSelId] = useState<string | null>(null);
  const [diaAgenda, setDiaAgenda] = useState(HOY);

  // abre la ficha si se llega desde una agenda (/gantt?proc=ID)
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('proc');
    if (id) setSelId(id);
  }, []);
  const sel = procs.find((p) => p.id === selId) ?? null;
  const tituloOtr = (id: string) => otrs.find((o) => o.id === id)?.titulo ?? '';

  /* ---- filtros ---- */
  const base = useMemo(
    () => procs.filter((p) =>
      (fOtr === 'todas' || p.otrId === fOtr) && (fTaller === 'todos' || p.taller === fTaller) &&
      (fEstado === 'todos' || estadoDe(p) === fEstado) && (fPersona === 'todas' || p.personas.includes(fPersona))),
    [procs, fOtr, fTaller, fEstado, fPersona, trabs],
  );

  /* ---- eje de tiempo: cada día mide según sus horas hábiles ---- */
  const nDias = Number(semanas) * 7;
  const px = Number(zoom);
  const dias = useMemo(() => Array.from({ length: nDias }, (_, i) => sumaDias(desde, i)), [desde, nDias]);
  const eje = useMemo(() => {
    const x = new Map<string, { x: number; w: number; cap: number }>();
    let acc = 0;
    for (const iso of dias) {
      const cap = CAL[idxDia(iso)].cap;
      const w = cap > 0 ? Math.max(76, Math.round(cap * px)) : FERIADOS.includes(iso) && [1, 2, 3, 4, 5].includes(diaSemana(iso)) ? 50 : 30;
      x.set(iso, { x: acc, w, cap });
      acc += w;
    }
    return { x, total: acc };
  }, [dias, px]);

  const visibles = useMemo(
    () => base.filter((p) => tramos(p.w0, wFin(p)).some((t) => eje.x.has(t.iso))),
    [base, eje],
  );
  const fueraDeHorizonte = base.length - visibles.length;

  const ordenadas = useMemo(() => {
    const clave = (p: Proceso) => (agrupar === 'taller' ? String(TALLERES.indexOf(p.taller)).padStart(2, '0') : String(p.otr));
    return [...visibles].sort((a, b) => clave(a).localeCompare(clave(b)) || a.w0 - b.w0);
  }, [visibles, agrupar]);

  /* ---- indicadores y avisos ---- */
  const kpi = useMemo(() => {
    const est = base.map(estadoDe);
    const sinDot = base.filter((p) => dotacion(p) === '−');
    return {
      otr: new Set(base.map((p) => p.otrId)).size,
      pausa: est.filter((e) => e === 'paused').length,
      det: est.filter((e) => e === 'blocked').length,
      incid: base.filter((p) => p.incidencia).length,
      sinDot,
    };
  }, [base, trabs]);
  const conflictos = useMemo(() => cruces(procs), [procs]);

  /* ---- centrar en «ahora» ---- */
  useEffect(() => {
    const el = wrapRef.current;
    const a = ahoraX();
    if (el && a != null) el.scrollLeft = Math.max(0, a - el.clientWidth / 2 + 140);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desde, semanas, zoom, lineal]);

  function posX(iso: string, h: number) {
    const d = eje.x.get(iso);
    if (!d) return null;
    return d.x + (d.cap ? (h / d.cap) * d.w : 0);
  }
  function ahoraX() {
    const f = fechaDe(W_AHORA);
    return posX(f.iso, f.h);
  }

  const abrir = (id: string) => setSelId(id);
  const mover = (n: number) => setDesde((d) => sumaDias(d, n * 7));

  /* ---- agenda del día ---- */
  const agenda = useMemo(() => {
    const lista = trabs.map((t) => {
      const reservas = procs
        .filter((p) => p.personas.includes(t.id))
        .flatMap((p) => tramos(p.w0, wFin(p)).filter((s) => s.iso === diaAgenda).map((s) => ({ p, ...s })));
      return { t, reservas };
    });
    return lista;
  }, [procs, trabs, diaAgenda]);
  const diasAgenda = Array.from({ length: 10 }, (_, i) => sumaDias(HOY, i)).filter((d) => CAL[idxDia(d)].cap > 0);

  const titulo = lineal ? 'Lineal con dependencias' : 'Gantt global de procesos';
  return (
    <>
      <PageHead
        title="Centro de procesos"
        sub={`${titulo} · ${base.length} procesos de ${kpi.otr} OTR · jornada: lun 7 h, mar–jue 9 h, vie 6 h`}
        right={<div className={classes.tools}>{vista}</div>}
      />

      <div className={classes.filtros}>
        <Select label="OTR" size="sm" w={165} allowDeselect={false} value={fOtr} onChange={(v) => setFOtr(v ?? 'todas')}
          data={[{ value: 'todas', label: 'Todas las OTR' }, ...[...new Map(procs.map((p) => [p.otrId, p.otr])).entries()].map(([id, n]) => ({ value: id, label: `OTR ${n}` }))]} />
        <Select label="Taller" size="sm" w={170} allowDeselect={false} value={fTaller} onChange={(v) => setFTaller(v ?? 'todos')}
          data={[{ value: 'todos', label: 'Todos los talleres' }, ...TALLERES.map((t) => ({ value: t, label: t }))]} />
        <Select label="Estado" size="sm" w={170} allowDeselect={false} value={fEstado} onChange={(v) => setFEstado(v ?? 'todos')}
          data={[{ value: 'todos', label: 'Todos los estados' }, ...ESTADOS.map((e) => ({ value: e, label: ESTADO_LABEL[e] }))]} />
        <Select label="Trabajador" size="sm" w={175} allowDeselect={false} value={fPersona} onChange={(v) => setFPersona(v ?? 'todas')}
          data={[{ value: 'todas', label: 'Todas las personas' }, ...trabs.map((t) => ({ value: t.id, label: t.nombre }))]} />
        {!lineal && (
          <>
            <Select label="Agrupar por" size="sm" w={105} allowDeselect={false} value={agrupar} onChange={(v) => setAgrupar(v ?? 'taller')} data={[{ value: 'taller', label: 'Taller' }, { value: 'otr', label: 'OTR' }]} />
            <Select label="Horizonte" size="sm" w={125} allowDeselect={false} value={semanas} onChange={(v) => setSemanas(v ?? '4')} data={[{ value: '2', label: '2 semanas' }, { value: '4', label: '4 semanas' }, { value: '8', label: '8 semanas' }, { value: '12', label: '12 semanas' }]} />
            <Select label="Zoom horario" size="sm" w={105} allowDeselect={false} value={zoom} onChange={(v) => setZoom(v ?? '18')} data={[{ value: '12', label: 'Compacto' }, { value: '18', label: 'Normal' }, { value: '25', label: 'Ampliado' }]} />
            <Button variant="default" size="sm" onClick={() => mover(-1)} aria-label="Semana anterior">‹ Semana</Button>
            <Button variant="default" size="sm" onClick={() => setDesde(lunes(HOY))}>Hoy</Button>
            <Button variant="default" size="sm" onClick={() => mover(1)} aria-label="Semana siguiente">Semana ›</Button>
          </>
        )}
        <Button variant="subtle" size="sm" onClick={() => { setFOtr('todas'); setFTaller('todos'); setFEstado('todos'); setFPersona('todas'); }}>Restablecer filtros</Button>
      </div>

      <div className={classes.avisos}>
        {conflictos.length ? (
          <p className={classes.aviso} data-t="crit">⛔ {conflictos.length} cruce(s) de personal: {conflictos.map((c) => `${nombrePersona(c.persona)} en ${c.a.codigo} y ${c.b.codigo}`).join(' · ')}</p>
        ) : (
          <p className={classes.aviso} data-t="ok">Sin doble asignación: nadie tiene dos procesos a la vez.</p>
        )}
        {kpi.sinDot.length > 0 && (
          <p className={classes.aviso} data-t="warn">⚠ {kpi.sinDot.length} procesos en trabajo sin la dotación requerida: {kpi.sinDot.map((p) => p.codigo).join(', ')}.</p>
        )}
        <p className={classes.aviso}>
          {kpi.otr} OTR · {base.length} procesos · {kpi.pausa} en pausa · {kpi.det} detenidos · {kpi.incid} con incidencia
          {fueraDeHorizonte > 0 && !lineal ? ` · ${fueraDeHorizonte} fuera del horizonte` : ''}
        </p>
      </div>

      <div className={classes.leyenda}>
        {ESTADOS.map((e) => <span key={e} data-e={e}><i />{ESTADO_LABEL[e]}</span>)}
        <span className={classes.sep} />
        <span><b style={{ color: 'var(--mm-area-estructura)' }}>▬</b> avance</span>
        <span><b style={{ color: '#d4aa00' }}>▬</b> avance en horas extra</span>
        <span><b style={{ color: 'var(--mm-crit)' }}>⚠</b> incidencia</span>
        <span><b>M</b> material (rojo falta · amarillo en camino · verde listo)</span>
        <span><b style={{ color: '#7444a1' }}>◆ ▰ ▤ ✓ × ! ?</b> calidad</span>
        <span><b>− ✓ +</b> dotación (falta · correcta · sobrecupo)</span>
      </div>

      {lineal ? (
        <Lineal procs={base} selId={selId} onPick={abrir} tituloOtr={tituloOtr} />
      ) : (
        <div ref={wrapRef} className={classes.wrap}>
          <div className={classes.grid} style={{ ['--tw' as string]: `${eje.total}px` }}>
            <div className={classes.head}>
              <div className={classes.corner}>{agrupar === 'taller' ? 'Taller · proceso' : 'OTR · proceso'}</div>
              <div className={classes.axis}>
                {dias.map((iso) => {
                  const d = eje.x.get(iso)!;
                  const dow = diaSemana(iso);
                  const sinJornada = d.cap === 0;
                  return (
                    <div key={iso} className={classes.dia} style={{ left: d.x, width: d.w }} data-we={sinJornada || undefined} data-hoy={iso === HOY || undefined} title={sinJornada && FERIADOS.includes(iso) ? 'Feriado' : undefined}>
                      {sinJornada ? <b>{DIA_CORTO[dow].slice(0, 1).toUpperCase()}</b> : <><span>{DIA_CORTO[dow]}</span><b>{iso.slice(8)}/{iso.slice(5, 7)}</b><em>{d.cap} h</em></>}
                    </div>
                  );
                })}
                {ahoraX() != null && <span className={classes.ahoraTag} style={{ left: ahoraX()! }}>Ahora · {horaTxt(fechaDe(W_AHORA).h)}</span>}
              </div>
            </div>

            {ordenadas.length === 0 && <p className={classes.vacio}>Ningún proceso coincide con los filtros en este horizonte.</p>}
            {ordenadas.map((p, i) => {
              const grupoActual = agrupar === 'taller' ? p.taller : `OTR ${p.otr} · ${tituloOtr(p.otrId)}`;
              const grupoPrev = i > 0 ? (agrupar === 'taller' ? ordenadas[i - 1].taller : `OTR ${ordenadas[i - 1].otr} · ${tituloOtr(ordenadas[i - 1].otrId)}`) : null;
              return (
                <div key={p.id} style={{ display: 'contents' }}>
                  {grupoActual !== grupoPrev && (
                    <div className={classes.grupo}>
                      <div className={classes.lbl}>{grupoActual}<em>{ordenadas.filter((x) => (agrupar === 'taller' ? x.taller === p.taller : x.otrId === p.otrId)).length}</em></div>
                      <div />
                    </div>
                  )}
                  <Fila p={p} eje={eje} dias={dias} agrupar={agrupar} selId={selId} onPick={abrir} tituloOtr={tituloOtr} />
                </div>
              );
            })}
            {ahoraX() != null && <div className={classes.ahora} style={{ left: `calc(var(--lw) + ${ahoraX()}px)` }} />}
          </div>
        </div>
      )}

      <details className={classes.panel} open>
        <summary>
          Personal de toda la maestranza · agenda del día
          <small>Incluye reservas de todas las OTR</small>
          <span style={{ marginLeft: 'auto' }} onClick={(e) => e.preventDefault()}>
            <Select size="xs" w={150} allowDeselect={false} value={diaAgenda} onChange={(v) => v && setDiaAgenda(v)} aria-label="Día de la agenda"
              data={diasAgenda.map((d) => ({ value: d, label: `${DIA_CORTO[diaSemana(d)]} ${isoToDmy(d).slice(0, 5)}${d === HOY ? ' · hoy' : ''}` }))} />
          </span>
        </summary>
        <div className={classes.agenda}>
          {agenda.map(({ t, reservas }) => (
            <div key={t.id} className={classes.pers} data-r={t.asistencia !== 'Presente' ? 'ausente' : reservas.length ? 'reservado' : 'libre'}>
              <header><b>{t.nombre}</b><span>{t.asistencia !== 'Presente' ? t.asistencia : reservas.length ? `${reservas.length} reserva(s)` : 'Sin reservas'}</span></header>
              {reservas.map((r) => (
                <button key={r.p.id + r.h0} data-e={estadoDe(r.p)} onClick={() => abrir(r.p.id)}>
                  {horaTxt(r.h0)}–{horaTxt(r.h1)} · OTR {r.p.otr} · {r.p.nombre}
                </button>
              ))}
              {!reservas.length && <p>{t.cargo}</p>}
            </div>
          ))}
        </div>
      </details>

      <Detalle p={sel} procs={procs} onClose={() => setSelId(null)} onPick={abrir} can={can} tituloOtr={tituloOtr} />
    </>
  );
}

/* ---------- Fila del Gantt ---------- */
function Fila({ p, eje, agrupar, selId, onPick, tituloOtr }: {
  p: Proceso; eje: { x: Map<string, { x: number; w: number; cap: number }>; total: number }; dias: string[]; agrupar: string; selId: string | null; onPick: (id: string) => void; tituloOtr: (id: string) => string;
}) {
  const est = estadoDe(p);
  // tramos por día, con las horas acumuladas antes de cada uno
  let cum = 0;
  const raw = tramos(p.w0, wFin(p)).map((t) => { const r = { ...t, c0: cum }; cum += t.h1 - t.h0; return r; });
  // días de jornada consecutivos forman una sola barra; solo se parte donde hay días sin jornada
  const grupos: typeof raw[] = [];
  for (const t of raw) {
    if (!eje.x.has(t.iso)) continue;
    const g = grupos.at(-1);
    const prev = g?.at(-1);
    if (g && prev && idxDia(t.iso) === idxDia(prev.iso) + 1) g.push(t); else grupos.push([t]);
  }
  const posX = (iso: string, h: number) => { const d = eje.x.get(iso)!; return d.x + (h / d.cap) * d.w; };
  const horasNormal = (p.dur * (p.pct - p.pctHE)) / 100;
  const horasHE = (p.dur * p.pctHE) / 100;
  const dot = dotacion(p);
  const sim = p.calidad ? (p.calidad.estado === 'Sin revisar' ? p.calidad.modo : CALIDAD_SIMBOLO[p.calidad.estado]) : '';
  const over = hhTrab(p) > hhPres(p);
  const titulo = `OTR ${p.otr} · ${p.codigo} · ${p.nombre}\n${ESTADO_LABEL[est]} · ${p.pct}% · HH ${hhTrab(p)}/${hhPres(p)}\n${fechaHora(p.w0)} → ${fechaHora(wFin(p))}`;
  return (
    <div className={classes.fila}>
      <div className={classes.lbl} onClick={() => onPick(p.id)} title={tituloOtr(p.otrId)}>
        <b>{agrupar === 'taller' ? p.otr : p.taller.slice(0, 4)}</b>
        <div><span>{p.nombre}</span><small>{p.codigo}{agrupar === 'taller' ? '' : ` · ${p.taller}`}</small></div>
      </div>
      <div className={classes.lane}>
        {[...eje.x.entries()].filter(([, d]) => d.cap === 0).map(([iso, d]) => <div key={iso} className={classes.fondoDia} data-we style={{ left: d.x, width: d.w }} />)}
        {grupos.map((g, k) => {
          const f = g[0], l = g[g.length - 1];
          const left = posX(f.iso, f.h0);
          const width = Math.max(4, posX(l.iso, l.h1) - left);
          const first = f.c0 === 0 && f.h0 === 0 || f.iso === raw[0].iso;
          const last = l.iso === raw[raw.length - 1].iso;
          const t0 = f.c0 + 0, t1 = l.c0 + (l.h1 - l.h0);
          const xAt = (t: number) => {
            const tt = Math.max(t0, Math.min(t1, t));
            const s2 = g.find((q) => tt <= q.c0 + (q.h1 - q.h0)) ?? l;
            return posX(s2.iso, s2.h0 + (tt - s2.c0));
          };
          const wN = Math.max(0, xAt(horasNormal) - left);
          const wH = Math.max(0, xAt(horasNormal + horasHE) - left - wN);
          const mostrarTexto = k === 0 && width >= 70;
          const etiqueta = k === 0;
          return (
            <button key={f.iso} className={classes.seg} data-e={est} data-first={first || undefined} data-last={last || undefined} data-sel={selId === p.id || undefined}
              style={{ left, width }} onClick={() => onPick(p.id)} title={titulo} aria-label={titulo.replace(/\n/g, '. ')}>
              <span className={classes.avN} style={{ left: 0, width: wN }} />
              <span className={classes.avH} style={{ left: wN, width: wH }} />
              {!first && <span className={classes.flecha} style={{ left: 2 }}>◀◀◀</span>}
              {!last && <span className={classes.flecha} style={{ right: 2 }}>▶▶▶</span>}
              {etiqueta && p.incidencia && width >= 30 && <span className={`${classes.ins} ${classes.insIzqSup}`} title={p.incidencia.texto}>⚠</span>}
              {etiqueta && p.material && width >= 30 && <span className={`${classes.ins} ${classes.insIzqMed}`} data-m={p.material}>M</span>}
              {etiqueta && p.he && width >= 40 && <span className={`${classes.ins} ${classes.insDerMed}`} title={`Horas extra ${SIMBOLO_HE[p.he]}`}>{p.he}</span>}
              {etiqueta && sim && width >= 40 && <span className={`${classes.ins} ${classes.insDerSup}`} title={p.calidad ? `${MODO_CALIDAD[p.calidad.modo]} · ${p.calidad.estado}` : ''}>{sim}</span>}
              {etiqueta && dot && width >= 40 && <span className={`${classes.ins} ${classes.insDerInf}`} data-d={dot}>{dot}</span>}
              {etiqueta && (est === 'paused' || est === 'blocked') && width >= 90 && <span className={classes.sello}>{est === 'paused' ? 'PAUSA' : 'DETENIDO'}</span>}
              {mostrarTexto && (
                <span className={classes.txt}>
                  <b>{p.nombre}</b>
                  <small data-over={over || undefined}>{p.codigo}{hhPres(p) > 0 ? ` · ${hhTrab(p)}/${hhPres(p)} HH` : ''}</small>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Vista lineal: nodos por nivel y flechas ortogonales ---------- */
const NW = 156, NH = 54, GX = 54, GY = 22;
const COLORES = ['#087f8c', '#d04a64', '#8354bb', '#b36d00', '#266bc3', '#bc438a', '#267e4d', '#8853b0'];
function Lineal({ procs, selId, onPick, tituloOtr }: { procs: Proceso[]; selId: string | null; onPick: (id: string) => void; tituloOtr: (id: string) => string }) {
  const grupos = useMemo(() => {
    const m = new Map<string, Proceso[]>();
    procs.forEach((p) => m.set(p.otrId, [...(m.get(p.otrId) ?? []), p]));
    return [...m.entries()];
  }, [procs]);
  if (!grupos.length) return <p className={classes.vacio}>Ningún proceso coincide con los filtros.</p>;
  return (
    <>
      {grupos.map(([otrId, lista]) => {
        const nivel = new Map<string, number>();
        lista.forEach((p) => nivel.set(p.id, p.preds.length ? Math.max(...p.preds.map((k) => nivel.get(k) ?? 0)) + 1 : 0));
        const carril = new Map<string, number>();
        const usados = new Map<number, Set<number>>();
        lista.forEach((p) => {
          const lv = nivel.get(p.id)!;
          const ocupados = usados.get(lv) ?? new Set<number>();
          const pl = p.preds.map((k) => carril.get(k)).filter((x): x is number => x != null);
          const objetivo = pl.length ? Math.round(pl.reduce((a, b) => a + b, 0) / pl.length) : ocupados.size;
          let c = objetivo;
          for (let d = 0; ocupados.has(c); d++) c = objetivo + (d % 2 === 0 ? d / 2 + 1 : -(d + 1) / 2);
          if (c < 0) { c = 0; while (ocupados.has(c)) c++; }
          ocupados.add(c); usados.set(lv, ocupados); carril.set(p.id, c);
        });
        const maxNivel = Math.max(...nivel.values()), maxCarril = Math.max(...carril.values());
        const W = (maxNivel + 1) * (NW + GX) + 20, H = (maxCarril + 1) * (NH + GY) + 20;
        const pos = (p: Proceso) => ({ x: 10 + nivel.get(p.id)! * (NW + GX), y: 10 + carril.get(p.id)! * (NH + GY) });
        const otr = lista[0];
        const enlaces = lista.flatMap((p) => p.preds.map((k, j) => ({ de: lista.find((x) => x.id === k)!, a: p, j })));
        return (
          <section key={otrId} className={classes.banda}>
            <header><b>{otr.otr}</b><span>{tituloOtr(otrId)}</span><small>{lista.length} procesos · línea continua = predecesor iniciado · discontinua = pendiente</small></header>
            <div className={classes.svgWrap}>
              <svg width={W} height={H} role="img" aria-label={`Dependencias de la OTR ${otr.otr}`}>
                <defs>
                  {COLORES.map((c, i) => <marker key={c} id={`fl-${otrId}-${i}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L8 4L0 8z" fill={c} /></marker>)}
                </defs>
                {enlaces.map(({ de, a, j }) => {
                  if (!de) return null;
                  const p0 = pos(de), p1 = pos(a);
                  const x0 = p0.x + NW, y0 = p0.y + NH / 2, x1 = p1.x, y1 = p1.y + NH / 2;
                  const xm = x1 - GX / 2 + (j - (a.preds.length - 1) / 2) * 6;
                  const col = (carril.get(de.id) ?? 0) % COLORES.length;
                  return <path key={de.id + a.id} className={classes.enlace} data-p={de.pct <= 0 || undefined} stroke={COLORES[col]} d={`M${x0} ${y0}H${xm}V${y1}H${x1}`} markerEnd={`url(#fl-${otrId}-${col})`} />;
                })}
                {lista.map((p) => {
                  const { x, y } = pos(p);
                  const est = estadoDe(p);
                  return (
                    <g key={p.id} className={classes.nodo} data-e={est} data-sel={selId === p.id || undefined} onClick={() => onPick(p.id)} tabIndex={0} role="button" aria-label={`${p.nombre}, ${ESTADO_LABEL[est]}, ${p.pct}%`} onKeyDown={(e) => e.key === 'Enter' && onPick(p.id)}>
                      <rect x={x} y={y} width={NW} height={NH} rx={6} />
                      <rect className={classes.av} x={x} y={y} width={(NW * p.pct) / 100} height={4} rx={2} />
                      <text x={x + 9} y={y + 24}>{p.nombre.length > 20 ? p.nombre.slice(0, 19) + '…' : p.nombre}</text>
                      <text className={classes.nodo + ' s'} x={x + 9} y={y + 42} style={{ fontWeight: 500, fontSize: 10 }}>{p.taller} · {p.pct}%{dotacion(p) ? ` · ${dotacion(p)}` : ''}</text>
                    </g>
                  );
                })}
              </svg>
            </div>
            <p className={classes.nota}>Inicio planificado: {fechaHora(Math.min(...lista.map((p) => p.w0)))} · término: {fechaHora(Math.max(...lista.map(wFin)))}</p>
          </section>
        );
      })}
    </>
  );
}

/* ---------- Panel de detalle ---------- */
function Detalle({ p, procs, onClose, onPick, can, tituloOtr }: { p: Proceso | null; procs: Proceso[]; onClose: () => void; onPick: (id: string) => void; can: (x: Perm) => boolean; tituloOtr: (id: string) => string }) {
  const [nuevo, setNuevo] = useState<number | string>(0);
  const [extra, setExtra] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const trabs = trabStore.use();
  useEffect(() => { setNuevo(p?.pct ?? 0); setExtra(false); setMotivo(''); setError(''); }, [p?.id, p?.pct]);
  const edit = can('plan.edit');
  const calidad = can('nc.edit');
  if (!p) return <Drawer opened={false} onClose={onClose} position="right" size="lg"><span /></Drawer>;
  const est = estadoDe(p);
  const preds = p.preds.map((k) => procs.find((x) => x.id === k)!).filter(Boolean);
  const sucs = sucesores(p, procs);
  const dot = dotacion(p);
  const proyectado = Math.max(W_AHORA, p.w0) + p.dur * (1 - p.pct / 100);
  const motivoBloqueo = puedeAvanzar(p, procs);

  const aplicar = () => {
    const e = registrarAvance(p, procs, Number(nuevo), extra);
    setError(e ?? '');
    if (!e) notifications.show({ title: 'Avance registrado', message: `${p.nombre}: ${Number(nuevo)}%`, color: 'teal' });
  };
  const estadoManual = (tipo: 'pausa' | 'detenido') => {
    if (!motivo.trim()) { setError('Indica el motivo.'); return; }
    cambiarEstadoManual(p, tipo, motivo.trim()); setMotivo(''); setError('');
  };
  return (
    <Drawer opened onClose={onClose} position="right" size="lg" title={<span><b>{p.codigo}</b> · {p.nombre}</span>}>
      <div data-e={est} style={{ marginBottom: 10 }}>
        <span className={classes.estado}>{ESTADO_LABEL[est]}</span>
        <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--mm-ink-3)' }}>OTR {p.otr} · {tituloOtr(p.otrId)} · taller {p.taller}</p>
      </div>

      <details className={classes.sec} open>
        <summary>Avance y fechas</summary>
        <div>
          <div className={classes.barra} aria-label={`Avance ${p.pct}%`}><i style={{ width: `${p.pct - p.pctHE}%` }} /><i style={{ width: `${p.pctHE}%` }} /></div>
          <dl className={classes.kv}>
            <dt>Avance</dt><dd>{p.pct}% ({p.pctHE}% en horas extra)</dd>
            <dt>Inicio previsto</dt><dd>{fechaHora(p.w0)}</dd>
            <dt>Término previsto</dt><dd>{fechaHora(wFin(p))}</dd>
            <dt>Término proyectado</dt><dd style={{ color: proyectado > wFin(p) + 0.01 ? 'var(--mm-crit)' : undefined }}>{p.pct >= 100 ? '—' : fechaHora(proyectado)}</dd>
            <dt>Duración</dt><dd>{p.dur} h hábiles</dd>
          </dl>
          {edit && p.pct < 100 && (
            <div className={classes.acciones}>
              <NumberInput label="Nuevo avance (%)" size="sm" w={150} min={p.pct} max={100} value={nuevo} onChange={setNuevo} />
              <Checkbox label="En horas extra" checked={extra} onChange={(e) => setExtra(e.currentTarget.checked)} mb={6} />
              <Button size="sm" color="forja" onClick={aplicar}>Registrar avance</Button>
            </div>
          )}
          {motivoBloqueo && p.pct < 100 && <p className={classes.err}>{motivoBloqueo}</p>}
          {error && <p className={classes.err}>{error}</p>}
        </div>
      </details>

      <details className={classes.sec} open>
        <summary>Estado manual</summary>
        <div>
          {p.manual ? (
            <>
              <p style={{ margin: 0 }}><b>{p.manual.tipo === 'pausa' ? 'En pausa' : 'Detenido'}:</b> {p.manual.motivo}</p>
              {edit && <div className={classes.acciones}><Button size="sm" variant="default" onClick={() => cambiarEstadoManual(p, null)}>Reanudar</Button></div>}
            </>
          ) : edit && p.pct < 100 ? (
            <div className={classes.acciones}>
              <TextInput label="Motivo (obligatorio)" size="sm" w={260} value={motivo} onChange={(e) => setMotivo(e.currentTarget.value)} />
              <Button size="sm" variant="default" onClick={() => estadoManual('pausa')}>Pausar</Button>
              <Button size="sm" variant="default" color="red" onClick={() => estadoManual('detenido')}>Detener</Button>
            </div>
          ) : <p style={{ margin: 0 }}>Sin pausa ni detención.</p>}
        </div>
      </details>

      <details className={classes.sec} open>
        <summary>Horas hombre y personal</summary>
        <div>
          <dl className={classes.kv}>
            <dt>HH presupuestadas</dt><dd>{hhPres(p)} h ({p.req} persona(s) × {p.dur} h)</dd>
            <dt>HH trabajadas</dt><dd style={{ color: hhTrab(p) > hhPres(p) ? 'var(--mm-crit)' : undefined }}>{hhTrab(p)} h (de ellas {hhExtra(p)} h extra)</dd>
            <dt>Dotación</dt><dd>{p.req === 0 ? 'No requiere' : dot === '−' ? 'Falta personal' : dot === '+' ? 'Sobrecupo' : dot === '✓' ? 'Correcta' : 'No aplica en este estado'}</dd>
          </dl>
          {p.personas.length ? p.personas.map((id) => {
            const t = trabs.find((x) => x.id === id);
            return <p key={id} style={{ margin: 0 }}>{t?.nombre} · <span style={{ color: t?.asistencia === 'Presente' ? 'var(--mm-ok)' : 'var(--mm-crit)' }}>{t?.asistencia}</span> · {t?.cargo}</p>;
          }) : <p style={{ margin: 0, color: 'var(--mm-ink-3)' }}>Sin personal reservado.</p>}
        </div>
      </details>

      <details className={classes.sec}>
        <summary>Material e incidencias</summary>
        <div>
          <p style={{ margin: 0 }}><b>Material:</b> {p.material === 'rojo' ? 'Falta material sin compra emitida' : p.material === 'amarillo' ? 'Compra emitida o incompleta' : p.material === 'verde' ? 'Disponible y liberado' : 'Sin requerimiento propio'}</p>
          <p style={{ margin: 0 }}><b>Incidencia:</b> {p.incidencia ? `${p.incidencia.texto}${p.incidencia.bloquea ? ' (bloquea el proceso)' : ''}` : 'Sin incidencias abiertas'}</p>
          {p.he && <p style={{ margin: 0 }}><b>Horas extra:</b> {SIMBOLO_HE[p.he]}</p>}
        </div>
      </details>

      <details className={classes.sec}>
        <summary>Calidad</summary>
        <div>
          {p.calidad ? (
            <>
              <p style={{ margin: 0 }}>{p.calidad.modo} {MODO_CALIDAD[p.calidad.modo]}</p>
              <Select label="Resultado del control" size="sm" w={260} disabled={!calidad} allowDeselect={false} value={p.calidad.estado}
                onChange={(v) => v && procStore.update(p.id, { calidad: { modo: p.calidad!.modo, estado: v as EstadoCalidad } })}
                data={(Object.keys(CALIDAD_SIMBOLO) as EstadoCalidad[]).map((e) => ({ value: e, label: `${CALIDAD_SIMBOLO[e] || '·'} ${e}` }))} />
              {p.calidad.modo === '▰' && <p className="cap" style={{ margin: 0 }}>Mientras no esté Conforme, el proceso siguiente no puede avanzar.</p>}
              {p.calidad.estado === 'Rechazado' && <p className={classes.err}>Rechazado: el proceso queda detenido.</p>}
            </>
          ) : <p style={{ margin: 0 }}>Sin control de calidad asociado.</p>}
        </div>
      </details>

      <details className={classes.sec} open>
        <summary>Dependencias</summary>
        <div>
          <b>Predecesores</b>
          {preds.length ? preds.map((x) => <button key={x.id} className={classes.rel} data-e={estadoDe(x)} onClick={() => onPick(x.id)}><span>{x.nombre}</span><span className={classes.estado}>{x.pct}% · {ESTADO_LABEL[estadoDe(x)]}</span></button>) : <p style={{ margin: 0, color: 'var(--mm-ink-3)' }}>Es un proceso inicial.</p>}
          <b>Sucesores</b>
          {sucs.length ? sucs.map((x) => <button key={x.id} className={classes.rel} data-e={estadoDe(x)} onClick={() => onPick(x.id)}><span>{x.nombre}</span><span className={classes.estado}>{x.pct}% · {ESTADO_LABEL[estadoDe(x)]}</span></button>) : <p style={{ margin: 0, color: 'var(--mm-ink-3)' }}>Es el último proceso de la OTR.</p>}
          {preds.length >= 3 && <p className="cap" style={{ margin: 0 }}>Con 3 o más predecesores se avanza cuando terminan al menos 2; el 100 % exige todos.</p>}
        </div>
      </details>

      <details className={classes.sec}>
        <summary>Descripción y notas</summary>
        <div>
          <p style={{ margin: 0 }}>{p.descripcion}</p>
          <TextInput label="Nota del proceso" size="sm" value={p.notas} disabled={!edit} onChange={(e) => procStore.update(p.id, { notas: e.currentTarget.value })} />
        </div>
      </details>
    </Drawer>
  );
}
