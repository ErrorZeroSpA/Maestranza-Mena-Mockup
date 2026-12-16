# SGO · Maestranza Mena

Sistema de Gestión de Operaciones. **Estado actual: mockup.** Datos de ejemplo en `src/lib/mock.ts` y `src/lib/spec.ts`. El CRUD (OTR, materiales, tareas, evidencia) funciona solo en pantalla: vive en memoria (`src/lib/store.ts`) y se reinicia al recargar. Sin backend ni autenticación real.

Stack: Next.js (App Router) · React · Mantine UI · PostgreSQL 16 (infra lista, aún sin uso).

## Desarrollo local

```bash
npm install
npm run dev          # http://localhost:3000
npm run lint         # typecheck
```

Responsivo (escritorio, tablet, móvil), modo claro/oscuro y manifest PWA.

> En WSL sobre `/mnt/c`, `next dev` no detecta cambios sin polling: `WATCHPACK_POLLING=true npm run dev`.

> Si `npm run build` falla con un error de Turbopack («Cannot allocate memory»; ocurre en WSL sobre `/mnt/c`), usar `npx next build --webpack`. El `Dockerfile` ya lo hace.

## Módulos y roles (mockup)

Diecinueve pantallas, todas con CRUD en pantalla (memoria, se reinicia al recargar). Datos de ejemplo en `src/lib/mock.ts` (módulos originales) y `src/lib/spec.ts` (RR. HH., Finanzas, Ubicación y Emergencias).

| Operación | Calidad | Comercial | Abastecimiento | Personas y finanzas | Equipo | Administración |
|---|---|---|---|---|---|---|
| Inicio · Seguimiento · Tablero · **Centro de procesos (Gantt)** · Capacidad · **Emergencias** · Máquinas | Evidencia · No conformidades (+ certificados y dossier ISO en cada OTR) | Cotizador · Clientes | Inventario · Compras · **Ubicación** · Calculadoras | **Finanzas** · **Recursos Humanos** | Tareas · Reportes | Configuración |

En negrita, los módulos agregados a partir de la especificación funcional V0.12.50 (MM-ERF-002).

### Módulos de la especificación V0.12.50

- **Recursos Humanos** (`/rrhh`): dotación con asistencia editable por trabajador (permiso `rrhh.edit`) y horas extra programadas por tipo (antes del turno, después, fin de semana). Las horas programadas no cuentan como avance físico.
- **Finanzas** (`/finanzas`, permiso `fin.edit`): saldo de caja, proyección a 8 semanas, movimientos que se liquidan, rentabilidad por OTR (costo estimado = materiales + HH × tarifa promedio) y autorización de compras. Montos netos sin IVA.
- **Ubicación** (`/ubicacion`, permiso `ubi.edit`): dos áreas de trabajo. Cada una admite una foto aérea propia (se carga desde el navegador) y zonas rectangulares en % de la imagen, que se dibujan marcando dos esquinas o con coordenadas. La zona seleccionada se marca en rojo. Buscar un artículo abre su área y su zona. Entradas, salidas y traslados validan que no se supere el saldo ni se traslade a la misma zona. Al cambiar la foto se conservan los saldos y las zonas piden recalibrarse. Historial exportable a JSON.
- **Gestión de emergencias** (`/emergencias`, permiso `emerg.edit`): simula la inserción de una urgencia (P0) sin tocar el plan vigente, con trabajos desplazados, costo provisional y venta con margen. La autorización queda en un historial. El motor es una aproximación para el mockup, no el algoritmo de la especificación.

Fechas: `src/components/Providers.tsx` fija el calendario de Mantine en español. Los formularios nuevos usan `DateInput` con formato `DD-MM-AAAA`.

- **Configuración** (`/configuracion`, solo roles con permiso de administración): General (empresa, IVA, tarifa, seguridad), Usuarios (invitar, suspender, cambiar rol), Roles y permisos (matriz editable de acciones y pantallas, roles propios), Planta (capacidad, stock mínimo, semáforos), Notificaciones y Auditoría. Los parámetros se usan en Capacidad, Inventario, Compras, Cotizador y la campana.
- **Roles** (`src/lib/roles.ts`): Gerencia, Comercial, Producción, Bodega y Adquisiciones, Calidad, más los que crees. El selector «Rol» de la barra superior permite ver la app como cada uno. En producción esto debe salir del login (Google + rol asignado) y validarse en el servidor.
- **Flujo comercial a planta:** Cotizador → (aprobada) OTR con cubicación inicial → Compras si faltan materiales → Capacidad para no sobrecargar un área.
- **Piso:** hoja de ruta con QR (`/avance/[token]`), funciona sin señal con cola de cambios (`public/sw.js`, `src/lib/offline.ts`).
- **Cliente:** enlace de solo lectura `/estado/[token]`.
- **Atajos:** `Ctrl K` busca, `?` lista los atajos, `g` + letra navega, `n` crea una OTR.
- **Carga:** cada cambio de pantalla muestra una barra superior y un velo con la marca (`src/components/RouteLoader.tsx`).

> Verificación: `npx tsc --noEmit` y `npx next build --webpack`. En WSL sobre `/mnt/c`, `next dev` necesita `WATCHPACK_POLLING=true`.

## Infraestructura (VPS)

```
Internet ─443→ Caddy (TLS automático) ─→ web :3000 (Next standalone) ─→ db :5432 (Postgres, red interna)
```

Todo corre con Docker Compose en un único VPS. Postgres **no** publica puertos al host.

### Requisitos del VPS
- Ubuntu 22.04/24.04, 2 vCPU / 2 GB RAM mínimo (4 GB recomendado para compilar en el servidor).
- Dominio con registro A hacia la IP del VPS (ej. `sgo.maestranzamena.com`).

### 1. Preparar servidor
```bash
adduser deploy && usermod -aG sudo deploy
# SSH solo por llave; deshabilitar password en /etc/ssh/sshd_config
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw enable
curl -fsSL https://get.docker.com | sh && usermod -aG docker deploy
apt install -y caddy
```

### 2. Desplegar
```bash
sudo mkdir -p /opt/sgo && sudo chown deploy: /opt/sgo
git clone <repo> /opt/sgo && cd /opt/sgo
cp .env.example .env        # editar: contraseña de Postgres, secretos
docker compose up -d --build
```

### 3. TLS y dominio
```bash
sudo cp infra/Caddyfile /etc/caddy/Caddyfile   # ajustar dominio
sudo systemctl reload caddy
```

### 4. Respaldos
```bash
sudo crontab -e   # 0 3 * * * POSTGRES_USER=sgo POSTGRES_DB=sgo /opt/sgo/infra/backup.sh
```
Restaurar: `gunzip -c sgo-AAAA-MM-DD.sql.gz | docker compose exec -T db psql -U sgo sgo`

### Actualizar
```bash
cd /opt/sgo && git pull && docker compose up -d --build
```

## Pendiente para pasar de mockup a sistema
- Alcance completo: ver la especificación V0.12.50. Faltan, entre otros, Cotizaciones de 7 etapas con portal del cliente, Lista de OTR de 11 etapas y Configuración de procesos con simulación.
- Levantar la base de datos existente de la empresa y mapear sus entidades antes de definir el esquema nuevo.
- Integraciones: Google Drive, Google Sheets y correo.
- Autenticación: Google OAuth restringido a `@maestranzamena.com` (Auth.js) y roles (Adquisiciones, Bodega, Comercial, Gerencia…).
- Esquema Postgres + ORM (OTR, lotes, ítems de cubicación, movimientos de stock, HH, tareas) y migraciones.
- Reemplazar `src/lib/mock.ts` por consultas/Server Actions.
- Logo oficial: reemplazar `public/logo.svg` (hoy es un placeholder).


## Centro de procesos (Gantt)

La pantalla `/gantt` toma el modelo del prototipo OTR · Gantt V0.12.50 y tiene tres vistas:

- **Gantt de procesos:** una fila por proceso, agrupada por taller o por OTR. El eje de tiempo usa horas hábiles (lun 7 h, mar–jue 9 h, vie 6 h; sábados, domingos y feriados quedan plegados) y las barras se parten donde no hay jornada. Hay siete estados calculados, avance normal y en horas extra, y las insignias de incidencia, material, horas extra, calidad y dotación. Incluye filtros, línea de «ahora», agenda del día del personal y un panel de detalle donde se registra avance, se pausa o detiene un proceso y se revisa calidad.
- **Lineal con dependencias:** una banda por OTR con los procesos como nodos y flechas ortogonales entre predecesores y sucesores. La línea continua indica que el predecesor ya inició y la discontinua que está pendiente.
- **Resumen por OTR (planificar):** el cronograma anterior, una barra por OTR, con el modo de planificación.

Reglas aplicadas: un proceso con tres o más predecesores avanza cuando terminan al menos dos y solo llega al 100 % si terminan todos; no se registra avance si falta material o hay un control de calidad adjunto sin aprobar en el proceso anterior; la pausa y la detención exigen motivo. La dotación se calcula con la asistencia de Recursos Humanos. Los datos son de ejemplo y se generan en `src/lib/procesos.ts`.

## Agendas, horarios y calendario (RR. HH. y Máquinas)

- **RR. HH.** tiene seis pestañas: Agenda lineal, Trabajadores y asistencia, Horarios, Calendario, Hora hombre y Horas extraordinarias.
  - **Agenda lineal:** una fila por trabajador, con las reservas de todas las OTR en el día elegido (70 px por hora, jornada desde las 08:00). Muestra las horas sin reservar, marca a los ausentes con sus reservas por reprogramar y pinta en rojo los cruces. Al hacer clic en una barra se abre la ficha del proceso en el Centro de procesos.
  - **Asistencia:** cinco estados (Presente, Ausente, Licencia, Permiso, Vacaciones) con motivo. Si la persona tiene reservas, avisa que hay que reprogramar; no las borra.
  - **Horarios:** grupos A y B con jornada por día y almuerzo escalonado. Horas netas = (término − inicio − almuerzo) ÷ 60.
  - **Calendario:** grilla mensual con feriados, medios días y días no laborables. Avisa de las reservas en días sin jornada.
  - **Hora hombre:** sueldo ÷ horas netas del mes (contractual) y con 15 % de adicional del empleador (empresa). Los sueldos son supuestos.
  - **Horas extra:** se validan el tipo contra el día (fin de semana o feriado), el máximo de 2 h antes o después del turno y 8 h en días sin jornada, la asistencia del día y los duplicados. Pueden asociarse a un proceso.
- **Máquinas** suma la vista Agenda de equipos: línea de tiempo del día por equipo y una tabla de 7 días con el porcentaje de ocupación. Las reservas salen de los procesos del Centro de procesos (taller → equipos) y las máquinas detenidas o en mantención quedan bloqueadas. Si dos procesos se cruzan en un equipo, se apilan y se marcan en rojo.

Los horarios, las excepciones de calendario y los sueldos están en `src/lib/horarios.ts`. Por ahora el Centro de procesos usa la jornada estándar (lun 7 h, mar–jue 9 h, vie 6 h) y no lee estas excepciones.

## Flujo comercial y de compras (Cotizador, Compras, Seguimiento)

- **Cotización de 7 etapas con compuertas** (`src/lib/flujo.ts`): Comercial recibe, OT cubica, AD cotiza, OT revisa, Comercial define margen y oferta, Cliente decide, OTR. Cada etapa muestra qué falta y solo avanza si se cumple la condición (informe técnico liberado, todas las líneas con precio, líneas revisadas y costo base conciliado, margen y vigencia definidos).
- **Huellas de datos**: la conciliación de costo y la oferta publicada guardan una huella. Si se edita una línea, las horas, el margen o el plazo, la conciliación o la oferta se invalidan y la cotización retrocede.
- **Portal del cliente (simulado)**: muestra la oferta sin costos ni margen. El cliente acepta (crea la OTR), rechaza, pide cambio técnico o comercial (sube la revisión y vuelve a la etapa que corresponde) o solicita renovar si venció.
- **COTMAN y COTINT**: flujo corto de 4 pasos que termina en autorización interna (Gerencia) y crea la orden de mantención o de proyecto interno.
- **Requerimientos de compra** (Compras, pestaña nueva): por cotizar, cotización recibida, esperando aprobación, hacer OC, OC emitida, en transporte, recepción aprobada o rechazada. Oficina Técnica aprueba o devuelve cada oferta, Finanzas autoriza con una huella del material, la cantidad y el precio, y el rechazo de una recepción exige motivo.
- **Ficha de OTR de 11 etapas** (Seguimiento): las etapas 1 a 7 salen de la cotización y de la 8 a la 11 de los requerimientos. Las OTR anteriores al flujo se marcan como "sin cotización registrada".
- Se omiten los niveles de urgencia y económicos (U1–U3, E1–E3) del prototipo.

## Finanzas y Emergencias sobre el Gantt

- **Caja a 120 días** (`src/lib/caja.ts`): saldo diario con escenarios de atraso en los cobros (esperado, +15, +30 y +45 días). Muestra el saldo mínimo y su fecha, los días con caja negativa y el efecto del atraso; el gráfico permite ver cada día con sus movimientos. Los pagos se mantienen en su fecha y los proyectados vencidos se consideran hoy.
- **Resumen contable mensual**: ingresos y egresos netos, resultado e IVA débito, crédito y a pagar. Es referencial: las remuneraciones y los impuestos no llevan IVA.
- **Cierre por OTR** (en Rentabilidad): cobrado, por cobrar, compras con OC emitida, horas trabajadas en los procesos y margen real a hoy frente al estimado.
- **Emergencias con el Gantt real** (`src/lib/emergencia.ts`): la urgencia ocupa un taller desde ahora durante las horas indicadas. Lo que está en curso no se interrumpe, lo que no ha partido se corre al término de la urgencia y se arrastra a sus sucesores. Muestra el antes y el después de cada proceso, la entrega de cada OTR afectada y si la urgencia llega a la fecha límite del cliente. Al autorizar, el plan se publica y los procesos quedan reprogramados en el Centro de procesos.
- Los montos negativos se muestran como −$1.000.000.

## RR. HH. y Máquinas: contratos, remuneraciones, capacidades y hora máquina

- **Capacidades**: función principal y secundarias por trabajador, catálogo ampliable y matriz de posibles reemplazos con la disponibilidad del día.
- **Contratos** (solo quien administra RR. HH.): tipo, inicio, vencimiento, documento y alerta a 60 días. Datos ilustrativos.
- **Remuneraciones** (solo quien administra RR. HH.): borrador mensual con sueldo, horas extra ejecutadas (recargo de 50 %), anticipos y descuentos. No calcula liquidaciones legales ni ejecuta pagos.
- **Hora máquina** (Máquinas): recuperación del capital, mantención, energía y otros por equipo, con parámetros editables (`src/lib/horaMaquina.ts`). Valores de ejemplo.

## Calculadoras, seguimiento por ramas y ficha de proceso

- **Calculadoras**: además de la de acero, dos calculadoras científicas (sin `eval`) y área de figuras (rectángulo, círculo, triángulo, trapecio, polígono por vértices y área compuesta).
- **Seguimiento por ramas**: en la ficha de cada OTR, atraso o adelanto de cada frente en horas hábiles contra «ahora».
- **Ficha de proceso** (Centro de procesos): asignar y liberar personal sin cruces de horario, registrar y resolver incidencias, editar configuración técnica y predecesores (sin ciclos), anotaciones y evidencia de la OTR. Cambiar duración o predecesores no reprograma a los sucesores.

## Configuración de procesos, controles y piezas complementarias

- **Configuración de procesos** (`/procesos`): catálogo de operaciones, línea de procesos con precedencias (sin ciclos, un solo proceso final), cubicación por operación, formación de precio por urgencia y nivel económico, y simulación de fecha y costo en tres prioridades con impacto económico del atraso. No publica en el Gantt. Los estudios se numeran como COTSI.
- **Emergencias**: cada proceso reprogramado se autoriza por separado antes de publicar, y la publicación se puede deshacer.
- **Inventario**: libro de movimientos con saldo por material.
- **Máquinas**: mantenimiento programado, costo por kilómetro y fondo de mantención.
- **Calidad**: planificación y registro de controles por proceso.
- **Cotizador e Inicio**: seguimiento comercial y avisos generales.

Tarifas, capacidades por taller, saldos y vehículos son datos de ejemplo.
