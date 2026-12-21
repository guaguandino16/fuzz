import { safeLink } from '../lib/links';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Button, Chip, haptic, IconButton, PressableScale, T } from '../components/ui';
import { useAuth } from '../lib/auth';
import { CATEGORIES } from '../lib/catalog';
import { ME } from '../lib/seed';
import { displayName, useStore, useUser } from '../lib/store';
import { colors, themed } from '../lib/theme';
import type { Category } from '../lib/types';
import { Field } from './publish';

const AVATAR_COLORS = ['#D7FF3A', '#A8C7B5', '#C4A2FF', '#FF7A45', '#4FB3FF', '#FFE08A', '#E3A27A', '#E9E2D0'];
const HANDLE = /^@[a-z0-9._]{3,24}$/;

/** Edición del perfil público. En el backend real se valida igual (ver server/schema.sql, tabla users). */
export default function ProfileEdit() {
  const insets = useSafeAreaInsets();
  const me = useUser(ME)!;
  const session = useAuth((s) => s.session);
  const update = useStore((s) => s.updateProfile);
  const users = useStore((s) => s.users);
  // Selector estable: filtrar dentro del selector crea un array nuevo en cada render y entra en bucle.
  const taken = useMemo(() => users.filter((u) => u.id !== ME).map((u) => u.handle), [users]);

  const [name, setName] = useState(displayName(me, session?.name));
  const [handle, setHandle] = useState(me.handle === '@tu' ? '' : me.handle);
  const [city, setCity] = useState(me.city);
  const [bio, setBio] = useState(me.bio);
  const [color, setColor] = useState(me.avatar);
  const [photo, setPhoto] = useState<string | undefined>(me.photo);
  const [plays, setPlays] = useState<Category[]>(me.plays ?? []);
  const [links, setLinks] = useState<string[]>([...(me.links ?? []), '', ''].slice(0, 3));

  const cleanHandle = handle ? `@${handle.replace(/^@+/, '').toLowerCase()}` : '';
  const error =
    name.trim().length < 2
      ? 'Escribe tu nombre'
      : cleanHandle && !HANDLE.test(cleanHandle)
        ? 'El usuario lleva de 3 a 24 letras, números, puntos o guiones bajos'
        : cleanHandle && taken.includes(cleanHandle)
          ? 'Ese usuario ya está en uso'
          : null;

  const pickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (!res.canceled) {
      haptic.light();
      setPhoto(res.assets[0].uri);
    }
  };

  const save = () => {
    if (error) return;
    update({
      name: name.trim(),
      handle: cleanHandle || me.handle,
      city: city.trim(),
      bio: bio.trim().slice(0, 280),
      avatar: color,
      photo,
      plays,
      links: links.map((l) => safeLink(l)).filter((l): l is string => !!l).slice(0, 3),
    });
    haptic.success();
    router.back();
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.header, { paddingTop: Platform.OS === 'ios' ? 14 : insets.top + 8 }]}>
        <IconButton icon="close" onPress={() => router.back()} accessibilityLabel="Cerrar sin guardar" />
        <T v="h3">Editar perfil</T>
        <View style={{ width: 44 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 120, gap: 20 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', gap: 12 }}>
          <PressableScale onPress={pickPhoto} accessibilityLabel="Cambiar foto de perfil" hapticOnPress="light">
            <View>
              <Avatar name={name || 'FUZZ'} color={color} size={96} photo={photo} />
              <View style={styles.camera}>
                <MaterialCommunityIcons name="camera-outline" size={16} color={colors.ink} />
              </View>
            </View>
          </PressableScale>
          {photo ? (
            <PressableScale onPress={() => setPhoto(undefined)} hapticOnPress="light">
              <T v="label" color={colors.textDim}>
                Quitar foto
              </T>
            </PressableScale>
          ) : (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {AVATAR_COLORS.map((c) => (
                <PressableScale key={c} onPress={() => setColor(c)} hapticOnPress="select" accessibilityLabel="Color del avatar" accessibilityState={{ selected: c === color }}>
                  <View style={[styles.swatch, { backgroundColor: c }, c === color && styles.swatchOn]} />
                </PressableScale>
              ))}
            </View>
          )}
        </View>

        <Field label="Nombre" value={name} onChangeText={setName} placeholder="Como quieres que te vean" maxLength={60} />
        <Field
          label="Usuario"
          value={handle}
          onChangeText={(t) => setHandle(t.replace(/\s/g, '').toLowerCase())}
          placeholder="@tunombre"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={25}
        />
        <Field label="Ciudad" value={city} onChangeText={setCity} placeholder="Ej: Palermo, CABA" />
        <View style={{ gap: 6 }}>
          <Field label="Sobre ti" value={bio} onChangeText={(t) => setBio(t.slice(0, 280))} placeholder="Qué tocas, qué buscas, dónde se pueden ver…" multiline />
          <T v="caption" color={colors.muted} style={{ alignSelf: 'flex-end' }}>
            {bio.length}/280
          </T>
        </View>

        <View style={{ gap: 10 }}>
          <T v="label" color={colors.muted}>
            Qué tocas
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {CATEGORIES.map((c) => (
              <Chip
                key={c.key}
                label={c.plural}
                active={plays.includes(c.key)}
                onPress={() => setPlays((p) => (p.includes(c.key) ? p.filter((x) => x !== c.key) : [...p, c.key]))}
              />
            ))}
          </View>
        </View>

        <View style={{ gap: 10 }}>
          <T v="label" color={colors.muted}>
            Links (Instagram, SoundCloud, Bandcamp…)
          </T>
          {links.map((l, i) => (
            <Field
              key={i}
              label={`Link ${i + 1}`}
              value={l}
              onChangeText={(t) => setLinks((x) => x.map((y, j) => (j === i ? t.trim() : y)))}
              placeholder="instagram.com/tuusuario"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />
          ))}
          <T v="caption" color={colors.muted}>
            No pongas tu teléfono ni tu email: los datos de contacto se comparten solo por el chat.
          </T>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        {error && (
          <T v="caption" color={colors.pass} style={{ textAlign: 'center', marginBottom: 8 }}>
            {error}
          </T>
        )}
        <Button title="Guardar cambios" icon="check" disabled={!!error} onPress={save} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 },
    camera: {
      position: 'absolute',
      right: 0,
      bottom: 0,
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 3,
      borderColor: colors.bg,
    },
    swatch: { width: 28, height: 28, borderRadius: 14 },
    swatchOn: { borderWidth: 3, borderColor: colors.text },
    footer: { paddingHorizontal: 20, paddingTop: 12, backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  }),
);
