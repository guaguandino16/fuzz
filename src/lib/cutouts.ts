/**
 * Fotos de producto recortadas (PNG con fondo transparente) que vienen dentro de la app.
 * Se muestran flotando sobre el degradado de la categoría.
 *
 * Para sumar una: guarda el PNG en assets/instruments/<clave>.png y agrégalo abajo.
 * La clave sale de marca + modelo (ver cutoutKey), p. ej. "korg-volca-keys".
 */
export const CUTOUTS: Record<string, number> = {};

export const cutoutKey = (brand: string, model: string) =>
  `${brand} ${model}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export const cutoutFor = (key?: string) => (key ? CUTOUTS[key] : undefined);
