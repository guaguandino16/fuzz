/**
 * Links que escriben los usuarios (perfil): solo https y con un dominio real. Así un link no puede
 * abrir otra app, un esquema raro ni una página sin cifrar.
 */
export function safeLink(raw: string): string | null {
  const s = raw.trim().replace(/^http:\/\//i, 'https://');
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`;
  if (!/^https:\/\//i.test(withScheme)) return null;
  const host = withScheme.slice(8).split(/[/?#]/)[0].toLowerCase();
  if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(host) || host.includes('@')) return null;
  return withScheme.length <= 200 ? withScheme : null;
}

/** Lo que se muestra: dominio y ruta, sin el https://. */
export const linkLabel = (url: string) => url.replace(/^https:\/\//i, '').replace(/\/$/, '');
