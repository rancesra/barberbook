-- ============================================================
-- Migración: días libres, horas bloqueadas y agenda de más días
-- Ejecutar en el SQL Editor de Supabase (proyecto zkqiloidciiqcvaohjum).
-- Se puede correr varias veces sin problema. No borra datos.
-- ============================================================

-- 1. Bloquear solo unas horas de un día.
--    Sin horas = el día completo (así quedan los bloqueos de antes).
ALTER TABLE blocked_dates ADD COLUMN IF NOT EXISTS start_time TIME;
ALTER TABLE blocked_dates ADD COLUMN IF NOT EXISTS end_time   TIME;

ALTER TABLE blocked_dates DROP CONSTRAINT IF EXISTS blocked_dates_horas_validas;
ALTER TABLE blocked_dates ADD CONSTRAINT blocked_dates_horas_validas CHECK (
  (start_time IS NULL AND end_time IS NULL)
  OR (start_time IS NOT NULL AND end_time IS NOT NULL AND start_time < end_time)
);

-- 2. Cuántos días adelante pueden agendar los clientes (antes eran 7 fijos).
--    Andrés lo cambia en el panel: Horarios → Agenda abierta.
ALTER TABLE barbershops ADD COLUMN IF NOT EXISTS booking_days_ahead INTEGER NOT NULL DEFAULT 7;

ALTER TABLE barbershops DROP CONSTRAINT IF EXISTS barbershops_dias_agenda;
ALTER TABLE barbershops ADD CONSTRAINT barbershops_dias_agenda CHECK (booking_days_ahead BETWEEN 1 AND 90);

-- 3. Lo que pidió Andrés: abrir todo diciembre (30 días desde hoy).
--    Solo si sigue en 7, para no pisar lo que él escoja después en el panel.
UPDATE barbershops SET booking_days_ahead = 30 WHERE booking_days_ahead = 7;

-- 4. Cómo quedó: debe salir dias_agenda = 30 y columnas_nuevas = 2
SELECT
  (SELECT booking_days_ahead FROM barbershops LIMIT 1) AS dias_agenda,
  (SELECT count(*) FROM information_schema.columns
    WHERE table_name = 'blocked_dates' AND column_name IN ('start_time', 'end_time')) AS columnas_nuevas;
