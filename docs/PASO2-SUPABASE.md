# Paso 2 · Configurar Supabase y Vercel

Tiempo: unos 20 minutos. Todo en planes gratuitos.

> Nunca pegues en el chat ni en el código la **service_role key**, la contraseña de la base de datos
> ni la **clave privada VAPID**. Solo van en los paneles de Supabase.

## A. Proyecto nuevo de Supabase

1. En [supabase.com](https://supabase.com) → **New project** → nombre `fianza`, región **East US**
   (la más cercana a RD). Guarda la contraseña de la base de datos en tu gestor de contraseñas.
2. **Project Settings → API**: copia la **Project URL** y la **publishable key** (o *anon key*).
   Esas dos sí me las puedes pasar: son públicas por diseño y la seguridad la dan las reglas (RLS).

## B. Base de datos

1. **SQL Editor → New query** → pega todo `supabase/migrations/001_fianza_sync.sql` → **Run**.
   Crea la tabla de datos, las reglas de acceso, la tabla de avisos y la carpeta privada de fotos y audios.

## C. Inicio de sesión con código (no con enlace)

En el iPhone, la app instalada y Safari guardan sesiones por separado: un enlace mágico abriría
Safari y la app seguiría sin sesión. Por eso se entra con un **código** que llega al correo.

1. **Authentication → Sign In / Providers → Email**: déjalo activado, sin cambiar nada más.
2. **Authentication → Emails → Templates**: cambia el contenido de **las dos** plantillas,
   **Confirm signup** (la que recibe un correo nuevo, tu primera vez) y **Magic Link** (las siguientes
   veces), por:

   ```html
   <h2>Tu código para entrar a Fianza</h2>
   <p style="font-size:28px;letter-spacing:6px"><strong>{{ .Token }}</strong></p>
   <p>Vence en 1 hora. Si no lo pediste, ignora este correo.</p>
   ```
3. **Authentication → URL Configuration → Site URL**: la dirección de Vercel (paso E). Con códigos no
   se usa, pero conviene dejarla bien.

El código tiene 6 u 8 dígitos según la configuración del proyecto; la app acepta ambos.

Límite del correo gratis de Supabase: pocos correos por hora. Alcanza de sobra para entrar en
tu iPhone y tu PC (la sesión dura semanas).
## D. Avisos con la app cerrada

1. Genera las claves VAPID en tu PC (PowerShell, en la carpeta del proyecto):

   ```powershell
   npx web-push generate-vapid-keys
   ```
2. Genera un secreto para el Cron:

   ```powershell
   $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)
   ```
3. **Edge Functions → Deploy a new function → Via Editor** → nombre `send-reminders` → pega
   `supabase/functions/send-reminders/index.ts` → **Deploy**. Luego, en sus ajustes, desactiva
   **Enforce JWT verification** (la función se protege con el secreto del Cron).
4. **Edge Functions → Secrets** → agrega:

   | Nombre | Valor |
   |---|---|
   | `VAPID_PUBLIC_KEY` | la *Public Key* del paso 1 |
   | `VAPID_PRIVATE_KEY` | la *Private Key* del paso 1 |
   | `VAPID_SUBJECT` | `mailto:tu-correo@ejemplo.com` |
   | `CRON_SECRET` | el texto del paso 2 |
5. **Database → Extensions**: activa `pg_cron` y `pg_net`.
6. **SQL Editor**, con tus valores:

   ```sql
   select vault.create_secret('https://TU-PROYECTO.supabase.co', 'project_url');
   select vault.create_secret('EL-CRON_SECRET-DEL-PASO-2', 'cron_secret');
   ```
7. **SQL Editor** → pega `supabase/migrations/002_cron_reminders.sql` → **Run**.

## E. Vercel

1. En [vercel.com](https://vercel.com) → **Add New → Project** → importa `AndersonBLP/PRJ-FIANZA`.
   Framework: **Vite** (lo detecta solo).
2. **Environment Variables**:

   | Nombre | Valor |
   |---|---|
   | `VITE_SUPABASE_URL` | Project URL |
   | `VITE_SUPABASE_ANON_KEY` | publishable / anon key |
   | `VITE_VAPID_PUBLIC_KEY` | la *Public Key* VAPID (la privada **no**) |
3. **Deploy**. Copia la dirección y ponla como *Site URL* (paso C.3).

## F. Cuando ya entraste desde la app

Primero entra una vez desde el iPhone o la PC con el código. Después:

**Authentication → Sign In / Providers → Allow new users to sign up**: desactívalo.
Así nadie más puede crear cuentas en tu proyecto.

## G. El proyecto viejo de Supabase

Las tablas viejas (`transactions`, `debts`, `subscriptions`) no tienen reglas de acceso: con la
clave que estaba en `.env` (y en el historial de GitHub) cualquiera puede leerlas o escribirlas.
Si tienen datos que quieres, exporta un CSV desde **Table Editor**; después **pausa o borra** ese proyecto.

## H. Comprobar que todo quedó bien

Con la app publicada y habiendo entrado: **Ajustes → Cuenta y sincronización → Probar la conexión**.
Revisa 7 cosas y cada una sale con una marca. Si alguna falla, copia el texto que muestra y pásamelo.

| Prueba | Qué comprueba |
|---|---|
| Sesión | que la cuenta está activa |
| Guardar y leer datos | la tabla y la función de sincronización |
| Fotos y audios (tu carpeta) | subir, bajar y borrar en tu carpeta privada |
| Carpeta ajena bloqueada | que nadie puede escribir en la carpeta de otra cuenta |
| Tabla de dispositivos | los permisos de los avisos |
| Función de avisos | que `send-reminders` está publicada y protegida |
| Clave de avisos | que `VITE_VAPID_PUBLIC_KEY` llegó a la app |

Después, en el iPhone (abierto desde el ícono de la pantalla de inicio): **Activar avisos aquí**, crea
una nota con aviso "en 2 minutos", cierra la app por completo y espera.