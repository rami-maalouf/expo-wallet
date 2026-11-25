import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => {
  const projectId = process.env.EAS_PROJECT_ID || config.extra?.eas?.projectId;
  const owner = process.env.EXPO_ACCOUNT_OWNER || config.owner;
  const variant = process.env.APP_VARIANT || 'local';
  const [major, minor] = (config.version || '1.0.0').split('.');

  return {
    ...config,
    name: config.name || 'Folio',
    slug: config.slug || 'folio-card-demo',
    owner,
    icon: variant === 'production' ? config.icon
      : variant === 'develop' ? './assets/icon-develop.png' : './assets/icon-local.png',
    runtimeVersion: `${major}.${minor}.0`,
    extra: {
      ...config.extra,
      ...(projectId && { eas: { ...config.extra?.eas, projectId } }),
    },
    updates: {
      ...config.updates,
      enabled: Boolean(projectId),
      ...(projectId && { url: `https://u.expo.dev/${projectId}` }),
    },
  };
};
