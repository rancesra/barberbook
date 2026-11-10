-- ============================================================
-- Migración: terminar de cerrar clientes y suscriptores
-- Ejecutar en el SQL Editor de Supabase (proyecto zkqiloidciiqcvaohjum).
-- Es idempotente: se puede correr varias veces sin problema.
--
-- Después de migracion-seguridad.sql, las citas quedaron cerradas, pero con
-- la clave pública todavía se podían leer los 250 clientes (nombre y
-- teléfono) y las suscripciones. La base de datos tenía reglas que no están
-- en el repositorio, o la seguridad por filas apagada en esas tablas.
--
-- No borra datos: solo enciende la seguridad por filas y deja como únicas
-- reglas las del panel (usuarios con sesión). Lo público ya pasa por las
-- rutas /api del servidor, que usan la service role y no dependen de esto.
-- ============================================================

-- 1. Acceso del panel (se vuelve a crear por si acaso, antes de tocar nada más)
DROP POLICY IF EXISTS "auth_all_appointments"  ON appointments;
DROP POLICY IF EXISTS "auth_all_customers"     ON customers;
DROP POLICY IF EXISTS "auth_all_subscriptions" ON subscriptions;

CREATE POLICY "auth_all_appointments"  ON appointments  FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth_all_customers"     ON customers     FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth_all_subscriptions" ON subscriptions FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 2. Seguridad por filas encendida. Si estaba apagada, ninguna regla servía
--    y cualquiera podía leer la tabla completa.
ALTER TABLE appointments  ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers     ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;

-- 3. Quitar cualquier otra regla de estas tres tablas (las que no están en
--    el repositorio y dejaban leer o escribir sin sesión).
DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('appointments', 'customers', 'subscriptions')
      AND policyname NOT IN ('auth_all_appointments', 'auth_all_customers', 'auth_all_subscriptions')
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, p.tablename);
  END LOOP;
END $$;

-- 4. Cómo quedó: debe salir la seguridad encendida y solo las reglas auth_all
SELECT c.relname AS tabla,
       c.relrowsecurity AS seguridad_encendida,
       p.policyname AS regla,
       p.roles AS para
FROM pg_class c
LEFT JOIN pg_policies p ON p.schemaname = 'public' AND p.tablename = c.relname
WHERE c.relnamespace = 'public'::regnamespace
  AND c.relname IN ('appointments', 'customers', 'subscriptions')
ORDER BY 1, 3;
