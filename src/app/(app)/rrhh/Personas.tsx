'use client';

import { useState } from 'react';
import { Button, Checkbox, NumberInput, Select, TextInput } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { notifications } from '@mantine/notifications';
import classes from '@/components/modulo.module.css';
import { logEvent } from '@/lib/data';
import { MESES_HH } from '@/lib/horarios';
import { ajusteStore, borradorPago, Contrato, contratoStore, diasContrato, RECARGO_HE, TIPOS_CONTRATO } from '@/lib/personas';
import { clp, heStore, trabStore } from '@/lib/spec';
import { usePerm } from '@/lib/roles';

const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const nombreMes = (m: string) => `${MES[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;

export function Contratos() {
  const trabs = trabStore.use();
  const contratos = contratoStore.use();
  const guardar = (id: string, patch: Partial<Contrato>) => {
    const actual = contratos.find((c) => c.id === id);
    if (actual) contratoStore.update(id, patch);
    else contratoStore.add({ id, tipo: 'Sin registrar', inicio: '', termino: '', documento: '', ...patch });
  };
  const porVencer = contratos.filter((c) => { const d = diasContrato(c); return d !== null && d <= 60; }).length;
  return (
    <>
      <section className={classes.panel}>
        <header><h2>Contratos</h2><span className="cap">{porVencer} vencen en 60 días o menos</span></header>
        <div className={classes.scroll}>
          <table className={classes.tbl}>
            <thead><tr><th>Trabajador</th><th>Tipo</th><th>Inicio</th><th>Vencimiento</th><th>Documento</th><th>Alerta</th></tr></thead>
            <tbody>
              {trabs.map((t) => {
                const c = contratos.find((x) => x.id === t.id);
                const d = c ? diasContrato(c) : null;
                return (
                  <tr key={t.id}>
                    <td><b>{t.nombre}</b><small>{t.cargo}</small></td>
                    <td><Select size="xs" w={140} allowDeselect={false} aria-label={`Tipo de contrato de ${t.nombre}`} data={[...TIPOS_CONTRATO]} value={c?.tipo ?? 'Sin registrar'} onChange={(v) => v && guardar(t.id, { tipo: v as Contrato['tipo'], ...(v === 'Indefinido' ? { termino: '' } : {}) })} /></td>
                    <td><DateInput size="xs" w={125} clearable valueFormat="DD-MM-YYYY" aria-label={`Inicio de ${t.nombre}`} value={c?.inicio || null} onChange={(v) => guardar(t.id, { inicio: v ?? '' })} /></td>
                    <td><DateInput size="xs" w={125} clearable valueFormat="DD-MM-YYYY" aria-label={`Vencimiento de ${t.nombre}`} disabled={c?.tipo === 'Indefinido'} minDate={c?.inicio || undefined} value={c?.termino || null} onChange={(v) => guardar(t.id, { termino: v ?? '' })} /></td>
                    <td><TextInput size="xs" w={110} aria-label={`Documento de ${t.nombre}`} placeholder="Referencia" value={c?.documento ?? ''} onChange={(e) => guardar(t.id, { documento: e.currentTarget.value })} /></td>
                    <td>{!c || c.tipo === 'Sin registrar' ? <span className={classes.chip} data-tone="warn">Sin registrar</span>
                      : d === null ? <span className={classes.muted}>—</span>
                        : <span className={classes.chip} data-tone={d < 0 ? 'crit' : d <= 60 ? 'warn' : 'ok'}>{d < 0 ? 'Vencido' : `${d} días`}</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <p className={classes.note}>Datos ilustrativos: no se han entregado contratos reales. Solo los ve quien administra RR. HH.</p>
    </>
  );
}

export function Remuneraciones() {
  const trabs = trabStore.use();
  const hes = heStore.use();
  const ajustes = ajusteStore.use();
  const [mes, setMes] = useState(MESES_HH[0]);
  const filas = trabs.map((t) => ({ t, p: borradorPago(t.id, mes, hes, ajustes) }));
  const ajustar = (trabId: string, campo: 'anticipo' | 'descuento', v: number) => {
    const id = `${mes}|${trabId}`;
    if (ajustes.some((a) => a.id === id)) ajusteStore.update(id, { [campo]: v });
    else ajusteStore.add({ id, anticipo: 0, descuento: 0, [campo]: v });
  };
  const suma = (k: 'sueldo' | 'montoExtra' | 'anticipo' | 'descuento' | 'total') => filas.reduce((a, f) => a + f.p[k], 0);
  return (
    <>
      <div style={{ marginBottom: 12 }}><Select size="sm" w={220} label="Mes" allowDeselect={false} data={MESES_HH.map((m) => ({ value: m, label: nombreMes(m) }))} value={mes} onChange={(v) => v && setMes(v)} /></div>
      <section className={classes.panel}>
        <header><h2>Borrador de remuneraciones · {nombreMes(mes)}</h2><span className="cap">antes de imposiciones e impuestos</span></header>
        <div className={classes.scroll}>
          <table className={classes.tbl}>
            <thead><tr><th>Trabajador</th><th className={classes.r}>Sueldo</th><th className={classes.r}>Horas extra</th><th>Anticipo</th><th>Descuento</th><th className={classes.r}>Total del borrador</th></tr></thead>
            <tbody>
              {filas.map(({ t, p }) => (
                <tr key={t.id}>
                  <td><b>{t.nombre}</b><small>{t.cargo}</small></td>
                  <td className={`${classes.r} num`}>{clp(p.sueldo)}</td>
                  <td className={`${classes.r} num`}>{clp(p.montoExtra)}<small>{p.horasExtra} h</small></td>
                  {(['anticipo', 'descuento'] as const).map((k) => (
                    <td key={k}><NumberInput size="xs" w={120} min={0} max={p.sueldo} hideControls prefix="$" thousandSeparator="." decimalSeparator="," aria-label={`${k} de ${t.nombre}`} value={p[k]} onChange={(v) => ajustar(t.id, k, Number(v) || 0)} /></td>
                  ))}
                  <td className={`${classes.r} num`}><b>{clp(p.total)}</b></td>
                </tr>
              ))}
              <tr><td><b>Total</b></td><td className={`${classes.r} num`}><b>{clp(suma('sueldo'))}</b></td><td className={`${classes.r} num`}><b>{clp(suma('montoExtra'))}</b></td><td className="num">{clp(suma('anticipo'))}</td><td className="num">{clp(suma('descuento'))}</td><td className={`${classes.r} num`}><b>{clp(suma('total'))}</b></td></tr>
            </tbody>
          </table>
        </div>
      </section>
      <p className={classes.note}>No calcula liquidaciones legales ni ejecuta pagos. Los sueldos son supuestos y las horas extra ejecutadas se valorizan con un recargo de {RECARGO_HE * 100} %.</p>
    </>
  );
}

/** La primera competencia es la función principal; las demás son secundarias. */
export function Capacidades() {
  const edita = usePerm()('rrhh.edit');
  const trabs = trabStore.use();
  const [quien, setQuien] = useState(trabs[0]?.id ?? '');
  const [extra, setExtra] = useState<string[]>([]);
  const [nueva, setNueva] = useState('');
  const [filtro, setFiltro] = useState<string | null>(null);
  const [borr, setBorr] = useState<{ id: string; principal: string; sec: string[] } | null>(null);

  const t = trabs.find((x) => x.id === quien);
  const catalogo = [...new Set([...trabs.flatMap((x) => x.competencias), ...extra])].sort((a, b) => a.localeCompare(b));
  const form = borr?.id === quien ? borr : { id: quien, principal: t?.competencias[0] ?? '', sec: t?.competencias.slice(1) ?? [] };
  const agregar = () => {
    const n = nueva.trim();
    if (!n) return;
    if (catalogo.some((c) => c.toLowerCase() === n.toLowerCase())) { notifications.show({ message: 'Esa especialidad ya está en el catálogo.', color: 'orange' }); return; }
    setExtra([...extra, n]); setNueva('');
  };
  const guardar = () => {
    if (!t || !form.principal) return;
    trabStore.update(t.id, { competencias: [form.principal, ...form.sec.filter((s) => s !== form.principal)] });
    logEvent(`Capacidades actualizadas: ${t.nombre}`, 'otr');
    notifications.show({ message: `Capacidades de ${t.nombre} guardadas`, color: 'teal' });
    setBorr(null);
  };
  const especialidades = filtro ? [filtro] : catalogo;

  return (
    <>
      {edita && t && (
        <section className={classes.panel}>
          <header><h2>Perfil del trabajador</h2></header>
          <div className="body" style={{ padding: '14px 18px', display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <Select label="Trabajador" w={240} searchable allowDeselect={false} data={trabs.map((x) => ({ value: x.id, label: x.nombre }))} value={quien} onChange={(v) => { if (v) { setQuien(v); setBorr(null); } }} />
              <Select label="Función principal" w={240} searchable allowDeselect={false} data={catalogo} value={form.principal} onChange={(v) => v && setBorr({ ...form, principal: v })} />
            </div>
            <Checkbox.Group label="Funciones secundarias" value={form.sec} onChange={(v) => setBorr({ ...form, sec: v })}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 6, marginTop: 8 }}>
                {catalogo.filter((c) => c !== form.principal).map((c) => <Checkbox key={c} value={c} label={c} />)}
              </div>
            </Checkbox.Group>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <Button color="forja" disabled={borr?.id !== quien} onClick={guardar}>Guardar capacidades</Button>
              <TextInput label="Nueva especialidad" w={220} value={nueva} onChange={(e) => setNueva(e.currentTarget.value)} />
              <Button variant="default" onClick={agregar}>Agregar al catálogo</Button>
            </div>
          </div>
        </section>
      )}
      <section className={classes.panel}>
        <header><h2>Posibles reemplazos</h2><Select size="xs" w={240} clearable searchable aria-label="Filtrar por especialidad" placeholder="Todas las especialidades" data={catalogo} value={filtro} onChange={setFiltro} /></header>
        <div className={classes.scroll}>
          <table className={classes.tbl}>
            <thead><tr><th>Especialidad</th><th>Función principal</th><th>Como secundaria</th><th className={classes.r}>Disponibles hoy</th></tr></thead>
            <tbody>
              {especialidades.map((e) => {
                const con = trabs.filter((x) => x.competencias.includes(e));
                const hoy = con.filter((x) => x.asistencia === 'Presente').length;
                const lista = (principal: boolean) => con.filter((x) => (x.competencias[0] === e) === principal);
                return (
                  <tr key={e}>
                    <td><b>{e}</b></td>
                    {[true, false].map((pr) => <td key={String(pr)}><div className={classes.skills}>{lista(pr).map((x) => <span key={x.id} style={{ opacity: x.asistencia === 'Presente' ? 1 : 0.45 }} title={x.asistencia}>{x.nombre}{x.asistencia !== 'Presente' ? ` (${x.asistencia.toLowerCase()})` : ''}</span>)}{lista(pr).length === 0 && <em className={classes.muted}>—</em>}</div></td>)}
                    <td className={classes.r}><span className={classes.chip} data-tone={hoy === 0 ? 'crit' : hoy === 1 ? 'warn' : 'ok'}>{hoy}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <p className={classes.note}>En rojo, especialidades sin nadie disponible hoy; en amarillo, las que dependen de una sola persona. Las capacidades no certifican habilitaciones ni otorgan permisos.</p>
    </>
  );
}
