-- Fianza · Cron que manda los recordatorios cada minuto (llama a la función send-reminders).
-- Antes de correr esto:
--   1. Database → Extensions: activar "pg_cron" y "pg_net".
--   2. Guardar dos secretos en el Vault (SQL Editor, una sola vez, con tus valores):
--        select vault.create_secret('https://TU-PROYECTO.supabase.co', 'project_url');
--        select vault.create_secret('EL-MISMO-CRON_SECRET-DE-LA-FUNCION', 'cron_secret');
--   Así ninguna clave queda escrita en este archivo ni en el repositorio.

-- Si ya existía, se reemplaza.
select cron.unschedule(jobid) from cron.job where jobname = 'fianza-send-reminders';

select cron.schedule(
  'fianza-send-reminders',
  '* * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $$
);

-- Para revisar que corre (últimas 10 ejecuciones):
--   select status, return_message, start_time from cron.job_run_details
--   where jobid = (select jobid from cron.job where jobname = 'fianza-send-reminders')
--   order by start_time desc limit 10;
