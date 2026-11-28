# Arquitectura de Fianza

## Idea central

Fianza es una PWA (web app instalable) que funciona primero en el dispositivo (*local-first*).
Los datos viven en IndexedDB, la app abre sin internet y la nube se añade después solo para
sincronizar el celular con la computadora. Costo: 0 (Vercel + Supabase en plan gratuito).

```
Navegador / PWA
├─ React + Zustand (estado)
├─ lib/ (lógica pura, con pruebas)  parseCapture · notes · budget · backup
├─ IndexedDB (localforage)          fuente de verdad en cada dispositivo
├─ Service worker                   abrir sin conexión + mostrar notificaciones
└─ [Paso 2] Supabase                login + sincronización + push con la app cerrada
```

## Paso 1 (hecho): persistencia local y Segundo Cerebro

### Dónde se guardan los datos

Base `FianzaApp`, almacén `appData` (misma que usaba la versión anterior, no se pierde nada).

| Clave | Contenido |
|---|---|
| `offline_transactions` | movimientos (`id, amount, type, category_id, date, note, is_synced, created_at`) |
| `debts` | deudas |
| `subscriptions` | cobros recurrentes (`day_of_month`, `last_processed`) |
| `budget` | monto del presupuesto por ciclo (quincena o mes) |
| `settings` | `hideAmounts` (true por defecto), `reminderHour`, `nudgeDismissed`, `lastBackupAt`, `budgetCycle` (`biweekly`/`monthly`), `payday` (1-31), `pinnedCategories` (máx. 8) |
| `notes` | notas y recordatorios (nuevo) |

### Modelo de una nota

```
id (uuid) · text · due_at (ISO|null) · has_time
done · done_at
notified_at   el aviso ya se disparó para el due_at actual
ack_at        el usuario ya lo vio dentro de la app
created_at · updated_at · deleted_at   (borrado suave, listo para sincronizar)
```

Posponer cambia `due_at` y limpia `notified_at` y `ack_at`, así el aviso vuelve a dispararse.

### Protección contra pérdida de datos

1. `navigator.storage.persist()` al iniciar: pide que el navegador no borre los datos.
2. Ajustes → **Guardar copia**: archivo JSON (menú Compartir en iPhone, descarga en PC).
3. Ajustes → **Importar**: combina por `id` y gana el `updated_at` más reciente. Nunca borra.
4. En iPhone, instalar la app en la pantalla de inicio evita que Safari limpie datos de sitios sin uso.

### Recordatorios

- `useReminders` revisa cada 20 s, al volver a la pestaña y al enfocar la ventana.
- App visible: tarjeta suave arriba (`ReminderBanner`) con Listo, En 1 hora, Mañana, Ahora no.
- App en segundo plano: además notificación del sistema, mostrada por el service worker.
- Notas creadas con fecha ya pasada no avisan (el usuario sabe que las acaba de escribir).

### Límite conocido

Sin servidor, una web no puede despertarse sola con la app cerrada. Los avisos llegan con la app
abierta o en segundo plano; si estaba cerrada, aparecen al abrirla. Eso se resuelve en el paso 2.

### Presupuesto

Dos ciclos (`lib/budget.js`, `getCycleInfo`):

- Quincenal: 1-15 y 16-fin de mes (la lógica original).
- Mensual: desde el día de cobro hasta el día anterior al siguiente cobro. Si el mes no tiene ese día
  (30 en febrero), se usa su último día. Al cambiar de ciclo se sugiere el monto doble o la mitad, con deshacer.

Límite diario = disponible / días restantes del ciclo.

### Una sola entrada

El campo de "Hoy" decide qué es cada frase (`lib/parseExpense.js` y `lib/parseCapture.js`):

- Con verbo en pasado (gasté, pagué, compré, cobré, me pagaron) o con "RD$"/"$" y un monto: gasto o ingreso.
  Entiende "1,500", "2 mil", "3k", "ayer" y "antier"; la categoría sale de palabras clave (`lib/categories.js`).
- Con fecha u hora: tarea con recordatorio. Sin nada de eso: nota suelta.
- La vista previa permite cambiar la categoría o decir "Es una nota" antes de guardar.

Al completar una tarea de pago ("Pagar la luz") se pregunta el monto; si ya se pagó antes, viene escrito.

### Registrar

8 categorías fijas (el usuario elige cuáles con la estrella en "Todas"; el orden no cambia solo),
"Repetir" con los movimientos frecuentes de los últimos 60 días, nota y fecha opcionales.

### Dinero (Lote B1)

El ciclo va de un día de cobro al anterior al siguiente (`getCycleInfo` con `paydays`). Los días salen
de los ingresos fijos; sin ingresos fijos se usa el presupuesto manual (quincenal 1 y 16, o mensual).

| Clave | Contenido |
|---|---|
| `incomes` | `{ id, name, category_id, schedule: [{ day, amount }], overrides: { 'YYYY-MM-DD': monto }, snoozed, deleted_at }` |
| `fixed_payments` | `{ id, name, category_id, day_of_month, estimate }` (luz, agua, internet, casa…) |
| `subscriptions` | ahora con `platform` (Netflix, Claude, SmartFit…); el cobro automático guarda `subscription_id` |
| `debts` | ahora con `kind` (`loan`/`card`/`other`) y `due_date` (día de pago) |

Movimientos con vínculos: `income_id` + `occurrence` (cobro confirmado), `fixed_id` + `occurrence`,
`debt_id` (abono: borrar el movimiento devuelve el saldo). Notas con `amount` son pagos planeados.

Plan de un ciclo (`lib/plan.js`, `summarizeMoney`):

- Lo que entra: cobros esperados (o confirmados) + ingresos sueltos del ciclo.
- Comprometido: suscripciones, pagos fijos (monto de la última vez), cuotas y pagos planeados.
  Un pago fijo adelantado (pagado en el ciclo anterior) no se descuenta otra vez.
- Disponible = lo que entra − gastado − comprometido pendiente. El límite diario reparte eso.

Pagos fijos y cuotas crean su recordatorio 7 días antes (`lib/recurring.js`), una sola vez por fecha.
Al marcarlo hecho se pregunta el monto; en cuotas, pagar baja el saldo del préstamo.

### Guardado (Lote B2)

Notas para siempre (no son pendientes): texto, fotos y notas de voz, con búsqueda sin tildes.

| Dónde | Contenido |
|---|---|
| `FianzaApp / saved` | `{ id, text, attachments: [{ id, type: 'image'/'audio', mime, size, width, height, duration }], pinned, created_at, updated_at, deleted_at }` |
| `FianzaMedia / files` | los archivos (Blob) por id. Base de datos aparte para que la lista cargue rápido |

- Fotos: se reducen a 1600 px y JPEG al guardarlas (`compressImage`). Se pueden pegar con Ctrl+V.
- Voz: `MediaRecorder`, máximo 3 minutos. Se prefiere MP4 porque Safari no siempre reproduce WebM.
  Grabar requiere https o `localhost`; por Wi-Fi con `npm run dev:movil` no funciona el micrófono.
- Desde "Hoy": el campo tiene foto y voz, que van directo a Guardado; una nota suelta se mueve con
  "⋯ → Guardar para siempre".
- Borrar deja una marca 30 días (para deshacer); después se eliminan la nota y sus archivos.
- La copia de seguridad incluye los archivos en base64 (`media`), así que puede pesar varios MB.
  Al importar se guardan primero los archivos y después las notas.

### Limpieza

Las tareas hechas hace más de 7 días se marcan como borradas al abrir la app; las marcas de borrado
de más de 30 días se eliminan del todo (`expireNotes` en `lib/notes.js`).
La barra semanal compara el límite diario actual con un ritmo parejo (`presupuesto / días del ciclo`):
≥ 60 % sereno (salvia), 30-60 % con calma (ámbar), menos tiende a gris cálido. Nunca rojo.

## Paso 2 (propuesto): sincronización y avisos con la app cerrada

Motivo: hoy `/api/sync` solo envía datos a Supabase, nunca los descarga, y usa la clave `anon`
sin login ni RLS (cualquiera con la URL puede escribir). Se reemplaza por:

1. Supabase Auth (enlace mágico por correo, un solo usuario).
2. Tablas con RLS (`user_id = auth.uid()`), cliente que sube cambios y baja los de `updated_at` mayor.
3. Web Push (VAPID) con una Edge Function programada con `pg_cron`: envía la notificación a la hora
   exacta aunque la app esté cerrada. En iPhone requiere la app instalada (iOS 16.4 o más).

Esquema base (se ajusta al implementar):

```sql
create table notes (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users,
  text text not null,
  due_at timestamptz, has_time boolean not null default false,
  done boolean not null default false, done_at timestamptz,
  notified_at timestamptz, ack_at timestamptz,
  created_at timestamptz not null, updated_at timestamptz not null, deleted_at timestamptz
);
alter table notes enable row level security;
create policy "solo el dueño" on notes for all using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Igual para transactions, debts y subscriptions.

create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users,
  endpoint text not null unique, keys jsonb not null
);
alter table push_subscriptions enable row level security;
create policy "solo el dueño" on push_subscriptions for all using (user_id = auth.uid()) with check (user_id = auth.uid());
```

## Pruebas

- `npm test`: 41 pruebas de la lógica pura (fechas en español, grupos de notas, recordatorios,
  presupuesto, copias de seguridad).
- La interfaz se verificó con Chrome real: guardar notas, recargar, aviso vencido, posponer, modo calma,
  registro rápido, importación y apertura sin conexión.

## Publicar y usar en el iPhone

1. `npm run build` y despliegue en Vercel (`vercel.json` ya redirige las rutas a `index.html`).
2. Safari → Compartir → **Añadir a pantalla de inicio**.
3. Abrir desde ese ícono, ir a Ajustes y **Activar avisos**.
