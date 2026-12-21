import { router } from 'expo-router';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton, T } from '../components/ui';
import { colors, fonts, themed } from '../lib/theme';

import { SUPPORT_EMAIL } from '../lib/config';

const SECTIONS: { title: string; body: string }[] = [
  {
    title: 'Qué datos usamos',
    body: 'Tu nombre y mail (los da Apple o Google al entrar), las fotos y datos de los instrumentos que publicas, tus mensajes y ofertas. No usamos publicidad ni rastreo entre apps.',
  },
  {
    title: 'Fotos y reconocimiento',
    body: 'En iPhone el escáner reconoce la marca y el modelo dentro del teléfono: la foto no se envía a ningún lado. Donde eso no es posible, te preguntamos antes de enviarla a nuestro servidor solo para reconocerla, y siempre puedes elegir el modelo a mano.',
  },
  {
    title: 'Cámara y galería',
    body: 'La cámara se usa solo para escanear o fotografiar tu instrumento, y la galería solo para elegir las fotos que publicas. Las dos se piden en el momento en que las necesitas.',
  },
  {
    title: 'Pagos',
    body: 'FUZZ no cobra ni retiene pagos. El pago y la entrega los coordinas con la otra persona por el chat. Te recomendamos verse en un lugar público y probar el instrumento antes.',
  },
  {
    title: 'Tasaciones',
    body: 'Los valores son estimaciones con precios de referencia del mercado y la cotización del dólar que usa la app. No son una oferta de compra ni asesoramiento financiero.',
  },
  {
    title: 'Contenido y conducta',
    body: 'No se permiten publicaciones falsas, robadas, ofensivas ni estafas. Puedes denunciar una publicación o bloquear a un usuario desde el menú ··· y lo revisamos en menos de 24 horas.',
  },
  {
    title: 'Borrar tu cuenta',
    body: 'Desde Perfil → Eliminar cuenta. Se borran tu perfil, publicaciones, mensajes y ofertas.',
  },
];

export default function Legal() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <IconButton icon="chevron-left" onPress={() => router.back()} />
        <T v="label" color={colors.muted}>
          Legales
        </T>
        <View style={{ width: 44 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 22, paddingBottom: insets.bottom + 40, gap: 26 }}>
        <T style={styles.title}>Privacidad y términos</T>
        {SECTIONS.map((s, i) => (
          <View key={s.title} style={{ gap: 8 }}>
            <T v="label" color={colors.accentText}>
              {String(i + 1).padStart(2, '0')} · {s.title}
            </T>
            <T v="body" color={colors.textDim} style={{ lineHeight: 23 }}>
              {s.body}
            </T>
          </View>
        ))}
        <View style={styles.contact}>
          <T v="bodyStrong">¿Dudas o un problema?</T>
          <T v="body" color={colors.accentText} onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} style={{ textDecorationLine: 'underline' }}>
            {SUPPORT_EMAIL}
          </T>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 6 },
  title: { fontFamily: fonts.light, fontSize: 40, lineHeight: 47, letterSpacing: -1.6 },
  contact: { gap: 6, padding: 18, borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card },
}));
