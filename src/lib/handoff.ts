/** Pasa la foto del escáner al formulario de publicación sin meterla en la URL. */
let pending: string | null = null;
export const setPendingPhoto = (uri: string | null) => {
  pending = uri;
};
export const takePendingPhoto = () => {
  const p = pending;
  pending = null;
  return p;
};

/** El análisis de IA del escáner, para no repetirlo al publicar. */
let pendingAnalysis: import('./types').AiAnalysis | null = null;
export const setPendingAnalysis = (a: import('./types').AiAnalysis | null) => {
  pendingAnalysis = a;
};
export const takePendingAnalysis = () => {
  const a = pendingAnalysis;
  pendingAnalysis = null;
  return a;
};
