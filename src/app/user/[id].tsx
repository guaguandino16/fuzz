import { linkLabel, safeLink } from '../../lib/links';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Linking, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ListingTile, ModerationMenu, Segmented } from '../../components/blocks';
import { Avatar, Button, IconButton, PressableScale, T, Tag } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { categoryMeta } from '../../lib/catalog';
import { timeAgo } from '../../lib/format';
import { ME, memberSinceOf, SEED_REVIEWS } from '../../lib/seed';
import { displayName, useCredit, useCurrency, useHidden, useStore, useUser } from '../../lib/store';
import { colors, ease, fonts, radius, themed, veil } from '../../lib/theme';
import type { Review, User } from '../../lib/types';

export default function UserProfile() {
  useCurrency();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const user = useUser(id ?? '');
  const session = useAuth((s) => s.session);
  const listings = useStore((s) => s.listings);
  const users = useStore((s) => s.users);
  const blocked = useStore((s) => s.blocked);
  const unblock = useStore((s) => s.unblockUser);
  const hidden = useHidden();
  const credit = useCredit();
  const [tab, setTab] = useState<'publicaciones' | 'resenas'>('publicaciones');

  const mine = id === ME;
  const theirs = useMemo(
    () =>
      listings
        .filter((l) => l.ownerId === id && (l.status === 'activo' || l.status === 'reservado') && (mine || !hidden(l)))
        .sort((a, b) => b.createdAt - a.createdAt),
    [listings, id, mine, hidden],
  );
  const reviews = useMemo(() => SEED_REVIEWS.filter((r) => r.userId === id).sort((a, b) => b.at - a.at), [id]);

  if (!user) {
    return (
      <View style={[styles.screen, { alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 }]}>
        <T v="h2">Este perfil ya no existe</T>
        <Button title="Volver" kind="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  const name = displayName(user, session?.name);
  const isBlocked = blocked.includes(user.id);
  const since = new Date(user.memberSince ?? memberSinceOf(user.id));
  const sinceText = since.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
  // La calificación es la del usuario (histórica); las reseñas de abajo son las más recientes.
  const avg = user.rating;
  const tileW = (width - 40 - 12) / 2;

  return (
    <View style={styles.screen}>
      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <IconButton icon="chevron-left" onPress={() => router.back()} accessibilityLabel="Volver" />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {mine ? (
            <IconButton icon="pencil-outline" onPress={() => router.push('/profile-edit')} accessibilityLabel="Editar perfil" />
          ) : (
            <ModerationMenu userId={user.id} userName={user.name} bg={veil(0.07)} color={colors.text} />
          )}
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 40, gap: 22 }} showsVerticalScrollIndicator={false}>
        <Animated.View entering={FadeInDown.duration(700).easing(ease.out)} style={{ alignItems: 'center', gap: 12 }}>
          <Avatar name={name} color={user.avatar} size={104} verified={user.verified && (!mine || !!session)} photo={user.photo} />
          <View style={{ alignItems: 'center', gap: 2 }}>
            <T v="h1" style={{ textAlign: 'center' }}>
              {name}
            </T>
            {user.handle !== '@tu' && (
              <T v="small" color={colors.muted}>
                {user.handle}
              </T>
            )}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 }}>
            {user.verified && <Tag label="Identidad verificada" icon="check-decagram" color={colors.accentText} />}
            {!!user.city && <Tag label={user.city} icon="map-marker-outline" />}
            <Tag label={`En FUZZ desde ${sinceText}`} icon="calendar-blank-outline" />
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(80).duration(700).easing(ease.out)} style={styles.stats}>
          <Stat value={`★ ${avg.toFixed(1)}`} label={`${reviews.length} ${reviews.length === 1 ? 'reseña' : 'reseñas'}`} />
          <View style={styles.statRule} />
          <Stat value={String(user.trades)} label="canjes y ventas" />
          <View style={styles.statRule} />
          <Stat value={user.responseMins < 60 ? `${user.responseMins} min` : `${Math.round(user.responseMins / 60)} h`} label="responde en" />
        </Animated.View>

        {(!!user.bio || !!user.plays?.length || !!user.links?.length) && (
          <Animated.View entering={FadeInDown.delay(140).duration(700).easing(ease.out)} style={{ gap: 12 }}>
            {!!user.bio && (
              <T v="body" color={colors.textDim}>
                {user.bio}
              </T>
            )}
            {!!user.plays?.length && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {user.plays.map((c) => (
                  <Tag key={c} label={categoryMeta(c).label} icon={categoryMeta(c).glyph as never} />
                ))}
              </View>
            )}
            {(user.links ?? []).map(safeLink).filter((l): l is string => !!l).map((l) => (
              <PressableScale key={l} onPress={() => Linking.openURL(l)} hapticOnPress="light" accessibilityRole="link">
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <MaterialCommunityIcons name="link-variant" size={16} color={colors.accentText} />
                  <T v="small" color={colors.accentText} numberOfLines={1}>
                    {linkLabel(l)}
                  </T>
                </View>
              </PressableScale>
            ))}
          </Animated.View>
        )}

        {mine && (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Button title="Editar perfil" icon="pencil-outline" kind="secondary" size="sm" onPress={() => router.push('/profile-edit')} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="Publicar" icon="plus" size="sm" onPress={() => router.push('/sell')} />
            </View>
          </View>
        )}

        {isBlocked && (
          <View style={styles.notice}>
            <MaterialCommunityIcons name="account-cancel-outline" size={18} color={colors.pass} />
            <T v="small" color={colors.textDim} style={{ flex: 1 }}>
              Bloqueaste a esta persona: no ves sus publicaciones ni sus mensajes.
            </T>
            <PressableScale onPress={() => unblock(user.id)} hapticOnPress="light">
              <T v="label" color={colors.accentText}>
                Desbloquear
              </T>
            </PressableScale>
          </View>
        )}

        <Segmented
          options={[
            { key: 'publicaciones' as const, label: 'Publicaciones', count: theirs.length },
            { key: 'resenas' as const, label: 'Reseñas', count: reviews.length },
          ]}
          value={tab}
          onChange={setTab}
        />

        {tab === 'publicaciones' ? (
          theirs.length && !isBlocked ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {theirs.map((l, i) => (
                <ListingTile
                  key={l.id}
                  item={l}
                  credit={credit.available}
                  width={tileW}
                  index={i}
                  onPress={() => router.push({ pathname: '/listing/[id]', params: { id: l.id } })}
                />
              ))}
            </View>
          ) : (
            <Empty icon="guitar-electric" text={mine ? 'Todavía no publicaste nada.' : 'No tiene publicaciones activas.'} />
          )
        ) : reviews.length ? (
          <View style={{ gap: 10 }}>
            {reviews.map((r, i) => (
              <ReviewCard key={r.id} r={r} author={users.find((u) => u.id === r.fromId)} delay={i * 40} />
            ))}
          </View>
        ) : (
          <Empty icon="star-outline" text="Todavía no tiene reseñas." />
        )}
      </ScrollView>
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <T style={{ fontFamily: fonts.bodySemi, fontSize: 20, lineHeight: 25, letterSpacing: -0.5 }}>{value}</T>
      <T v="caption" color={colors.muted} style={{ textAlign: 'center' }}>
        {label}
      </T>
    </View>
  );
}

function ReviewCard({ r, author, delay }: { r: Review; author?: User; delay: number }) {
  const role = r.role === 'canje' ? 'Canje' : r.role === 'comprador' ? 'Le compró' : 'Le vendió';
  return (
    <Animated.View entering={FadeIn.delay(delay).duration(400)} style={styles.review}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Avatar name={author?.name ?? 'Usuario'} color={author?.avatar ?? colors.cardHi} size={32} photo={author?.photo} />
        <View style={{ flex: 1 }}>
          <T v="bodyStrong" numberOfLines={1}>
            {author?.name ?? 'Usuario de FUZZ'}
          </T>
          <T v="caption" color={colors.muted} numberOfLines={1}>
            {role} · {r.listingTitle} · {timeAgo(r.at)}
          </T>
        </View>
        <T v="small" color={colors.accentText} accessibilityLabel={`${r.stars} de 5 estrellas`}>
          {'★'.repeat(r.stars)}
          <T v="small" color={colors.lineHi}>
            {'★'.repeat(5 - r.stars)}
          </T>
        </T>
      </View>
      {!!r.text && (
        <T v="small" color={colors.textDim}>
          {r.text}
        </T>
      )}
    </Animated.View>
  );
}

function Empty({ icon, text }: { icon: 'guitar-electric' | 'star-outline'; text: string }) {
  return (
    <View style={{ alignItems: 'center', gap: 10, paddingVertical: 40 }}>
      <MaterialCommunityIcons name={icon} size={30} color={colors.muted} />
      <T v="small" color={colors.muted}>
        {text}
      </T>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 8 },
    stats: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 16,
      borderRadius: radius.lg,
      backgroundColor: colors.card,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
    },
    statRule: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: colors.line },
    review: { gap: 10, padding: 14, borderRadius: radius.md, backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
    notice: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: radius.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  }),
);
