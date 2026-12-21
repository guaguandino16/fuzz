import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthButtons } from '../components/AuthButtons';
import { GlassCards } from '../components/GlassCards';
import { ShaderBackdrop } from '../components/ShaderBackdrop';
import { IconButton, PressableScale, T } from '../components/ui';
import { dropAfterLogin, runAfterLogin } from '../lib/auth';
import { colors, ease, fonts, themed } from '../lib/theme';

const enter = (delay: number) => FadeInDown.delay(delay).duration(900).easing(ease.out);

export default function Login() {
  const insets = useSafeAreaInsets();
  const { reason } = useLocalSearchParams<{ reason?: string }>();

  const done = () => {
    router.back();
    runAfterLogin();
  };

  const close = () => {
    dropAfterLogin();
    router.back();
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
      <ShaderBackdrop amp={0.3} source={[0.5, 0.62]} />

      <View style={styles.top}>
        <IconButton icon="close" onPress={close} accessibilityLabel="Cerrar" />
      </View>

      <View style={{ flex: 1, justifyContent: 'center' }}>
        <GlassCards />
      </View>

      <Animated.View entering={enter(100)} style={{ gap: 10, marginBottom: 24 }}>
        <T style={styles.headline}>¡Hola!</T>
        <T style={[styles.headline, { color: colors.accentText }]}>Te damos la bienvenida.</T>
        <T v="body" color={colors.textDim} style={{ marginTop: 6 }}>
          Entra {reason ?? 'para publicar, ofertar y chatear'}. Tu cuenta guarda tus instrumentos, tu saldo de canje y tus conversaciones.
        </T>
      </Animated.View>

      <Animated.View entering={enter(200)} style={{ gap: 12 }}>
        <AuthButtons onDone={done} />

        <PressableScale onPress={close} hapticOnPress="light">
          <T v="bodyStrong" color={colors.textDim} style={{ textAlign: 'center', paddingVertical: 10 }}>
            Ahora no
          </T>
        </PressableScale>

        <T v="caption" color={colors.muted} style={{ textAlign: 'center', lineHeight: 18 }}>
          Al continuar aceptas los{' '}
          <T v="caption" color={colors.text} style={{ textDecorationLine: 'underline' }} onPress={() => router.push('/legal')}>
            Términos y la Política de privacidad
          </T>
          .
        </T>
      </Animated.View>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 22 },
  top: { flexDirection: 'row', justifyContent: 'flex-end', zIndex: 2 },
  headline: { fontFamily: fonts.light, fontSize: 42, lineHeight: 46, letterSpacing: -1.8, color: colors.text },
}));
