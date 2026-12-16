'use client';

import { useState } from 'react';
import { Button, Modal, NumberInput, Select, Tabs, TextInput } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { notifications } from '@mantine/notifications';
import { IconPlus } from '@tabler/icons-react';
import { PageHead } from '@/components/PageHead';
import formClasses from '@/components/forms.module.css';
import classes from '@/components/modulo.module.css';
import { HOY, logEvent, uid } from '@/lib/data';
import { usePerm } from '@/lib/roles';
import { Asistencia, HoraExtra, TipoHE, clp, heStore, trabStore } from '@/lib/spec';
import { diaSemana, estadoDe, procStore } from '@/lib/procesos';
import { horasEfectivas } from '@/lib/horarios';
import { AgendaTrabajadores } from './Agenda';
import { Calendario, Horarios } from './Horarios';
import { HoraHombre } from './HoraHombre';
import { Capacidades, Contratos, Remuneraciones } from './Personas';

const ASIST: Asistencia[] = ['Presente', 'Ausente', 'Licencia', 'Permiso', 'Vacaciones'];
const TIPOS: TipoHE[] = ['Antes del turno', 'Después del turno', 'Fin de semana'];
const tono = (a: Asistencia) => (a === 'Presente' ? 'ok' : a === 'Ausente' ? 'crit' : 'warn');
const dmy = (iso: string) => iso.split('-').reverse().join('-');

export default function RrhhPage() {
  const edita = usePerm()('rrhh.edit');
  const trabs = trabStore.use();
  const hes = heStore.use();
  const [nueva, setNueva] = useState<{ trabId: string | null; horas: number | string; tipo: TipoHE; fecha: string; motivo: string; procId: string | null } | null>(null);
  const [errorHE, setErrorHE] = useState('');
  const procs = procStore.use();

  const presentes = trabs.filter((t) => t.asistencia === 'Presente').length;
  const ausentes = trabs.filter((t) => t.asistencia !== 'Presente').length;
  const heEj = hes.filter((h) => h.estado === 'Ejecutada').reduce((a, h) => a + h.horas, 0);
  const hePr = hes.filter((h) => h.estado === 'Programada').reduce((a, h) => a + h.horas, 0);
  const nombre = (id: string) => trabs.find((t) => t.id === id)?.nombre ?? '—';

  const cambiar = (id: string, a: Asistencia) => {
    const t = trabs.find((x) => x.id === id);
    trabStore.update(id, { asistencia: a, motivo: a === 'Presente' ? undefined : t?.motivo });
    if (t) logEvent(`${t.nombre}: ${a.toLowerCase()}`, 'otr');
    const reservas = procs.filter((p) => p.personas.includes(id) && ['working', 'late', 'risk', 'todo'].includes(estadoDe(p)));
    if (a !== 'Presente' && reservas.length) notifications.show({ title: `${t?.nombre} tiene ${reservas.length} reserva(s)`, message: `Hay que reprogramar: ${reservas.map((p) => p.codigo).join(', ')}. Las reservas no se borran.`, color: 'orange', autoClose: 7000 });
  };
  const validarHE = (n: NonNullable<typeof nueva>): string => {
    const t = trabs.find((x) => x.id === n.trabId);
    if (!t) return 'Selecciona un trabajador.';
    const horas = Number(n.horas);
    if (!horas || horas <= 0) return 'Indica las horas.';
    const sinJornada = horasEfectivas(n.fecha) === 0;
    if (n.tipo === 'Fin de semana' && !sinJornada) return 'Ese día es laboral: usa «Antes» o «Después del turno».';
    if (n.tipo !== 'Fin de semana' && sinJornada) return `Ese día no tiene jornada (${['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][diaSemana(n.fecha)]} o feriado): usa «Fin de semana».`;
    if (n.tipo !== 'Fin de semana' && horas > 2) return 'Antes o después del turno se permiten hasta 2 horas.';
    if (horas > 8) return 'El máximo en un día sin jornada es de 8 horas.';
    if (n.fecha === HOY && t.asistencia !== 'Presente') return `${t.nombre} figura como ${t.asistencia.toLowerCase()} hoy.`;
    if (hes.some((h) => h.trabId === t.id && h.fecha === n.fecha && h.tipo === n.tipo)) return 'Ya hay horas extra del mismo tipo para esa persona y día.';
    if (n.procId && !procs.find((p) => p.id === n.procId)) return 'El proceso elegido ya no existe.';
    return '';
  };
  const guardar = () => {
    if (!nueva) return;
    const e = validarHE(nueva);
    setErrorHE(e);
    if (e) return;
    const he: HoraExtra = { id: uid('he'), trabId: nueva.trabId!, fecha: nueva.fecha, horas: Number(nueva.horas), tipo: nueva.tipo, estado: 'Programada', motivo: nueva.motivo, procId: nueva.procId ?? undefined };
    heStore.add(he);
    notifications.show({ title: 'Horas extra programadas', message: `${nombre(he.trabId)} · ${he.horas} h`, color: 'teal' });
    setNueva(null);
  };

  return (
    <>
      <PageHead title="Recursos Humanos" sub="Dotación, agenda, horarios, calendario y hora hombre" />
      <div className={classes.kpis}>
        <div><span className="cap">Dotación</span><b className="num">{trabs.length}</b><small>trabajadores activos</small></div>
        <div data-good><span className="cap">Presentes hoy</span><b className="num">{presentes}</b><small>de {trabs.length}</small></div>
        <div data-hot={ausentes > 0 || undefined}><span className="cap">Ausentes o con permiso</span><b className="num">{ausentes}</b><small>ausencia, licencia o vacaciones</small></div>
        <div><span className="cap">Horas extra</span><b className="num">{heEj + hePr} h</b><small>{heEj} ejecutadas · {hePr} programadas</small></div>
      </div>

      <Tabs defaultValue="agenda" keepMounted={false}>
        <Tabs.List mb="md">
          <Tabs.Tab value="agenda">Agenda lineal</Tabs.Tab>
          <Tabs.Tab value="trab">Trabajadores y asistencia</Tabs.Tab>
          <Tabs.Tab value="horarios">Horarios</Tabs.Tab>
          <Tabs.Tab value="calendario">Calendario</Tabs.Tab>
          <Tabs.Tab value="hh">Hora hombre</Tabs.Tab>
          <Tabs.Tab value="he">Horas extraordinarias</Tabs.Tab>
          <Tabs.Tab value="cap">Capacidades</Tabs.Tab>
          {edita && <Tabs.Tab value="contratos">Contratos</Tabs.Tab>}
          {edita && <Tabs.Tab value="pagos">Remuneraciones</Tabs.Tab>}
        </Tabs.List>

        <Tabs.Panel value="agenda"><AgendaTrabajadores /></Tabs.Panel>
        <Tabs.Panel value="horarios"><Horarios /></Tabs.Panel>
        <Tabs.Panel value="calendario"><Calendario /></Tabs.Panel>
        <Tabs.Panel value="hh"><HoraHombre /></Tabs.Panel>
        <Tabs.Panel value="cap"><Capacidades /></Tabs.Panel>
        {edita && <Tabs.Panel value="contratos"><Contratos /></Tabs.Panel>}
        {edita && <Tabs.Panel value="pagos"><Remuneraciones /></Tabs.Panel>}

        <Tabs.Panel value="trab">
          <section className={classes.panel}>
            <div className={classes.scroll}>
              <table className={classes.tbl}>
                <thead><tr><th>Trabajador</th><th>Área</th><th>Competencias</th><th>Turno</th><th className={classes.r}>Costo HH</th><th>Asistencia hoy</th><th>Motivo</th></tr></thead>
                <tbody>
                  {trabs.map((t) => (
                    <tr key={t.id}>
                      <td><b>{t.nombre}</b><small>{t.cargo}</small></td>
                      <td>{t.area}</td>
                      <td><div className={classes.skills}>{t.competencias.map((c) => <span key={c}>{c}</span>)}</div></td>
                      <td>{t.turno}</td>
                      <td className={`${classes.r} num`}>{clp(t.tarifaHH)}</td>
                      <td>
                        {edita
                          ? <Select size="xs" w={140} allowDeselect={false} aria-label={`Asistencia de ${t.nombre}`} data={ASIST} value={t.asistencia} onChange={(v) => v && cambiar(t.id, v as Asistencia)} />
                          : <span className={classes.chip} data-tone={tono(t.asistencia)}>{t.asistencia}</span>}
                      </td>
                      <td>{t.asistencia === 'Presente' ? <span className={classes.muted}>—</span>
                        : <TextInput size="xs" w={190} placeholder="Motivo de la ausencia" disabled={!edita} aria-label={`Motivo de ${t.nombre}`} value={t.motivo ?? ''} onChange={(e) => trabStore.update(t.id, { motivo: e.currentTarget.value })} />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <p className={classes.note}>Los datos de contrato y remuneración son sensibles: en producción se limitan por permiso. Fecha de referencia: {dmy(HOY)}.</p>
        </Tabs.Panel>

        <Tabs.Panel value="he">
          <section className={classes.panel}>
            <header>
              <h2>Registro de horas extra</h2>
              {edita && <Button color="forja" leftSection={<IconPlus size={16} />} onClick={() => { setErrorHE(''); setNueva({ trabId: null, horas: 2, tipo: 'Después del turno', fecha: HOY, motivo: '', procId: null }); }}>Programar horas extra</Button>}
            </header>
            <div className={classes.scroll}>
              <table className={classes.tbl}>
                <thead><tr><th>Fecha</th><th>Trabajador</th><th>Tipo</th><th className={classes.r}>Horas</th><th>Motivo</th><th>Proceso</th><th>Estado</th></tr></thead>
                <tbody>
                  {hes.map((h) => (
                    <tr key={h.id}>
                      <td className="num">{dmy(h.fecha)}</td><td><b>{nombre(h.trabId)}</b></td><td>{h.tipo}</td>
                      <td className={`${classes.r} num`}>{h.horas}</td><td>{h.motivo}</td>
                      <td>{procs.find((p) => p.id === h.procId)?.codigo ?? '—'}</td>
                      <td><span className={classes.chip} data-tone={h.estado === 'Ejecutada' ? 'ok' : 'warn'}>{h.estado}</span></td>
                    </tr>
                  ))}
                  {hes.length === 0 && <tr><td colSpan={7} className={classes.empty}>Sin horas extra registradas.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
          <p className={classes.note}>Las horas programadas no cuentan como avance físico hasta que se ejecutan y se confirman en el proceso.</p>
        </Tabs.Panel>
      </Tabs>

      <Modal opened={!!nueva} onClose={() => setNueva(null)} size={460} padding="lg" title={<b>Programar horas extra</b>}>
        {nueva && (
          <div className={formClasses.form}>
            <Select label="Trabajador" searchable placeholder="Selecciona" data={trabs.map((t) => ({ value: t.id, label: t.nombre }))} value={nueva.trabId} onChange={(v) => setNueva({ ...nueva, trabId: v })} />
            <div className={formClasses.row2}>
              <Select label="Tipo" allowDeselect={false} data={TIPOS} value={nueva.tipo} onChange={(v) => v && setNueva({ ...nueva, tipo: v as TipoHE })} />
              <NumberInput label="Horas" min={1} max={12} value={nueva.horas} onChange={(v) => setNueva({ ...nueva, horas: v })} />
            </div>
            <DateInput label="Fecha" valueFormat="DD-MM-YYYY" value={nueva.fecha} onChange={(v) => v && setNueva({ ...nueva, fecha: v })} />
            <Select label="Proceso asociado (opcional)" clearable searchable placeholder="Sin proceso" data={procs.filter((p) => nueva.trabId && p.personas.includes(nueva.trabId) && p.pct < 100).map((p) => ({ value: p.id, label: `${p.codigo} · ${p.nombre}` }))} value={nueva.procId} onChange={(v) => setNueva({ ...nueva, procId: v })} nothingFoundMessage="La persona no tiene procesos reservados" />
            <TextInput label="Motivo" value={nueva.motivo} onChange={(e) => setNueva({ ...nueva, motivo: e.currentTarget.value })} />
            {errorHE && <p role="alert" style={{ margin: 0, color: 'var(--mm-crit)', fontSize: 13, fontWeight: 600 }}>{errorHE}</p>}
            <div className={formClasses.foot}>
              <Button variant="default" onClick={() => setNueva(null)}>Cancelar</Button>
              <Button color="forja" disabled={!nueva.trabId} onClick={guardar}>Programar</Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
