'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button, Checkbox, Modal, NumberInput, Textarea } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { FlujoEtapas, PasoFlujo } from '@/components/FlujoEtapas';
import { CLP, Cotizacion } from '@/lib/mock';
import { cfg } from '@/lib/data';
import { itemsCliente, totales } from '@/lib/cotizar';
import {
  autorizarInterna, avanzar, conciliar, costoConciliado, decidirCliente, diasVigencia, etapasDe, fijarVigencia, FlujoCot, flujoStore, liberarInforme, marcarRevisada, ofertaVigente,
  pendientes, respDe, retroceder, revisarTodas,
} from '@/lib/flujo';
import { Perm, usePerm } from '@/lib/roles';
import { SeguimientoComercial } from './SeguimientoComercial';
import classes from './cotizador.module.css';

const PERM_COT: Perm[] = ['cotiza.edit', 'cub.edit', 'compras.edit', 'cub.edit', 'cotiza.edit', 'cotiza.edit', 'cotiza.edit'];
const PERM_INT: Perm[] = ['cub.edit', 'compras.edit', 'cub.edit', 'fin.edit'];
const ROL_DE: Partial<Record<Perm, string>> = { 'cotiza.edit': 'Comercial', 'cub.edit': 'Oficina Técnica o Producción', 'compras.edit': 'Bodega y Adquisiciones', 'fin.edit': 'Gerencia' };

export const pasosDe = (c: Cotizacion, f: FlujoCot): PasoFlujo[] => {
  const falta = pendientes(c, f);
  const fin = f.tipo === 'COT' ? 7 : 5;
  return etapasDe(f).map((nombre, i) => {
    const n = i + 1;
    const rechazada = f.decision === 'Rechazada' && n === 6;
    const estado: PasoFlujo['estado'] = n < f.etapa || f.etapa >= fin ? 'ok' : n === f.etapa ? 'pend' : 'espera';
    return { nombre, resp: respDe(f)[i], estado: rechazada ? 'ok' : estado, pendientes: n === f.etapa && n < fin ? Math.max(1, falta.length) : 0, rojo: rechazada, detalle: rechazada ? 'Rechazada' : undefined };
  });
};

/** Panel de la etapa actual: qué falta, quién actúa y las acciones con sus compuertas. */
export function PanelFlujo({ cot, sucia }: { cot: Cotizacion; sucia: boolean }) {
  const can = usePerm();
  const f = flujoStore.use().find((x) => x.id === cot.id);
  const [motivo, setMotivo] = useState('');
  const [portal, setPortal] = useState(false);
  const [error, setError] = useState('');
  if (!f) return null;
  const esCot = f.tipo === 'COT';
  const fin = esCot ? 7 : 5;
  const perm = (esCot ? PERM_COT : PERM_INT)[f.etapa - 1];
  const puede = !perm || can(perm);
  const falta = pendientes(cot, f);
  const bloqueada = f.etapa >= (esCot ? 6 : 5);
  const accion = (fn: () => string | null | void) => { const e = fn(); setError(e ?? ''); };
  const dias = diasVigencia(f);
  const pasos = pasosDe(cot, f);

  const ir = () => accion(() => {
    if (sucia) return 'Guarda los cambios antes de avanzar de etapa.';
    return f.tipo !== 'COT' && f.etapa === 4 ? autorizarInterna(cot, f) : avanzar(cot, f);
  });

  return (
    <section className={classes.flujo}>
      <div className={classes.flujoHead}>
        <b>{f.tipo} · revisión {f.revision}</b>
        <span className="cap">{f.etapa >= fin ? 'Convertida en orden de trabajo' : `Etapa ${f.etapa} de ${esCot ? 7 : 4} · responsable: ${respDe(f)[f.etapa - 1]}`}</span>
      </div>
      <FlujoEtapas pasos={pasos} actual={f.etapa} etiqueta={`Etapas de ${cot.numero}`} />
      {f.pedido && f.etapa < 6 && <p className={classes.aviso} data-t="warn">El cliente pidió: {f.pedido}.</p>}

      {f.etapa < fin && !(esCot && f.etapa === 6) && (
        <>
          {!puede && <p className={classes.aviso}>Esta etapa la gestiona {ROL_DE[perm!]}. Tu rol puede ver el avance, no accionarlo.</p>}
          {falta.length > 0 && <ul className={classes.falta}>{falta.map((x) => <li key={x}>{x}</li>)}</ul>}
          {falta.length === 0 && <p className={classes.aviso} data-t="ok">Compuerta lista: se puede avanzar.</p>}

          {puede && (
            <div className={classes.acciones}>
              {esCot && f.etapa === 2 && !f.informe && <Button size="sm" variant="default" onClick={() => liberarInforme(f)}>Liberar informe técnico</Button>}
              {esCot && f.etapa === 4 && (
                <>
                  <Button size="sm" variant="default" onClick={() => revisarTodas(cot, f)}>Marcar todas las líneas como revisadas</Button>
                  <Button size="sm" variant="default" disabled={costoConciliado(cot, f)} onClick={() => conciliar(cot, f)}>{costoConciliado(cot, f) ? 'Costo base conciliado' : 'Conciliar costo base'}</Button>
                </>
              )}
              {!esCot && f.etapa === 3 && (
                <>
                  <Button size="sm" variant="default" onClick={() => revisarTodas(cot, f)}>Marcar líneas como revisadas</Button>
                  <Button size="sm" variant="default" disabled={costoConciliado(cot, f)} onClick={() => conciliar(cot, f)}>{costoConciliado(cot, f) ? 'Costo conciliado' : 'Conciliar costo'}</Button>
                </>
              )}
              {esCot && f.etapa === 5 && <NumberInput size="sm" w={190} label="Vigencia de la oferta (días)" min={1} max={90} value={f.vigenciaDias} onChange={(v) => fijarVigencia(f, Number(v) || 1)} />}
              <Button size="sm" color="forja" onClick={ir}>{esCot && f.etapa === 5 ? 'Publicar oferta al cliente' : !esCot && f.etapa === 4 ? 'Otorgar autorización interna' : `Pasar a «${etapasDe(f)[f.etapa] ?? 'Convertida'}»`}</Button>
              {f.etapa > 1 && <Button size="sm" variant="subtle" color="red" onClick={() => accion(() => { if (!motivo.trim()) return 'Escribe el motivo para devolver la etapa.'; retroceder(f, motivo.trim()); setMotivo(''); })}>Devolver a la etapa anterior</Button>}
            </div>
          )}
          {puede && f.etapa > 1 && <Textarea size="xs" mt={6} rows={1} autosize placeholder="Motivo de la devolución (solo si devuelves la etapa)" value={motivo} onChange={(e) => setMotivo(e.currentTarget.value)} />}

          {esCot && f.etapa === 4 && (
            <table className={classes.revision}>
              <thead><tr><th>Línea</th><th>Revisada por OT</th></tr></thead>
              <tbody>{cot.lineas.map((l) => <tr key={l.id}><td>{l.descripcion}</td><td><Checkbox disabled={!puede} aria-label={`Revisada: ${l.descripcion}`} checked={!!f.otOk[l.id]} onChange={(e) => marcarRevisada(f, l.id, e.currentTarget.checked)} /></td></tr>)}</tbody>
            </table>
          )}
        </>
      )}

      {esCot && f.etapa === 6 && (
        <div>
          {f.decision === 'Rechazada'
            ? <p className={classes.aviso} data-t="crit">El cliente rechazó la oferta. La cotización queda cerrada.</p>
            : <p className={classes.aviso} data-t={dias !== null && dias < 0 ? 'crit' : dias !== null && dias <= 2 ? 'warn' : 'ok'}>
              Oferta publicada · {ofertaVigente(cot, f) ? (dias !== null && dias < 0 ? `vencida hace ${-dias} día(s)` : `vence en ${dias} día(s) (${f.vigenciaHasta?.split('-').reverse().join('-')})`) : 'ya no coincide con los datos'} · el cliente la abrió {f.aperturas} vez(es).
            </p>}
          {f.decision !== 'Rechazada' && <div className={classes.acciones}><Button size="sm" color="forja" onClick={() => { flujoStore.update(f.id, { aperturas: f.aperturas + 1 }); setPortal(true); }}>Abrir portal del cliente</Button></div>}
        </div>
      )}
      {f.etapa >= fin && cot.otrId && <p className={classes.aviso} data-t="ok">Orden creada: <Link href={`/seguimiento?otr=${cot.otrId}`}>ver en Seguimiento →</Link></p>}
      {error && <p className={classes.aviso} data-t="crit" role="alert">{error}</p>}

      {esCot && <SeguimientoComercial cotId={cot.id} numero={cot.numero} />}

      <details className={classes.hist}>
        <summary>Historial del expediente ({f.historial.length})</summary>
        <ul>{[...f.historial].reverse().map((h, i) => <li key={i}><span className="mono">{h.fecha}</span> {h.texto} <em>· {h.autor}</em></li>)}</ul>
      </details>
      <PortalCliente abierto={portal} onClose={() => setPortal(false)} cot={cot} f={f} />
    </section>
  );
}

/** Vista del cliente: la oferta sin costos internos y las decisiones que puede tomar. */
function PortalCliente({ abierto, onClose, cot, f }: { abierto: boolean; onClose: () => void; cot: Cotizacion; f: FlujoCot }) {
  const [texto, setTexto] = useState('');
  const [error, setError] = useState('');
  const { items, neto } = itemsCliente(cot);
  const iva = Math.round(neto * (cfg().iva / 100));
  const dias = diasVigencia(f);
  const vencida = dias !== null && dias < 0;
  const decidir = (d: Parameters<typeof decidirCliente>[2]) => {
    const e = decidirCliente(cot, f, d, texto);
    setError(e ?? '');
    if (!e) {
      notifications.show({ title: d === 'aceptar' ? 'Oferta aceptada' : d === 'rechazar' ? 'Oferta rechazada' : 'Solicitud enviada', message: d === 'aceptar' ? 'Se creó la orden de trabajo.' : cot.numero, color: d === 'rechazar' ? 'orange' : 'teal' });
      setTexto(''); onClose();
    }
  };
  return (
    <Modal opened={abierto} onClose={onClose} size={640} padding="lg" title={<b>Portal del cliente · {cot.numero}</b>}>
      <div className={classes.portal}>
        <p className="cap">Vista de ejemplo de lo que recibe el cliente: no muestra costos internos ni margen.</p>
        <h3>{cot.titulo}</h3>
        <p>Plazo de entrega: {cot.plazoDias} días corridos · Oferta válida hasta el {f.vigenciaHasta?.split('-').reverse().join('-') ?? '—'}{vencida ? ' (VENCIDA)' : ''}</p>
        <table className={classes.lines}>
          <thead><tr><th>Descripción</th><th>Cant.</th><th>P. unitario</th><th>Total</th></tr></thead>
          <tbody>{items.map((i, k) => <tr key={k}><td>{i.descripcion}</td><td className="num">{i.cant}</td><td className="num">{CLP(i.unit)}</td><td className="num">{CLP(i.cant * i.unit)}</td></tr>)}</tbody>
        </table>
        <p className={classes.totalPortal}>Neto {CLP(neto)} · IVA {cfg().iva}% {CLP(iva)} · <b>Total {CLP(neto + iva)}</b></p>
        <Textarea label="Comentario (para rechazar o pedir cambios)" rows={2} value={texto} onChange={(e) => setTexto(e.currentTarget.value)} />
        {error && <p className={classes.aviso} data-t="crit" role="alert">{error}</p>}
        <div className={classes.acciones}>
          <Button color="teal" onClick={() => decidir('aceptar')}>Aceptar oferta</Button>
          <Button variant="default" onClick={() => decidir('modificarTecnico')}>Pedir cambio técnico</Button>
          <Button variant="default" onClick={() => decidir('modificarComercial')}>Pedir cambio comercial</Button>
          {vencida && <Button variant="default" onClick={() => decidir('renovar')}>Solicitar renovación</Button>}
          <Button variant="subtle" color="red" onClick={() => decidir('rechazar')}>Rechazar</Button>
        </div>
        <p className="cap">Aceptar crea la orden de trabajo. Un cambio técnico vuelve a Oficina Técnica; uno comercial, a Comercial. Ambos suben la revisión.</p>
      </div>
    </Modal>
  );
}
