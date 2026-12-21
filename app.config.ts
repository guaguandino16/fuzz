import type { ConfigContext, ExpoConfig } from 'expo/config';
import { withEntitlementsPlist, type ConfigPlugin } from 'expo/config-plugins';

/**
 * expo-apple-authentication se aplica solo por estar instalado y agrega el permiso de Apple Sign In.
 * Los plugins del usuario se registran antes, así que este corre después y lo saca.
 */
const withoutAppleSignIn: ConfigPlugin = (config) =>
  withEntitlementsPlist(config, (c) => {
    delete c.modResults['com.apple.developer.applesignin'];
    return c;
  });

/**
 * La configuración vive en app.json. Este archivo solo la ajusta para builds locales.
 *
 * FUZZ_PERSONAL_TEAM=<team id>  → build para tu iPhone con un equipo personal (gratis) de Apple.
 *   Ese tipo de equipo no permite "Iniciar sesión con Apple", así que se apaga la capacidad
 *   y se usa un bundle id propio. La app lo sabe por `extra.appleSignIn`.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const team = process.env.FUZZ_PERSONAL_TEAM;
  const base = config as ExpoConfig;
  if (!team) return { ...base, extra: { ...base.extra, appleSignIn: true } };
  return withoutAppleSignIn({
    ...base,
    ios: {
      ...base.ios,
      appleTeamId: team,
      usesAppleSignIn: false,
      bundleIdentifier: 'com.guaguandino.fuzz',
      // Solo en builds de prueba: la app habla con el servidor de tu compu por la red local.
      // En la versión de la tienda no se pide este permiso.
      infoPlist: {
        ...base.ios?.infoPlist,
        NSLocalNetworkUsageDescription: 'FUZZ se conecta a tu compu en la red local mientras pruebas la app.',
      },
    },
    plugins: (base.plugins ?? []).filter((p) => (Array.isArray(p) ? p[0] : p) !== 'expo-apple-authentication'),
    extra: { ...base.extra, appleSignIn: false },
  });
};
