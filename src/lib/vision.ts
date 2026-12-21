import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import type { Seen } from './match';

/**
 * Puente al módulo nativo modules/fuzz-vision (Apple Vision). Corre en el teléfono, sin conexión
 * y sin claves. En Android y en la web todavía no existe: devuelve null y la app pide elegir el modelo.
 */
type Native = { analyze(uri: string): Promise<Seen> };

const native = Platform.OS === 'ios' ? requireOptionalNativeModule<Native>('FuzzVision') : null;

export const visionAvailable = !!native;

export async function seePhoto(uri: string): Promise<Seen | null> {
  if (!native) return null;
  try {
    const r = await native.analyze(uri);
    return {
      texts: Array.isArray(r?.texts) ? r.texts.filter((t) => typeof t?.text === 'string') : [],
      labels: Array.isArray(r?.labels) ? r.labels.filter((l) => typeof l?.id === 'string') : [],
    };
  } catch {
    return null;
  }
}
