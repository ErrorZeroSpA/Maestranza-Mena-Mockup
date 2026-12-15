'use client';

import Link from 'next/link';
import { FlujoEtapas } from './FlujoEtapas';
import { cotStore } from '@/lib/data';
import { flujoStore } from '@/lib/flujo';
import type { Otr } from '@/lib/mock';
import { etapasOtr, reqStore } from '@/lib/requerimientos';

/** Las 11 etapas de una OTR: de la cotización al cliente, y de Finanzas a la recepción del material. */
export function FlujoOtr({ o }: { o: Otr }) {
  cotStore.use(); flujoStore.use(); reqStore.use(); // se vuelve a calcular si cambia alguno
  const { etapas, nota } = etapasOtr(o);
  const abiertos = reqStore.get().filter((r) => r.otrId === o.id && r.estado !== 'recibido').length;
  return (
    <>
      <FlujoEtapas pasos={etapas.map((e) => ({ nombre: e.nombre, resp: e.resp, estado: e.estado, pendientes: e.pendientes }))} etiqueta={`Etapas de la OTR ${o.otr}`} />
      <p className="cap" style={{ margin: 0 }}>{nota ?? 'Las etapas 1 a 7 vienen de la cotización; de la 8 a la 11 salen de los requerimientos de compra.'} {abiertos > 0 && <><b>{abiertos}</b> requerimiento(s) abiertos · <Link href="/compras?t=requerimientos">ver en Compras →</Link></>}</p>
    </>
  );
}
