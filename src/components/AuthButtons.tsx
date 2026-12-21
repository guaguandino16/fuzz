import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as AppleAuthentication from 'expo-apple-authentication';
import Constants from 'expo-constants';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { GOOGLE_IDS, useAuth } from '../lib/auth';
import { colors, fonts, radius, themed, veil } from '../lib/theme';
import { haptic, PressableScale, T } from './ui';
import { WaveLoader } from './FuzzMark';

WebBrowser.maybeCompleteAuthSession();

/** Build de prueba con un equipo personal de Apple (ver app.config.ts): sin Apple Sign In, entra con cuenta demo. */
const testBuild = Constants.expoConfig?.extra?.appleSignIn === false;
const demoAllowed = __DEV__ || testBuild;

const googleConfigured =
  Platform.OS === 'ios' ? !!GOOGLE_IDS.iosClientId : Platform.OS === 'android' ? !!GOOGLE_IDS.androidClientId : !!GOOGLE_IDS.webClientId;

/** Botones "Continuar con Apple / Google". Se usan en el login y en el último paso de la bienvenida. */
export function AuthButtons({ onDone }: { onDone: () => void }) {
  const signIn = useAuth((s) => s.signIn);
  const [appleOk, setAppleOk] = useState(false);
  const [busy, setBusy] = useState<null | 'apple' | 'google'>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (testBuild) return;
    AppleAuthentication.isAvailableAsync().then(setAppleOk).catch(() => setAppleOk(false));
  }, []);

  const finish = () => {
    haptic.success();
    onDone();
  };

  const apple = async () => {
    setError(null);
    if (!appleOk) {
      // Fuera de iOS nativo (web, Expo Go en Android) no existe el diálogo de Apple: entra una cuenta demo.
      if (demoAllowed) {
        signIn({ provider: 'apple', id: 'demo-apple', name: 'Cuenta demo' });
        return finish();
      }
      return setError('Iniciar sesión con Apple está disponible en iPhone y iPad.');
    }
    try {
      setBusy('apple');
      const cred = await AppleAuthentication.signInAsync({
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      });
      const name = [cred.fullName?.givenName, cred.fullName?.familyName].filter(Boolean).join(' ');
      // El identityToken se verifica en el backend antes de crear la cuenta real.
      signIn({ provider: 'apple', id: cred.user, name: name || 'Músico FUZZ', email: cred.email ?? undefined, token: cred.identityToken ?? undefined });
      finish();
    } catch (e: unknown) {
      const code = (e as { code?: string })?.code;
      if (code !== 'ERR_REQUEST_CANCELED') setError('No pudimos conectar con Apple. Prueba de nuevo.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      {Platform.OS === 'ios' && appleOk ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
          cornerRadius={28}
          style={{ height: 56, width: '100%' }}
          onPress={apple}
        />
      ) : Platform.OS !== 'android' ? (
        <AuthButton label="Continuar con Apple" icon="apple" light loading={busy === 'apple'} onPress={apple} />
      ) : null}

      {googleConfigured ? (
        <GoogleButton busy={busy === 'google'} setBusy={(b) => setBusy(b ? 'google' : null)} onError={setError} onDone={finish} />
      ) : (
        <AuthButton
          label="Continuar con Google"
          icon="google"
          onPress={() => {
            if (demoAllowed) {
              signIn({ provider: 'google', id: 'demo-google', name: 'Cuenta demo' });
              return finish();
            }
            setError('El acceso con Google todavía no está configurado.');
          }}
        />
      )}

      {error && (
        <T v="small" color={colors.pass} style={{ textAlign: 'center' }}>
          {error}
        </T>
      )}
    </View>
  );
}

/** Se monta solo si hay client ID: el hook de Google lo exige para la plataforma. */
function GoogleButton({
  busy,
  setBusy,
  onError,
  onDone,
}: {
  busy: boolean;
  setBusy: (b: boolean) => void;
  onError: (e: string | null) => void;
  onDone: () => void;
}) {
  const signIn = useAuth((s) => s.signIn);
  const [request, response, promptAsync] = Google.useAuthRequest({
    iosClientId: GOOGLE_IDS.iosClientId,
    androidClientId: GOOGLE_IDS.androidClientId,
    webClientId: GOOGLE_IDS.webClientId,
    scopes: ['openid', 'profile', 'email'],
  });

  useEffect(() => {
    if (!response) return;
    if (response.type !== 'success') {
      setBusy(false);
      if (response.type === 'error') onError('No pudimos conectar con Google. Prueba de nuevo.');
      return;
    }
    const token = response.authentication?.accessToken;
    if (!token) return setBusy(false);
    fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((u: { sub: string; name?: string; email?: string }) => {
        signIn({ provider: 'google', id: u.sub, name: u.name || 'Músico FUZZ', email: u.email, token });
        onDone();
      })
      .catch(() => onError('No pudimos leer tu cuenta de Google.'))
      .finally(() => setBusy(false));
  }, [response, signIn, onDone, onError, setBusy]);

  return (
    <AuthButton
      label="Continuar con Google"
      icon="google"
      loading={busy}
      disabled={!request}
      onPress={() => {
        onError(null);
        setBusy(true);
        promptAsync();
      }}
    />
  );
}

function AuthButton({
  label,
  icon,
  light,
  loading,
  disabled,
  onPress,
}: {
  label: string;
  icon: 'apple' | 'google';
  light?: boolean;
  loading?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const fg = light ? '#000' : colors.text;
  return (
    <PressableScale onPress={onPress} disabled={disabled || loading} hapticOnPress="medium" scaleTo={0.97}>
      <View style={[styles.auth, light ? { backgroundColor: '#fff' } : { backgroundColor: veil(0.06), borderColor: colors.lineHi, borderWidth: 1 }]}>
        {loading ? (
          <WaveLoader color={fg} />
        ) : (
          <>
            <MaterialCommunityIcons name={icon} size={21} color={fg} />
            <T v="bodyStrong" color={fg} style={{ fontFamily: fonts.bodySemi, fontSize: 17 }}>
              {label}
            </T>
          </>
        )}
      </View>
    </PressableScale>
  );
}

const styles = themed(() => StyleSheet.create({
  auth: {
    height: 56,
    borderRadius: radius.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
}));
