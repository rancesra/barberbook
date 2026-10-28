-- ============================================================
-- Migración: cerrar la lectura pública de citas, clientes y suscriptores
-- Ejecutar en el SQL Editor de Supabase. Es idempotente: se puede correr
-- varias veces sin problema.
--
-- ORDEN:
--   1. Subir el código (la página "Mi suscripción" ya consulta por el
--      servidor en vez de leer la tabla desde el navegador).
--   2. En Supabase → Authentication: apagar "Allow new users to sign up" y
--      el proveedor Google. Esta migración le da acceso completo a cualquier
--      usuario con sesión; con el registro abierto, cualquiera podría crearse
--      una cuenta y tenerlo.
--   3. Correr este archivo.
-- ============================================================

-- 1. Acceso del panel (usuarios con sesión) antes de cerrar el público
DROP POLICY IF EXISTS "auth_all_appointments"  ON appointments;
DROP POLICY IF EXISTS "auth_all_customers"     ON customers;
DROP POLICY IF EXISTS "auth_all_subscriptions" ON subscriptions;

CREATE POLICY "auth_all_appointments"  ON appointments  FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth_all_customers"     ON customers     FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth_all_subscriptions" ON subscriptions FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 2. Suscriptores: cualquiera con la anon key podía descargar nombre, correo
--    y teléfono de todos. "Mi suscripción" ahora pasa por /api/subscription.
DROP POLICY IF EXISTS "public_read_own_subscription" ON subscriptions;

-- 3. Citas: cualquiera podía leerlas todas, con su código de cancelación.
--    La disponibilidad se calcula en /api/availability (service role).
DROP POLICY IF EXISTS "public_read_appointments" ON appointments;

-- 4. Crear citas y clientes saltándose las validaciones de horario.
--    Toda reserva pasa por /api/appointments (service role).
DROP POLICY IF EXISTS "public_insert_appointments" ON appointments;
DROP POLICY IF EXISTS "public_insert_customers"    ON customers;
