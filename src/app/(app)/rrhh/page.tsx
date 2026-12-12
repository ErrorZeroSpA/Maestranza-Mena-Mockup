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

const ASIST: Asistencia[] = ['Presente', 'Ausente', 'Licencia', 'Vacaciones'];
const TIPOS: TipoHE[] = ['Antes del turno', 'Después del turno', 'Fin de semana'];
const tono = (a: Asistencia) => (a === 'Presente' ? 'ok' : a === 'Ausente' ? 'crit' : 'warn');
const dmy = (iso: string) => iso.split('-').reverse().join('-');

export default function RrhhPage() {
  const edita = usePerm()('rrhh.edit');
  const trabs = trabStore.use();
  const hes = heStore.use();
  const [nueva, setNueva] = useState<{ trabId: string | null; horas: number | string; tipo: TipoHE; fecha: string; motivo: string } | null>(null);

  const presentes = trabs.filter((t) => t.asistencia === 'Presente').length;
  const ausentes = trabs.filter((t) => t.asistencia !== 'Presente').length;
  const heEj = hes.filter((h) => h.estado === 'Ejecutada').reduce((a, h) => a + h.horas, 0);
  const hePr = hes.filter((h) => h.estado === 'Programada').reduce((a, h) => a + h.horas, 0);
  const nombre = (id: string) => trabs.find((t) => t.id === id)?.nombre ?? '—';

  const cambiar = (id: string, a: Asistencia) => {
    const t = trabs.find((x) => x.id === id);
    trabStore.update(id, { asistencia: a });
    if (t) logEvent(`${t.nombre}: ${a.toLowerCase()}`, 'otr');
  };
  const guardar = () => {
    if (!nueva?.trabId || !Number(nueva.horas)) return;
    const he: HoraExtra = { id: uid('he'), trabId: nueva.trabId, fecha: nueva.fecha, horas: Number(nueva.horas), tipo: nueva.tipo, estado: 'Programada', motivo: nueva.motivo };
    heStore.add(he);
    notifications.show({ title: 'Horas extra programadas', message: `${nombre(he.trabId)} · ${he.horas} h`, color: 'teal' });
    setNueva(null);
  };

  return (
    <>
      <PageHead title="Recursos Humanos" sub="Dotación, asistencia y horas extraordinarias" />
      <div className={classes.kpis}>
        <div><span className="cap">Dotación</span><b className="num">{trabs.length}</b><small>trabajadores activos</small></div>
        <div data-good><span className="cap">Presentes hoy</span><b className="num">{presentes}</b><small>de {trabs.length}</small></div>
        <div data-hot={ausentes > 0 || undefined}><span className="cap">Ausentes o con permiso</span><b className="num">{ausentes}</b><small>ausencia, licencia o vacaciones</small></div>
        <div><span className="cap">Horas extra</span><b className="num">{heEj + hePr} h</b><small>{heEj} ejecutadas · {hePr} programadas</small></div>
      </div>

      <Tabs defaultValue="trab" keepMounted={false}>
        <Tabs.List mb="md">
          <Tabs.Tab value="trab">Trabajadores y asistencia</Tabs.Tab>
          <Tabs.Tab value="he">Horas extraordinarias</Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="trab">
          <section className={classes.panel}>
            <div className={classes.scroll}>
              <table className={classes.tbl}>
                <thead><tr><th>Trabajador</th><th>Área</th><th>Competencias</th><th>Turno</th><th className={classes.r}>Costo HH</th><th>Asistencia hoy</th></tr></thead>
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
              {edita && <Button color="forja" leftSection={<IconPlus size={16} />} onClick={() => setNueva({ trabId: null, horas: 2, tipo: 'Después del turno', fecha: HOY, motivo: '' })}>Programar horas extra</Button>}
            </header>
            <div className={classes.scroll}>
              <table className={classes.tbl}>
                <thead><tr><th>Fecha</th><th>Trabajador</th><th>Tipo</th><th className={classes.r}>Horas</th><th>Motivo</th><th>Estado</th></tr></thead>
                <tbody>
                  {hes.map((h) => (
                    <tr key={h.id}>
                      <td className="num">{dmy(h.fecha)}</td><td><b>{nombre(h.trabId)}</b></td><td>{h.tipo}</td>
                      <td className={`${classes.r} num`}>{h.horas}</td><td>{h.motivo}</td>
                      <td><span className={classes.chip} data-tone={h.estado === 'Ejecutada' ? 'ok' : 'warn'}>{h.estado}</span></td>
                    </tr>
                  ))}
                  {hes.length === 0 && <tr><td colSpan={6} className={classes.empty}>Sin horas extra registradas.</td></tr>}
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
            <TextInput label="Motivo" value={nueva.motivo} onChange={(e) => setNueva({ ...nueva, motivo: e.currentTarget.value })} />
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
