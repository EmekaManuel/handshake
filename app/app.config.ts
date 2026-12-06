import type { ConfigContext } from 'expo/config'

export default ({ config }: ConfigContext) => {
  const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID
  const googleServicesFile = process.env.GOOGLE_SERVICES_FILE
  return {
    ...config,
    ...(googleServicesFile && { android: { ...config.android, googleServicesFile } }),
    ...(projectId && { extra: { ...config.extra, eas: { projectId } } }),
  }
}
