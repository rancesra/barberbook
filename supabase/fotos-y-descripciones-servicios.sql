-- ============================================================
-- Fotos y descripciones de los servicios
-- Correr en el SQL Editor de Supabase (proyecto zkqiloidciiqcvaohjum)
-- DESPUÉS de que Vercel termine de desplegar: las fotos viven en
-- /servicios/ del sitio. Es idempotente: se puede correr varias veces.
--
-- Solo pone foto o descripción si el servicio todavía no tiene, para no
-- pisar lo que Andrés haya puesto desde el panel (Servicios → editar).
-- No toca precios ni duraciones.
--
-- Fotos de Unsplash (licencia libre, uso comercial permitido), recortadas a
-- 400×400 y con un tono cálido dorado parejo:
--   corte.webp             — Salah Regouane  https://unsplash.com/photos/MRCdF3qUbp0
--   barba.webp             — Mr Shave        https://unsplash.com/photos/4k60yfGy7fU
--   corte-rasurado.webp    — Alex Mihai C    https://unsplash.com/photos/FWgYghZrVqU
--   corte-barba.webp       — Allef Vinicius  https://unsplash.com/photos/IvQeAVeJULw
--   corte-cejas.webp       — John Rodriguez  https://unsplash.com/photos/g4lupAofR9c
--   corte-barba-cejas.webp — Ace Maxwell     https://unsplash.com/photos/alPVAV3zMMI
-- ============================================================

-- Columna para la foto (si ya existe, no hace nada)
ALTER TABLE services ADD COLUMN IF NOT EXISTS image_url TEXT;

-- Fotos
UPDATE services AS s
SET image_url = f.image_url
FROM (VALUES
  ('corte',                     '/servicios/corte.webp'),
  ('barba',                     '/servicios/barba.webp'),
  ('corte + rasurado de barba', '/servicios/corte-rasurado.webp'),
  ('corte + barba',             '/servicios/corte-barba.webp'),
  ('corte + cejas',             '/servicios/corte-cejas.webp'),
  ('corte + barba + cejas',     '/servicios/corte-barba-cejas.webp')
) AS f(nombre, image_url)
WHERE lower(trim(s.name)) = f.nombre
  AND s.image_url IS NULL;

-- Descripciones
UPDATE services AS s
SET description = d.descripcion
FROM (VALUES
  ('corte',                     'Corte a tu medida: degradado, clásico o a tijera, con acabado limpio y perfilado.'),
  ('barba',                     'Arreglo y perfilado de barba para que quede pareja, definida y con buena forma.'),
  ('corte + rasurado de barba', 'Tu corte más un rasurado de barba al ras, con acabado limpio.'),
  ('corte + barba',             'Corte completo más arreglo y perfilado de barba, para salir renovado.'),
  ('corte + cejas',             'Corte a tu estilo más arreglo de cejas, para un rostro más definido.'),
  ('corte + barba + cejas',     'El servicio completo: corte, barba y cejas, cuidando cada detalle.')
) AS d(nombre, descripcion)
WHERE lower(trim(s.name)) = d.nombre
  AND (s.description IS NULL OR trim(s.description) = '');

-- Cómo quedó
SELECT name, image_url, description FROM services ORDER BY sort_order;
