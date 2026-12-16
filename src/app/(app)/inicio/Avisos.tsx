'use client';

import { useState } from 'react';
import { Button, TextInput } from '@mantine/core';
import { avisoStore } from '@/lib/avisos';
import { HOY, isoToDmy, uid } from '@/lib/data';
import { useRolDef } from '@/lib/roles';
import classes from './inicio.module.css';

export function Avisos() {
  const rol = useRolDef();
  const publica = rol.id === 'gerencia';
  const avisos = avisoStore.use();
  const [texto, setTexto] = useState('');
  const [historial, setHistorial] = useState(false);
  const lista = avisos.filter((a) => historial || a.activo);
  const publicar = () => {
    if (!texto.trim()) return;
    avisoStore.add({ id: uid('av'), fecha: HOY, texto: texto.trim(), autor: rol.corto, activo: true });
    setTexto('');
  };
  if (!publica && !avisos.length) return null;
  return (
    <section className={classes.card} style={{ marginBottom: 16 }}>
      <h2>Avisos generales</h2>
      {lista.map((a) => (
        <div key={a.id} style={{ display: 'flex', gap: 10, justifyContent: 'space-between', alignItems: 'baseline', padding: '4px 0', opacity: a.activo ? 1 : 0.55 }}>
          <span style={{ fontSize: 13 }}>{a.texto} <small style={{ color: 'var(--mm-ink-3)' }}>· {a.autor} · {isoToDmy(a.fecha)}</small></span>
          {publica && a.activo && <Button size="compact-xs" variant="subtle" onClick={() => avisoStore.update(a.id, { activo: false })}>Archivar</Button>}
        </div>
      ))}
      {!lista.length && <p style={{ margin: 0, fontSize: 13, color: 'var(--mm-ink-3)' }}>Sin avisos vigentes.</p>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end', marginTop: 8 }}>
        {publica && <>
          <TextInput size="xs" w={360} aria-label="Nuevo aviso" placeholder="Nuevo aviso para toda la planta" value={texto} onChange={(e) => setTexto(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') publicar(); }} />
          <Button size="xs" variant="default" onClick={publicar}>Publicar</Button>
        </>}
        <Button size="xs" variant="subtle" onClick={() => setHistorial(!historial)}>{historial ? 'Ocultar historial' : 'Ver historial'}</Button>
      </div>
    </section>
  );
}
