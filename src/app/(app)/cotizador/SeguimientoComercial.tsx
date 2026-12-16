'use client';

import { useState } from 'react';
import { Button, TextInput } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { contactoStore } from '@/lib/avisos';
import { HOY, isoToDmy, logEvent, uid } from '@/lib/data';
import { usePerm, useRolDef } from '@/lib/roles';

export function SeguimientoComercial({ cotId, numero }: { cotId: string; numero: string }) {
  const edita = usePerm()('cotiza.edit');
  const autor = useRolDef().corto;
  const contactos = contactoStore.use().filter((c) => c.cotId === cotId);
  const [nota, setNota] = useState('');
  const [proximo, setProximo] = useState<string | null>(null);
  const registrar = () => {
    if (!nota.trim()) return;
    contactoStore.add({ id: uid('sc'), cotId, fecha: HOY, nota: nota.trim(), proximo: proximo ?? '', autor });
    logEvent(`Seguimiento comercial ${numero}: ${nota.trim()}`, 'otr');
    setNota(''); setProximo(null);
  };
  return (
    <div style={{ display: 'grid', gap: 8, padding: '12px 18px', borderTop: '1px solid var(--mm-line)', fontSize: 13 }}>
      <b>Seguimiento comercial</b>
      {contactos.map((c) => (
        <div key={c.id}>{c.nota}<br /><small style={{ color: 'var(--mm-ink-3)' }}>{c.autor} · {isoToDmy(c.fecha)}{c.proximo ? ` · próximo contacto ${isoToDmy(c.proximo)}` : ''}</small></div>
      ))}
      {!contactos.length && <span style={{ color: 'var(--mm-ink-3)' }}>Sin contactos registrados.</span>}
      {edita && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <TextInput size="xs" w={280} label="Qué se conversó" value={nota} onChange={(e) => setNota(e.currentTarget.value)} />
          <DateInput size="xs" w={150} label="Próximo contacto" clearable minDate={HOY} valueFormat="DD-MM-YYYY" value={proximo} onChange={setProximo} />
          <Button size="xs" variant="default" disabled={!nota.trim()} onClick={registrar}>Registrar</Button>
        </div>
      )}
    </div>
  );
}
