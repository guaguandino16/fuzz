import { Image } from 'expo-image';
import { router } from 'expo-router';
import { FlatList, Linking, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton, PressableScale, T } from '../components/ui';
import { CREDITS, STOCK } from '../lib/photos';
import { colors, themed } from '../lib/theme';

const ROWS = Object.entries(CREDITS);

export default function Credits() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <IconButton icon="chevron-left" onPress={() => router.back()} />
        <T v="label" color={colors.muted}>
          Créditos de fotos
        </T>
        <View style={{ width: 44 }} />
      </View>
      <FlatList
        data={ROWS}
        keyExtractor={([k]) => k}
        contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 40, gap: 10 }}
        ListHeaderComponent={
          <T v="small" color={colors.textDim} style={{ marginBottom: 10, lineHeight: 19 }}>
            Las fotos de los instrumentos de muestra tienen licencia Creative Commons. Toca una para ver la original.
          </T>
        }
        renderItem={({ item: [k, c] }) => (
          <PressableScale onPress={() => c.source && Linking.openURL(c.source)} scaleTo={0.98}>
            <View style={styles.row}>
              <Image source={STOCK[k]} style={styles.thumb} contentFit="cover" />
              <View style={{ flex: 1, gap: 2 }}>
                <T v="bodyStrong" numberOfLines={1}>
                  {c.title}
                </T>
                <T v="caption" color={colors.muted} numberOfLines={1}>
                  {c.creator} · {c.license}
                </T>
              </View>
            </View>
          </PressableScale>
        )}
      />
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  thumb: { width: 52, height: 52, borderRadius: 12, backgroundColor: colors.cardHi },
}));
