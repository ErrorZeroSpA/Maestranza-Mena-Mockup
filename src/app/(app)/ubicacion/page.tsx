'use client';

import { useMemo, useRef, useState } from 'react';
import { Button, Modal, NumberInput, SegmentedControl, Select, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconArrowsExchange, IconDownload, IconEdit, IconPhoto, IconPlus, IconSquareRoundedPlus, IconUpload } from '@tabler/icons-react';
import { PageHead } from '@/components/PageHead';
import formClasses from '@/components/forms.module.css';
import classes from '@/components/modulo.module.css';
import { logEvent, uid } from '@/lib/data';
import { usePerm } from '@/lib/roles';
import { MovStock, Ubicado, Zona, areaStore, movStore, ubicStore, zonaStore } from '@/lib/spec';

type Tipo = MovStock['tipo'];
interface Mov { tipo: Tipo; itemId: string | null; nombre: string; unidad: string; cant: number | string; destino: string | null; obs: string }
interface ZonaForm { id?: string; nombre: string; x: number | string; y: number | string; w: number | string; h: number | string }

const clamp = (n: number) => Math.min(100, Math.max(0, n));
const ahora = () => new Date().toISOString().slice(0, 19);
const hhmm = (iso: string) => `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)} ${iso.slice(11, 16)}`;
const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Cada palabra buscada debe ser el inicio de una palabra del artículo («RAL» no calza con «estructural»). */
const filtroPalabras = ({ options, search }: { options: { value: string; label: string }[]; search: string }) => {
  const toks = norm(search).split(/\s+/).filter(Boolean);
  return options.filter((o) => { const words = norm(o.label).split(/[^a-z0-9,.×]+/); return toks.every((t) => words.some((w) => w.startsWith(t))); });
};

export default function UbicacionPage() {
  const edita = usePerm()('ubi.edit');
  const areas = areaStore.use();
  const zonas = zonaStore.use();
  const items = ubicStore.use();
  const movs = movStore.use();

  const [areaId, setAreaId] = useState('a2');
  const [sel, setSel] = useState<string>('z5');
  const [hit, setHit] = useState<string | null>(null); // artículo buscado
  const [q, setQ] = useState<string | null>(null);
  const [mov, setMov] = useState<Mov | null>(null);
  const [zf, setZf] = useState<ZonaForm | null>(null);
  const [dibujo, setDibujo] = useState(false);
  const [redibujar, setRedibujar] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const area = areas.find((a) => a.id === areaId) ?? areas[0];
  const zonasArea = zonas.filter((z) => z.areaId === area.id);
  const zona = zonas.find((z) => z.id === sel);
  const enZona = items.filter((i) => i.zonaId === sel);
  const nombreZona = (id?: string) => { const z = zonas.find((x) => x.id === id); return z ? `${areas.find((a) => a.id === z.areaId)?.nombre} / ${z.nombre}` : '—'; };
  const cuenta = (id: string) => items.filter((i) => i.zonaId === id).length;
  const sinCalibrar = zonasArea.filter((z) => !z.calibrada).length;

  // Búsqueda: un artículo por nombre; muestra todas las zonas donde hay saldo.
  const nombres = useMemo(() => [...new Set(items.map((i) => i.nombre))].sort(), [items]);
  const buscar = (nombre: string | null) => {
    setQ(nombre); setHit(null);
    if (!nombre) return;
    const donde = items.filter((i) => i.nombre === nombre);
    if (donde[0]) { const z = zonas.find((x) => x.id === donde[0].zonaId); if (z) { setAreaId(z.areaId); setSel(z.id); setHit(donde[0].id); } }
  };
  const totalQ = q ? items.filter((i) => i.nombre === q).reduce((a, i) => a + i.cant, 0) : 0;

  /* ---- foto del área ---- */
  const subirFoto = (file?: File) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    areaStore.update(area.id, { foto: url });
    zonas.filter((z) => z.areaId === area.id).forEach((z) => zonaStore.update(z.id, { calibrada: false }));
    notifications.show({ title: 'Foto cargada', message: 'Las zonas quedaron por recalibrar. Los saldos no cambian.', color: 'orange' });
  };
  const quitarFoto = () => { areaStore.update(area.id, { foto: undefined }); zonas.filter((z) => z.areaId === area.id).forEach((z) => zonaStore.update(z.id, { calibrada: false })); };

  /* ---- dibujar zona con dos esquinas ---- */
  const pt = (e: React.PointerEvent) => {
    const r = mapRef.current!.getBoundingClientRect();
    return { x: clamp(((e.clientX - r.left) / r.width) * 100), y: clamp(((e.clientY - r.top) / r.height) * 100) };
  };
  const rectDrag = drag && { x: Math.min(drag.x0, drag.x1), y: Math.min(drag.y0, drag.y1), w: Math.abs(drag.x1 - drag.x0), h: Math.abs(drag.y1 - drag.y0) };
  const finDibujo = () => {
    if (rectDrag && rectDrag.w > 3 && rectDrag.h > 3) {
      const r = (n: number) => Math.round(n * 10) / 10;
      const geo = { x: r(rectDrag.x), y: r(rectDrag.y), w: r(rectDrag.w), h: r(rectDrag.h) };
      if (redibujar) { zonaStore.update(redibujar, { ...geo, calibrada: true }); notifications.show({ title: 'Zona recalibrada', message: zonas.find((z) => z.id === redibujar)?.nombre ?? '', color: 'teal' }); }
      else setZf({ nombre: '', ...geo });
    }
    setDrag(null); setDibujo(false); setRedibujar(null);
  };

  const guardarZona = () => {
    if (!zf || !zf.nombre.trim()) return;
    const geo = { x: clamp(Number(zf.x)), y: clamp(Number(zf.y)), w: clamp(Number(zf.w)), h: clamp(Number(zf.h)) };
    if (zf.id) { zonaStore.update(zf.id, { nombre: zf.nombre.trim(), ...geo, calibrada: true }); }
    else { const id = uid('z'); zonaStore.add({ id, areaId: area.id, nombre: zf.nombre.trim(), ...geo, calibrada: true } as Zona); setSel(id); }
    notifications.show({ title: zf.id ? 'Zona actualizada' : 'Zona creada', message: zf.nombre, color: 'teal' });
    setZf(null);
  };
  const eliminarZona = () => {
    if (!zf?.id) return;
    if (cuenta(zf.id) > 0) { notifications.show({ title: 'No se puede eliminar', message: 'La zona tiene artículos con saldo. Muévelos antes.', color: 'red' }); return; }
    zonaStore.remove(zf.id); setSel(''); setZf(null);
  };

  /* ---- movimientos con validación ---- */
  const origen = mov?.itemId ? items.find((i) => i.id === mov.itemId) : undefined;
  const error = (() => {
    if (!mov) return '';
    const c = Number(mov.cant);
    if (!(c > 0)) return 'La cantidad debe ser mayor que cero.';
    if (mov.tipo === 'Entrada') return mov.nombre.trim() ? '' : 'Indica el artículo.';
    if (!origen) return 'Elige el artículo.';
    if (c > origen.cant) return `No puede superar el saldo de origen (${origen.cant} ${origen.unidad}).`;
    if (mov.tipo === 'Traslado') { if (!mov.destino) return 'Elige la zona de destino.'; if (mov.destino === origen.zonaId) return 'El destino debe ser distinto del origen.'; }
    return '';
  })();

  const sumar = (nombre: string, unidad: string, zonaId: string, c: number) => {
    const ex = ubicStore.get().find((i) => i.nombre === nombre && i.zonaId === zonaId);
    if (ex) ubicStore.update(ex.id, { cant: ex.cant + c });
    else ubicStore.add({ id: uid('u'), nombre, unidad, cant: c, zonaId } as Ubicado);
  };
  const confirmarMov = () => {
    if (!mov || error || !zona) return;
    const c = Number(mov.cant);
    if (mov.tipo === 'Entrada') {
      const nombre = mov.nombre.trim();
      const unidad = items.find((i) => i.nombre === nombre)?.unidad ?? (mov.unidad.trim() || 'un');
      sumar(nombre, unidad, zona.id, c);
      movStore.add({ id: uid('mv'), fecha: ahora(), tipo: 'Entrada', nombre, cant: c, unidad, destino: zona.id, obs: mov.obs, actor: 'Felipe Romero' });
    } else if (origen) {
      if (origen.cant - c === 0) ubicStore.remove(origen.id); else ubicStore.update(origen.id, { cant: origen.cant - c });
      if (mov.tipo === 'Traslado' && mov.destino) sumar(origen.nombre, origen.unidad, mov.destino, c);
      movStore.add({ id: uid('mv'), fecha: ahora(), tipo: mov.tipo, nombre: origen.nombre, cant: c, unidad: origen.unidad, origen: origen.zonaId, destino: mov.tipo === 'Traslado' ? mov.destino ?? undefined : undefined, obs: mov.obs, actor: 'Felipe Romero' });
    }
    logEvent(`Ubicación · ${mov.tipo.toLowerCase()}: ${origen?.nombre ?? mov.nombre} (${c})`, 'stock');
    notifications.show({ title: `${mov.tipo} registrada`, message: `${origen?.nombre ?? mov.nombre} · ${c}`, color: 'teal' });
    setMov(null);
  };

  const exportar = () => {
    const blob = new Blob([JSON.stringify({ movimientos: movs, saldos: items }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'movimientos-ubicacion.json'; a.click(); URL.revokeObjectURL(a.href);
  };

  const zonasConSaldo = zonas.filter((z) => cuenta(z.id) > 0).length;

  return (
    <>
      <PageHead title="Ubicación" sub="Plano de las dos áreas de trabajo · dónde está cada artículo" right={edita && <Button color="forja" leftSection={<IconPlus size={16} />} disabled={!zona} onClick={() => setMov({ tipo: 'Entrada', itemId: null, nombre: '', unidad: '', cant: 1, destino: null, obs: '' })}>Registrar movimiento</Button>} />
      <div className={classes.kpis}>
        <div><span className="cap">Áreas / zonas</span><b className="num">{areas.length} / {zonas.length}</b><small>{zonasConSaldo} con saldo</small></div>
        <div><span className="cap">Líneas de stock</span><b className="num">{items.length}</b><small>artículo × zona</small></div>
        <div data-hot={sinCalibrar > 0 || undefined}><span className="cap">Zonas por recalibrar</span><b className="num">{sinCalibrar}</b><small>en {area.nombre}</small></div>
        <div><span className="cap">Movimientos</span><b className="num">{movs.length}</b><small>en el historial</small></div>
      </div>

      <section className={classes.panel} style={{ marginBottom: 12 }}>
        <div className="body" style={{ padding: '12px 18px', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <Select searchable clearable className={classes.buscar} placeholder="Buscar artículo: nombre, RAL, medida…" aria-label="Buscar artículo" data={nombres} filter={filtroPalabras as never} value={q} onChange={buscar} nothingFoundMessage="Sin coincidencias" />
          {q && <span className={classes.note}><b className="num">{totalQ}</b> en total · {items.filter((i) => i.nombre === q).map((i) => nombreZona(i.zonaId)).join(' · ')}</span>}
        </div>
      </section>

      <SegmentedControl mb="md" value={area.id} onChange={(v) => { setAreaId(v); setSel(''); setDibujo(false); }} data={areas.map((a) => ({ value: a.id, label: a.nombre }))} />

      <div className={classes.twocol}>
        <section className={classes.panel}>
          <header>
            <h2>{area.nombre}</h2>
            <div className={classes.tools}>
              {edita && <>
                <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { subirFoto(e.target.files?.[0]); e.target.value = ''; }} />
                <Button size="compact-sm" variant="default" leftSection={<IconPhoto size={14} />} onClick={() => fileRef.current?.click()}>{area.foto ? 'Cambiar foto' : 'Cargar foto aérea'}</Button>
                {area.foto && <Button size="compact-sm" variant="subtle" color="gray" onClick={quitarFoto}>Quitar foto</Button>}
                <Button size="compact-sm" variant={dibujo ? 'filled' : 'default'} color={dibujo ? 'forja' : undefined} leftSection={<IconSquareRoundedPlus size={14} />} onClick={() => { setRedibujar(null); setDibujo((d) => !d); }}>{dibujo ? 'Marca dos esquinas…' : 'Dibujar zona'}</Button>
              </>}
            </div>
          </header>
          <div style={{ padding: 14 }}>
            {sinCalibrar > 0 && <p className={classes.warnbox}>Cambió la foto: {sinCalibrar === zonasArea.length ? 'las zonas' : `${sinCalibrar} zona(s)`} quedaron por recalibrar. Los saldos y nombres se conservan. Edita cada zona o dibújala de nuevo sobre la foto.</p>}
            <Select className={classes.soloMovil} mb="sm" allowDeselect={false} aria-label="Zona" placeholder="Elige una zona" data={zonasArea.map((z) => ({ value: z.id, label: `${z.nombre} · ${cuenta(z.id)}` }))} value={zona?.areaId === area.id ? sel : null} onChange={(v) => { if (v) { setSel(v); setHit(null); } }} />
            <div ref={mapRef} className={classes.mapa} data-foto={area.foto ? '' : undefined} data-dibujo={dibujo || undefined}
              style={area.foto ? ({ ['--foto' as string]: `url(${area.foto})` }) : undefined}
              onPointerDown={(e) => { if (!dibujo) return; e.currentTarget.setPointerCapture(e.pointerId); const p = pt(e); setDrag({ x0: p.x, y0: p.y, x1: p.x, y1: p.y }); }}
              onPointerMove={(e) => { if (dibujo && drag) { const p = pt(e); setDrag({ ...drag, x1: p.x, y1: p.y }); } }}
              onPointerUp={() => { if (dibujo && drag) finDibujo(); }}>
              {zonasArea.map((z) => (
                <button key={z.id} className={classes.rect} data-on={z.id === sel || undefined} data-off={!z.calibrada || undefined} aria-pressed={z.id === sel}
                  style={{ left: `${z.x}%`, top: `${z.y}%`, width: `${z.w}%`, height: `${z.h}%`, pointerEvents: dibujo ? 'none' : undefined }}
                  onClick={() => { setSel(z.id); setHit(null); }}>
                  <b>{z.nombre}</b><small>{cuenta(z.id)} {cuenta(z.id) === 1 ? 'artículo' : 'artículos'}{!z.calibrada ? ' · recalibrar' : ''}</small>
                </button>
              ))}
              {rectDrag && <div className={classes.nuevo} style={{ left: `${rectDrag.x}%`, top: `${rectDrag.y}%`, width: `${rectDrag.w}%`, height: `${rectDrag.h}%` }} />}
            </div>
            <p className={classes.note} style={{ marginTop: 8 }}>{area.foto ? 'Foto cargada por el usuario.' : 'Plano esquemático: no representa la ubicación real. Carga la fotografía aérea de la planta.'} La zona seleccionada se marca en rojo.</p>
          </div>
        </section>

        <section className={classes.panel} style={{ position: 'sticky', top: 76 }}>
          <header>
            <h2>{zona ? zona.nombre : 'Selecciona una zona'}</h2>
            {zona && edita && <Button size="compact-xs" variant="default" leftSection={<IconEdit size={13} />} onClick={() => setZf({ id: zona.id, nombre: zona.nombre, x: zona.x, y: zona.y, w: zona.w, h: zona.h })}>Editar zona</Button>}
          </header>
          <div className="body" style={{ padding: '6px 18px 12px' }}>
            {!zona ? <p className={classes.empty}>Haz clic en una zona del plano.</p> : enZona.length === 0 ? <p className={classes.empty}>Zona sin artículos con saldo.</p> : (
              <ul className={classes.items}>
                {enZona.map((it) => (
                  <li key={it.id} className={it.id === hit ? classes.hit : undefined}>
                    <span>{it.nombre}<small style={{ display: 'block', color: 'var(--mm-ink-3)' }} className="num">{it.cant} {it.unidad}</small></span>
                    {edita && <Button size="compact-xs" variant="default" leftSection={<IconArrowsExchange size={13} />} onClick={() => setMov({ tipo: 'Traslado', itemId: it.id, nombre: it.nombre, unidad: it.unidad, cant: 1, destino: null, obs: '' })}>Mover</Button>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      <section className={classes.panel}>
        <header><h2>Historial de movimientos</h2><Button size="compact-sm" variant="default" leftSection={<IconDownload size={14} />} onClick={exportar}>Exportar JSON</Button></header>
        <div className={classes.scroll}>
          <table className={classes.tbl}>
            <thead><tr><th>Fecha</th><th>Tipo</th><th>Artículo</th><th className={classes.r}>Cantidad</th><th>Origen → destino</th><th>Observación</th></tr></thead>
            <tbody>
              {movs.map((m) => (
                <tr key={m.id}>
                  <td className="num" style={{ whiteSpace: 'nowrap' }}>{hhmm(m.fecha)}</td><td><span className={classes.chip} data-tone={m.tipo === 'Entrada' ? 'ok' : m.tipo === 'Salida' ? 'crit' : 'warn'}>{m.tipo}</span></td>
                  <td><b>{m.nombre}</b><small>{m.actor}</small></td><td className={`${classes.r} num`}>{m.cant} {m.unidad}</td>
                  <td>{m.origen ? nombreZona(m.origen) : '—'} → {m.destino ? nombreZona(m.destino) : '—'}</td><td>{m.obs || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Modal opened={!!mov} onClose={() => setMov(null)} size={480} padding="lg" title={<b>Registrar movimiento</b>}>
        {mov && (
          <div className={formClasses.form}>
            <SegmentedControl fullWidth value={mov.tipo} onChange={(v) => setMov({ ...mov, tipo: v as Tipo, itemId: v === 'Entrada' ? null : mov.itemId ?? enZona[0]?.id ?? null })} data={['Entrada', 'Salida', 'Traslado']} />
            {mov.tipo === 'Entrada' ? (
              <>
                <p className={classes.note} style={{ margin: 0 }}>Destino: <b>{nombreZona(zona?.id)}</b></p>
                <Select label="Artículo" searchable placeholder="Elige uno o escribe uno nuevo" data={nombres} value={mov.nombre || null} onChange={(v) => setMov({ ...mov, nombre: v ?? '', unidad: items.find((i) => i.nombre === v)?.unidad ?? mov.unidad })} />
                <TextInput label="…o artículo nuevo" value={mov.nombre} onChange={(e) => setMov({ ...mov, nombre: e.currentTarget.value })} />
                <div className={formClasses.row2}>
                  <NumberInput label="Cantidad" min={1} value={mov.cant} onChange={(v) => setMov({ ...mov, cant: v })} />
                  <TextInput label="Unidad" placeholder="un, kg, barras…" value={items.find((i) => i.nombre === mov.nombre)?.unidad ?? mov.unidad} disabled={items.some((i) => i.nombre === mov.nombre)} onChange={(e) => setMov({ ...mov, unidad: e.currentTarget.value })} />
                </div>
              </>
            ) : (
              <>
                <Select label={`Artículo en ${zona?.nombre ?? 'la zona'}`} allowDeselect={false} placeholder="Elige" data={enZona.map((i) => ({ value: i.id, label: `${i.nombre} · ${i.cant} ${i.unidad}` }))} value={mov.itemId} onChange={(v) => setMov({ ...mov, itemId: v })} />
                <div className={formClasses.row2}>
                  <NumberInput label="Cantidad" min={1} value={mov.cant} onChange={(v) => setMov({ ...mov, cant: v })} />
                  {mov.tipo === 'Traslado' && <Select label="Zona de destino" searchable placeholder="Elige" value={mov.destino} onChange={(v) => setMov({ ...mov, destino: v })}
                    data={areas.map((a) => ({ group: a.nombre, items: zonas.filter((z) => z.areaId === a.id && z.id !== origen?.zonaId).map((z) => ({ value: z.id, label: z.nombre })) }))} />}
                </div>
              </>
            )}
            <TextInput label="Observación" value={mov.obs} onChange={(e) => setMov({ ...mov, obs: e.currentTarget.value })} />
            {error && (mov.tipo === 'Entrada' ? mov.nombre.trim() : mov.itemId) ? <p className={classes.warnbox} role="alert" style={{ margin: 0 }}>{error}</p> : null}
            <div className={formClasses.foot}>
              <Button variant="default" onClick={() => setMov(null)}>Cancelar</Button>
              <Button color="forja" disabled={!!error} leftSection={<IconUpload size={15} />} onClick={confirmarMov}>Registrar</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal opened={!!zf} onClose={() => setZf(null)} size={460} padding="lg" title={<b>{zf?.id ? 'Editar zona' : 'Nueva zona'} · {area.nombre}</b>}>
        {zf && (
          <div className={formClasses.form}>
            <TextInput label="Nombre de la zona" value={zf.nombre} onChange={(e) => setZf({ ...zf, nombre: e.currentTarget.value })} data-autofocus />
            <p className={classes.note} style={{ margin: 0 }}>Posición como % de la imagen. También puedes marcar dos esquinas sobre el plano.</p>
            <div className={formClasses.row2}>
              <NumberInput label="X (%)" min={0} max={100} value={zf.x} onChange={(v) => setZf({ ...zf, x: v })} />
              <NumberInput label="Y (%)" min={0} max={100} value={zf.y} onChange={(v) => setZf({ ...zf, y: v })} />
            </div>
            <div className={formClasses.row2}>
              <NumberInput label="Ancho (%)" min={1} max={100} value={zf.w} onChange={(v) => setZf({ ...zf, w: v })} />
              <NumberInput label="Alto (%)" min={1} max={100} value={zf.h} onChange={(v) => setZf({ ...zf, h: v })} />
            </div>
            <Button size="xs" variant="subtle" onClick={() => { setRedibujar(zf.id ?? null); setZf(null); setDibujo(true); }} style={{ justifySelf: 'start' }}>Marcar dos esquinas en el plano</Button>
            <div className={formClasses.foot}>
              {zf.id && <Button variant="subtle" color="red" onClick={eliminarZona} mr="auto">Eliminar</Button>}
              <Button variant="default" onClick={() => setZf(null)}>Cancelar</Button>
              <Button color="forja" disabled={!zf.nombre.trim()} onClick={guardarZona}>Guardar</Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
