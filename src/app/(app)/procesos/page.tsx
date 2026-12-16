'use client';

import { useState } from 'react';
import { Button, Select, Tabs, TextInput } from '@mantine/core';
import { PageHead } from '@/components/PageHead';
import { nuevaRuta, rutaStore } from '@/lib/cubicacion';
import { usePerm } from '@/lib/roles';
import { Catalogo } from './Catalogo';
import { Cubicacion } from './Cubicacion';
import { Linea } from './Linea';
import { Simulacion } from './Simulacion';
import classes from './procesos-config.module.css';

export default function ConfiguracionProcesosPage() {
  const edita = usePerm()('plan.edit');
  const rutas = rutaStore.use();
  const [id, setId] = useState(rutas[0]?.id ?? '');
  const [titulo, setTitulo] = useState('');
  const ruta = rutas.find((r) => r.id === id) ?? rutas[0];
  const crear = () => {
    if (!titulo.trim()) return;
    const r = nuevaRuta(rutas, titulo.trim());
    rutaStore.add(r); setId(r.id); setTitulo('');
  };
  return (
    <>
      <PageHead title="Configuración de procesos" sub="Catálogo, línea, cubicación y simulación · no publica en el Gantt" />
      <div className={classes.barra}>
        <Select label="Estudio" w={340} allowDeselect={false} value={ruta?.id ?? null} onChange={(v) => v && setId(v)} data={rutas.map((r) => ({ value: r.id, label: `${r.id} · ${r.titulo}` }))} />
        {edita && <>
          <TextInput label="Nuevo estudio de simulación (COTSI)" w={280} value={titulo} onChange={(e) => setTitulo(e.currentTarget.value)} />
          <Button variant="default" disabled={!titulo.trim()} onClick={crear}>Crear</Button>
        </>}
      </div>
      <Tabs defaultValue="linea" color="forja" keepMounted={false}>
        <Tabs.List mb="md">
          <Tabs.Tab value="catalogo">Catálogo</Tabs.Tab>
          <Tabs.Tab value="linea">Línea de procesos</Tabs.Tab>
          <Tabs.Tab value="cubicacion">Cubicación y precio</Tabs.Tab>
          <Tabs.Tab value="simulacion">Simulación</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="catalogo"><Catalogo edita={edita} /></Tabs.Panel>
        {ruta && <>
          <Tabs.Panel value="linea"><Linea key={ruta.id} ruta={ruta} edita={edita} /></Tabs.Panel>
          <Tabs.Panel value="cubicacion"><Cubicacion key={ruta.id} ruta={ruta} edita={edita} /></Tabs.Panel>
          <Tabs.Panel value="simulacion"><Simulacion key={ruta.id} ruta={ruta} /></Tabs.Panel>
        </>}
      </Tabs>
    </>
  );
}
