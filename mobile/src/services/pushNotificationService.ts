import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { getNotificationsModule, supportsSystemNotifications } from './notifications/notificationRuntime';

let handlerConfigured = false;

export function configurePushNotifications(): void {
  if (handlerConfigured) return;
  const Notifications = getNotificationsModule();
  if (!Notifications) return;
  handlerConfigured = true;

  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // Ambiente sem suporte nativo: segue normalmente.
  }
}

export async function getNotificationPermissionStatus(): Promise<{ granted: boolean }> {
  const Notifications = getNotificationsModule();
  if (!Notifications) return { granted: false };
  try {
    const result = await Notifications.getPermissionsAsync();
    return { granted: result.granted };
  } catch {
    return { granted: false };
  }
}

export async function requestPushPermission(): Promise<boolean> {
  const Notifications = getNotificationsModule();
  if (!Notifications) return false;
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted || current.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL) return true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted || requested.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
  } catch {
    return false;
  }
}

/** Token remoto usado pelo backend para entregar a notificação Android/iOS. */
export async function getExpoPushToken(): Promise<string | null> {
  if (!supportsSystemNotifications || Platform.OS === 'web') return null;
  const Notifications = getNotificationsModule();
  if (!Notifications) return null;
  try {
    const permissions = await Notifications.getPermissionsAsync();
    if (!permissions.granted && permissions.ios?.status !== Notifications.IosAuthorizationStatus.PROVISIONAL) return null;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('line-notices', {
        name: 'Avisos de linhas',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
      });
    }
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const token = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync();
    return token.data;
  } catch {
    return null;
  }
}

export function subscribeToExpoPushTokenChanges(onToken: (token: string) => void): () => void {
  const Notifications = getNotificationsModule();
  if (!Notifications || Platform.OS === 'web') return () => undefined;
  try {
    const subscription = Notifications.addPushTokenListener((token) => {
      if (token?.data) onToken(token.data);
    });
    return () => subscription.remove();
  } catch {
    return () => undefined;
  }
}
