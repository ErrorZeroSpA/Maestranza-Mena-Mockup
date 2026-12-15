'use client';

import { useState } from 'react';
import { GanttProcesos, SelectorVista, Vista } from './GanttProcesos';
import { ResumenOtr } from './ResumenOtr';

export default function GanttPage() {
  const [vista, setVista] = useState<Vista>('procesos');
  const selector = <SelectorVista vista={vista} onChange={setVista} />;
  return vista === 'otr' ? <ResumenOtr vista={selector} /> : <GanttProcesos key={vista} lineal={vista === 'lineal'} vista={selector} />;
}
