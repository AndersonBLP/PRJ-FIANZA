// Fianza · envía los recordatorios con la app cerrada (Web Push).
// Lo llama un Cron de Supabase cada minuto. Busca las notas que llegaron a su hora,
// manda el aviso a cada dispositivo del dueño y anota que ya se mandó.
//
// Secretos que necesita (Edge Functions → Secrets):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:tu@correo), CRON_SECRET
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY ya vienen puestos por Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const CRON_SECRET = Deno.env.get('CRON_SECRET') ?? ''
const TIME_ZONE = Deno.env.get('APP_TIME_ZONE') ?? 'America/Santo_Domingo'

webpush.setVapidDetails(
  Deno.env.get('VAPID_SUBJECT') ?? 'mailto:fianza@example.com',
  Deno.env.get('VAPID_PUBLIC_KEY') ?? '',
  Deno.env.get('VAPID_PRIVATE_KEY') ?? '',
)

// Los mismos mensajes suaves que usa la app (src/lib/notes.js).
const OPENERS_TODAY = ['Hola, solo te recuerdo suavemente que hoy toca:', 'Con calma, hoy te toca:']
const OPENERS_ANY = ['Un pequeño recordatorio, sin prisa:', 'Cuando puedas, no quería que se te pasara:', 'Un toquecito amable:']

function hashString(text: string) {
  let hash = 0
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0
  return hash
}

const dayKey = (date: Date) => date.toLocaleDateString('en-CA', { timeZone: TIME_ZONE })

function gentleMessage(noteId: string, text: string, dueAt: Date) {
  const pool = dayKey(dueAt) === dayKey(new Date()) ? OPENERS_TODAY : OPENERS_ANY
  return { title: 'Un recordatorio amable', body: `${pool[hashString(noteId) % pool.length]} ${text}` }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

type Reminder = { user_id: string; note_id: string; due_at: string; text: string }
type Subscription = { id: string; endpoint: string; p256dh: string; auth: string }

Deno.serve(async (req) => {
  // Solo el Cron (que manda este encabezado) puede ejecutarla.
  if (!CRON_SECRET || req.headers.get('x-cron-secret') !== CRON_SECRET) {
    return json({ error: 'No autorizado' }, 401)
  }

  const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } })
  const { data: due, error } = await db.rpc('due_reminders', { window_minutes: 120 })
  if (error) return json({ error: error.message }, 500)

  const reminders = (due ?? []) as Reminder[]
  const subscriptionsByUser = new Map<string, Subscription[]>()
  let sent = 0
  let removed = 0
  let failed = 0

  for (const reminder of reminders) {
    // Se anota primero: si dos ejecuciones se cruzan, solo una manda el aviso.
    const { error: logError } = await db
      .from('push_log')
      .insert({ user_id: reminder.user_id, note_id: reminder.note_id, due_at: reminder.due_at })
    if (logError) continue

    if (!subscriptionsByUser.has(reminder.user_id)) {
      const { data } = await db.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', reminder.user_id)
      subscriptionsByUser.set(reminder.user_id, (data ?? []) as Subscription[])
    }

    const message = gentleMessage(reminder.note_id, reminder.text ?? '', new Date(reminder.due_at))
    const payload = JSON.stringify({ ...message, tag: reminder.note_id, url: '/' })

    for (const sub of subscriptionsByUser.get(reminder.user_id) ?? []) {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload,
          { TTL: 3600, urgency: 'high' },
        )
        sent += 1
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode
        // 404/410: el dispositivo ya no acepta avisos (se desinstaló o se quitó el permiso).
        if (status === 404 || status === 410) {
          await db.from('push_subscriptions').delete().eq('id', sub.id)
          removed += 1
        } else {
          failed += 1
          console.error('No se pudo enviar el aviso', status, (err as Error).message)
        }
      }
    }
  }

  return json({ due: reminders.length, sent, removed, failed })
})
