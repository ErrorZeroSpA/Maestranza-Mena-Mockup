'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Select } from '@mantine/core';
import { avisoStore, contactoStore } from '@/lib/avisos';
import { cambioStore, cotStore, cubStore, dmyToIso, hhStore, HOY, maqStore, matStore, ncStore, otrStore, tareaStore } from '@/lib/data';
import { estadoCot, flujoStore } from '@/lib/flujo';
import { ESTADO_LABEL, estadoDe, procStore } from '@/lib/procesos';
import { reqStore } from '@/lib/requerimientos';
import { revStore } from '@/lib/revisiones';
import { costosOtr } from '@/lib/reportes';
import { trabStore } from '@/lib/spec';
import classes from './inicio.module.css';

type Imp = 'Crítica' | 'Atención' | 'Información';
interface Novedad { imp: Imp; area: string; titulo: string; detalle: string; href: string }

/** Resumen de la maestranza: indicadores que llevan a cada módulo y una lista única de novedades con filtros. */
export function Novedades() {
  const otrs = otrStore.use(), procs = procStore.use(), reqs = reqStore.use(), maqs = maqStore.use(), ncs = ncStore.use();
  const mats = matStore.use(), tareas = tareaStore.use(), trab = trabStore.use(), revs = revStore.use(), avisos = avisoStore.use();
  const flujos = flujoStore.use(), cots = cotStore.use(), contactos = contactoStore.use();
  const hh = hhStore.use(), cub = cubStore.use(), cambios = cambioStore.use();
  const [area, setArea] = useState<string | null>(null);
  const [imp, setImp] = useState<string | null>(null);

  const otrDe = (id: string) => otrs.find((o) => o.id === id)?.otr;
  const d = useMemo(() => {
    const enAlerta = procs.filter((p) => ['late', 'blocked', 'risk'].includes(estadoDe(p)));
    const enTramite = flujos.filter((f) => f.etapa <= (f.tipo === 'COT' ? 6 : 4) && f.decision !== 'Rechazada');
    const reqPend = reqs.filter((r) => r.estado !== 'recibido' && r.estado !== 'rechazado');
    const maqRestr = maqs.filter((m) => m.estado !== 'Operando');
    const ncAb = ncs.filter((n) => n.estado !== 'Cerrada');
    const ausentes = trab.filter((t) => t.asistencia !== 'Presente');
    const avisosVig = avisos.filter((a) => a.activo);
    const sinSeg = flujos.filter((f) => f.tipo === 'COT' && f.etapa === 6 && !f.decision && !contactos.some((c) => c.cotId === f.id));
    const alertasFin = otrs.map((o) => costosOtr(o, { hh, cub, cambios })).filter((x) => x.mat + x.mo > 0 && x.venta > 0 && x.margen / x.venta < 0.15);
    const vencidas = tareas.filter((t) => t.estado !== 'Hecha' && t.vence !== '—' && dmyToIso(t.vence) <= HOY);
    const sinStock = mats.filter((m) => m.stock === 0);

    const lista: Novedad[] = [];
    procs.forEach((p) => {
      const e = estadoDe(p);
      if (e === 'late' || e === 'blocked') lista.push({ imp: 'Crítica', area: 'Centro de procesos', titulo: `OTR${p.otr} · ${p.nombre}`, detalle: e === 'blocked' ? `Detenido o con problema${p.incidencia ? ` · ${p.incidencia.texto}` : ''}` : 'Trabajando atrasado', href: '/gantt' });
      else if (e === 'risk') lista.push({ imp: 'Atención', area: 'Centro de procesos', titulo: `OTR${p.otr} · ${p.nombre}`, detalle: ESTADO_LABEL[e], href: '/gantt' });
    });
    ncAb.forEach((n) => lista.push({ imp: n.severidad === 'Crítica' ? 'Crítica' : 'Atención', area: 'Calidad', titulo: `${n.titulo}${n.otrId ? ` · OTR${otrDe(n.otrId) ?? ''}` : ''}`, detalle: `${n.severidad} · ${n.estado}`, href: '/calidad' }));
    if (reqPend.length) lista.push({ imp: 'Atención', area: 'Abastecimiento', titulo: `${reqPend.length} requerimientos sin completar`, detalle: 'Cotizar, autorizar, emitir OC o recibir.', href: '/compras' });
    maqRestr.forEach((m) => lista.push({ imp: 'Atención', area: 'Máquinas', titulo: m.nombre, detalle: `${m.estado}${m.causa ? ` · ${m.causa}` : ''}`, href: '/maquinas' }));
    sinStock.forEach((m) => lista.push({ imp: 'Atención', area: 'Inventario', titulo: m.descripcion, detalle: 'Sin stock', href: '/inventario' }));
    vencidas.forEach((t) => lista.push({ imp: 'Atención', area: 'Tareas', titulo: t.titulo, detalle: `Vence ${t.vence}`, href: '/tareas' }));
    ausentes.forEach((t) => lista.push({ imp: 'Información', area: 'Recursos Humanos', titulo: t.nombre, detalle: `${t.asistencia}${t.motivo ? ` · ${t.motivo}` : ''}`, href: '/rrhh' }));
    sinSeg.forEach((f) => { const c = cots.find((x) => x.id === f.id); lista.push({ imp: 'Atención', area: 'Cotizaciones', titulo: `${c?.numero} · ${c?.titulo}`, detalle: `Enviada, sin seguimiento comercial (${estadoCot(f)})`, href: '/cotizador' }); });
    alertasFin.forEach(() => lista.push({ imp: 'Atención', area: 'Finanzas', titulo: 'OTR con margen bajo 15%', detalle: 'Revisar costos y precio.', href: '/finanzas' }));
    avisosVig.forEach((a) => lista.push({ imp: 'Información', area: 'Avisos', titulo: a.texto.slice(0, 80), detalle: `${a.autor} · ${a.fecha.split('-').reverse().join('-')}`, href: '/inicio' }));
    revs.forEach((r) => lista.push({ imp: 'Información', area: 'Emergencias', titulo: `Revisión guardada: ${r.titulo}`, detalle: r.llega ? 'Llega a la fecha límite' : 'No llega a la fecha límite', href: '/emergencias' }));

    const tiles: [string, number, string][] = [
      ['Órdenes activas', otrs.length, '/seguimiento'], ['Procesos con alerta', enAlerta.length, '/gantt'], ['Cotizaciones en trámite', enTramite.length, '/cotizador'],
      ['Requerimientos pendientes', reqPend.length, '/compras'], ['Equipos con restricciones', maqRestr.length, '/maquinas'], ['No conformidades abiertas', ncAb.length, '/calidad'],
      ['Ausencias registradas hoy', ausentes.length, '/rrhh'], ['Revisiones de emergencia pendientes', revs.length, '/emergencias'], ['Alertas financieras', alertasFin.length, '/finanzas'],
      ['Avisos generales vigentes', avisosVig.length, '/inicio'], ['Seguimientos comerciales pendientes', sinSeg.length, '/cotizador'],
    ];
    return { lista, tiles };
  }, [otrs, procs, reqs, maqs, ncs, mats, tareas, trab, revs, avisos, flujos, cots, contactos, hh, cub, cambios]);

  const orden: Record<Imp, number> = { Crítica: 0, Atención: 1, Información: 2 };
  const areas = [...new Set(d.lista.map((n) => n.area))];
  const filtrada = d.lista.filter((n) => (!area || n.area === area) && (!imp || n.imp === imp)).sort((a, b) => orden[a.imp] - orden[b.imp]);
  const n = (i: Imp) => d.lista.filter((x) => x.imp === i).length;

  return (
    <section className={classes.nov} aria-label="Novedades y alertas">
      <h2>Situación general</h2>
      <ul className={classes.tiles}>
        {d.tiles.map(([t, v, href]) => (
          <li key={t}><Link href={href} data-zero={v === 0 || undefined}><span>{t}</span><b className="num">{v}</b></Link></li>
        ))}
      </ul>
      <div className={classes.novHead}>
        <h2>Novedades y alertas</h2>
        <span className={classes.sev}><b data-t="crit">{n('Crítica')}</b> críticas · <b data-t="warn">{n('Atención')}</b> de atención · <b>{n('Información')}</b> informativas</span>
        <Select size="xs" w={190} placeholder="Todas las áreas" clearable data={areas} value={area} onChange={setArea} aria-label="Filtrar por área" />
        <Select size="xs" w={150} placeholder="Toda importancia" clearable data={['Crítica', 'Atención', 'Información']} value={imp} onChange={setImp} aria-label="Filtrar por importancia" />
      </div>
      <div className={classes.novTabla}>
        {filtrada.length === 0 ? <p className={classes.empty}>Sin novedades con esos filtros.</p> : filtrada.slice(0, 40).map((x, i) => (
          <Link key={i} href={x.href} className={classes.novRow}>
            <em data-t={x.imp}>{x.imp}</em><span>{x.area}</span><b>{x.titulo}</b><small>{x.detalle}</small>
          </Link>
        ))}
      </div>
    </section>
  );
}
