import type { ConfigContext, ExpoConfig } from 'expo/config';
import appConfig from './app.json';

export default ({ config }: ConfigContext): ExpoConfig => {
  const projectId = process.env.EAS_PROJECT_ID || config.extra?.eas?.projectId;
  const owner = process.env.EXPO_ACCOUNT_OWNER || config.owner;
  const variant = process.env.APP_VARIANT || 'local';

  return {
    ...config,
    name: config.name || appConfig.expo.name,
    slug: config.slug || appConfig.expo.slug,
    owner,
    icon: variant === 'local' ? './assets/icon-local.png'
      : variant === 'develop' ? './assets/icon-develop.png' : config.icon,
    runtimeVersion: { policy: 'fingerprint' },
    extra: {
      ...config.extra,
      observeEnvironment: variant === 'local' || variant === 'develop' ? 'development' : variant === 'verification' ? 'preview' : variant,
      ...(projectId && { eas: { ...config.extra?.eas, projectId, ...(variant === 'local' && { observe: { endpointUrl: 'http://127.0.0.1:4321' } }) } }),
    },
    updates: {
      ...config.updates,
      enabled: Boolean(projectId) && variant !== 'verification',
      ...(projectId && { url: `https://u.expo.dev/${projectId}` }),
    },
  };
};
