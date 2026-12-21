import { BlurView } from 'expo-blur';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Money, T } from './ui';
import { FuzzLogo } from './FuzzMark';
import { listingTitle, useCredit, useStore } from '../lib/store';
import { ME } from '../lib/seed';
import { colors, ease, getScheme, themed, veil } from '../lib/theme';

/**
 * Dos tarjetas de vidrio inclinadas sobre el degradé: tu saldo de canje y un instrumento que te
 * alcanza. Muestran de un vistazo de qué se trata FUZZ antes de entrar.
 */
export function GlassCards({ name }: { name?: string }) {
  const { width } = useWindowDimensions();
  const credit = useCredit();
  const listings = useStore((s) => s.listings);
  const pick = listings.find((l) => l.ownerId !== ME && l.status === 'activo' && l.photos.length > 0 && l.category === 'guitarra') ?? listings[0];
  const w = Math.min(250, width * 0.62);
  const tint = getScheme() === 'light' ? 'light' : 'dark';
  return (
    <View style={{ height: w * 1.15, alignItems: 'center', justifyContent: 'center' }} pointerEvents="none">
      <Animated.View entering={FadeIn.delay(250).duration(1100).easing(ease.out)} style={[styles.card, { width: w, height: w * 0.62, transform: [{ translateX: w * 0.14 }, { translateY: -w * 0.24 }, { rotate: '-24deg' }] }]}>
        <BlurView intensity={28} tint={tint} style={StyleSheet.absoluteFill} />
        <FuzzLogo height={18} />
        <View>
          <T v="caption" color={colors.textDim} numberOfLines={1}>
            {pick ? listingTitle(pick) : 'Instrumento'}
          </T>
          {pick && <Money value={pick.price} size={20} />}
        </View>
      </Animated.View>
      <Animated.View entering={FadeIn.duration(1100).easing(ease.out)} style={[styles.card, { width: w, height: w * 0.62, transform: [{ translateX: -w * 0.12 }, { translateY: w * 0.14 }, { rotate: '-24deg' }] }]}>
        <BlurView intensity={36} tint={tint} style={StyleSheet.absoluteFill} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <FuzzLogo height={18} />
          <T v="caption" color={colors.textDim} numberOfLines={1}>
            {name ? name : 'Saldo de canje'}
          </T>
        </View>
        <View>
          <T v="caption" color={colors.textDim}>
            Saldo de canje
          </T>
          <Money value={credit.available || 2_740_000} size={24} />
          <T v="caption" color={colors.accentText}>
            {credit.count || 3} instrumentos para canjear
          </T>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  card: {
    position: 'absolute',
    borderRadius: 22,
    padding: 16,
    overflow: 'hidden',
    justifyContent: 'space-between',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: veil(0.28),
    backgroundColor: veil(0.06),
  },
}));
