import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type Provider = 'apple' | 'google';

export type Session = {
  provider: Provider;
  /** Identificador estable del proveedor (sub de Apple o de Google). */
  id: string;
  name: string;
  email?: string;
  /** Token para verificar en el backend (identityToken de Apple / accessToken de Google). */
  token?: string;
  at: number;
};

type AuthState = {
  session: Session | null;
  signIn: (s: Omit<Session, 'at'>) => void;
  signOut: () => void;
};

export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      session: null,
      signIn: (s) => set({ session: { ...s, at: Date.now() } }),
      signOut: () => set({ session: null }),
    }),
    {
      name: 'fuzz-auth',
      storage: createJSONStorage(() => AsyncStorage),
      // El token del proveedor solo sirve para verificar el login en el momento: no se guarda en el
      // teléfono (AsyncStorage no está cifrado). El backend tiene que emitir su propia sesión.
      partialize: (s) => ({ session: s.session ? { ...s.session, token: undefined } : null }),
    },
  ),
);

/** IDs de cliente OAuth de Google: se cargan por variables de entorno (ver README). */
export const GOOGLE_IDS = {
  iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
  androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
  webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
};

/**
 * Explorar no pide cuenta. Publicar, ofertar y chatear sí: si no hay sesión,
 * abre el login y vuelve a la acción después de entrar.
 */
export function requireAuth(then: () => void, reason = 'para seguir') {
  if (useAuth.getState().session) return then();
  pendingAfterLogin = then;
  router.push({ pathname: '/login', params: { reason } });
}

let pendingAfterLogin: (() => void) | null = null;
export const runAfterLogin = () => {
  const fn = pendingAfterLogin;
  pendingAfterLogin = null;
  if (fn) setTimeout(fn, 350);
};
export const dropAfterLogin = () => {
  pendingAfterLogin = null;
};
