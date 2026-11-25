import { AudioModule } from 'expo-audio';
import { Platform } from 'react-native';
import i18n from '../../locales/i18n';

export type MicrophoneCheck =
  | { ok: true }
  | { ok: false; reason: 'denied' | 'unavailable'; message: string };

function languageCode(): 'pt' | 'en' | 'es' {
  const language = i18n.language?.toLowerCase() ?? 'pt';
  if (language.startsWith('en')) return 'en';
  if (language.startsWith('es')) return 'es';
  return 'pt';
}

function messageFor(reason: 'denied' | 'unavailable'): string {
  const language = languageCode();

  if (language === 'en') {
    return reason === 'denied'
      ? 'Microphone access is blocked. Allow microphone permission in Android settings and try again.'
      : 'The microphone is unavailable on this device right now. Check the device settings and try again.';
  }

  if (language === 'es') {
    return reason === 'denied'
      ? 'El acceso al micrófono está bloqueado. Permite el micrófono en la configuración de Android e inténtalo de nuevo.'
      : 'El micrófono no está disponible en este dispositivo ahora. Comprueba la configuración e inténtalo de nuevo.';
  }

  return reason === 'denied'
    ? 'O acesso ao microfone está bloqueado. Permita o microfone nas configurações do Android e tente novamente.'
    : 'O microfone não está disponível neste dispositivo agora. Verifique as configurações e tente novamente.';
}

export async function ensureMicrophonePermission(): Promise<MicrophoneCheck> {
  if (Platform.OS === 'web') {
    return { ok: false, reason: 'unavailable', message: messageFor('unavailable') };
  }

  try {
    const current = await AudioModule.getRecordingPermissionsAsync();

    if (current.granted) return { ok: true };

    if (current.canAskAgain === false) {
      return { ok: false, reason: 'denied', message: messageFor('denied') };
    }

    const requested = await AudioModule.requestRecordingPermissionsAsync();
    if (requested.granted) return { ok: true };

    // O sistema respondeu e a permissão não foi concedida: é negação, não indisponibilidade.
    return { ok: false, reason: 'denied', message: messageFor('denied') };
  } catch {
    return { ok: false, reason: 'unavailable', message: messageFor('unavailable') };
  }
}
