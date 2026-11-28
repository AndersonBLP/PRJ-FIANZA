# 🌿 Fianza

Tu segundo cerebro y tu dinero, con calma. Una app web instalable (PWA) para iPhone y PC que
funciona sin internet.

## ✨ Qué hace

- 📝 **Una sola entrada.** En "Hoy" escribes lo que sea:
  - "Revisar correo mañana a las 9am" crea un recordatorio;
  - "gasté 450 en almuerzo" registra un gasto;
  - "Pagar alquiler el 30 12,000" crea un pago planeado.
- 🔔 **Recordatorios suaves**, con "en 1 hora" o "mañana" a un toque.
- 💰 **Dinero sin ansiedad:**
  - montos ocultos por defecto y colores tranquilos, nunca rojo;
  - ciclo de cobro a cobro, con ingresos fijos exactos (ej. días 14 y 28);
  - plan del próximo ciclo;
  - suscripciones por plataforma, pagos fijos y préstamos con cuotas.
- ➕ **Registrar en 2 toques**, con favoritas fijas y "Repetir" para los gastos de siempre.
- 🔖 **Guardado:** notas para siempre con texto, fotos y notas de voz, con búsqueda.
- 💾 **Tus datos en tu dispositivo**, con copia de seguridad en un archivo JSON (incluye fotos y audios).

## 🛠️ Comandos

```bash
npm install
npm run dev        # desarrollo
npm run simulador  # iPhone + computadora lado a lado, con datos de ejemplo
npm run dev:movil  # abrirla desde el iPhone en el mismo Wi-Fi
npm test           # pruebas de la lógica
npm run build      # versión para publicar
npm run icons      # regenerar los íconos
```

## 🧪 Simulador (solo en desarrollo)

`npm run simulador` abre `/preview.html`. `npm run build` no lo incluye.

- **Escenarios:** primer uso, quincena tranquila, justa y casi al límite.
- **Simular:** un recordatorio ahora o en 1 minuto, o un cobro sin confirmar.
- **Sincronizado:** lo que hagas en un marco aparece en los demás al instante.
- **Tus datos:** antes del primer escenario guarda lo que tenías, y "Restaurar mis datos" lo devuelve.

## ☁️ Sincronización y avisos con la app cerrada

Usa Supabase (gratis). Los pasos para configurarlo están en
[docs/PASO2-SUPABASE.md](docs/PASO2-SUPABASE.md). El SQL está en `supabase/migrations/` y la
función de avisos en `supabase/functions/send-reminders/`.

Variables de entorno (en `.env` local o en Vercel; `.env` no se sube a git):

| Variable | Qué es |
|---|---|
| `VITE_SUPABASE_URL` | Project URL de Supabase |
| `VITE_SUPABASE_ANON_KEY` | publishable / anon key (pública) |
| `VITE_VAPID_PUBLIC_KEY` | clave pública para los avisos |

## 📚 Más

- Arquitectura y modelo de datos: [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md)
- Logos de plataformas: trazados de [Simple Icons](https://simpleicons.org) (CC0), solo los que se usan.
