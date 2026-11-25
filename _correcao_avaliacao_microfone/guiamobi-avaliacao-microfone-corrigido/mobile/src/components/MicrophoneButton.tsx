import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';
import { Mic, Square } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { AccessibleButton } from './AccessibleButton';
import { AccessibleText } from './AccessibleText';
import { useAccessibility } from '../contexts/AccessibilityContext';

interface MicrophoneButtonProps {
  onPress?: () => void;
  onTranscript?: (text: string) => void;
  onAudioUri?: (uri: string) => void;
  autoStart?: boolean;
}

const ERROR_MESSAGES: Record<string, string> = {
  'not-allowed': 'Permissão de microfone ou reconhecimento de voz não concedida.',
  'service-not-allowed': 'O reconhecimento de voz não está disponível neste aparelho.',
  'language-not-supported': 'O reconhecimento de voz em português não está disponível neste aparelho.',
  'audio-capture': 'Não foi possível acessar o microfone.',
  'network': 'Não foi possível concluir o reconhecimento de voz.',
  'no-speech': 'Não identifiquei uma fala. Tente falar novamente.',
  'speech-timeout': 'Não identifiquei uma fala. Tente falar novamente.',
};

export function MicrophoneButton({
  onPress,
  onTranscript,
  onAudioUri,
  autoStart = false,
}: MicrophoneButtonProps) {
  const { t } = useTranslation();
  const { theme, announce } = useAccessibility();
  const [recognizing, setRecognizing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const autoStartedRef = useRef(false);
  const c = theme.colors;

  useSpeechRecognitionEvent('start', () => {
    setRecognizing(true);
    setErrorMessage(null);
  });

  useSpeechRecognitionEvent('end', () => {
    setRecognizing(false);
  });

  useSpeechRecognitionEvent('result', (event) => {
    const transcript = event.results?.[0]?.transcript?.trim();
    if (transcript) {
      onTranscript?.(transcript);
    }
  });

  useSpeechRecognitionEvent('audioend', (event) => {
    if (event.uri) {
      onAudioUri?.(event.uri);
    }
  });

  useSpeechRecognitionEvent('error', (event) => {
    setRecognizing(false);
    const message =
      ERROR_MESSAGES[event.error] ||
      event.message ||
      'Não foi possível iniciar o reconhecimento de voz.';
    setErrorMessage(message);
    announce(message, { haptic: 'warning' });
  });

  async function startRecognition() {
    try {
      setErrorMessage(null);

      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) {
        const message = 'Permita o acesso ao microfone e ao reconhecimento de voz para falar.';
        setErrorMessage(message);
        announce(message, { haptic: 'warning' });
        return;
      }

      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        const message =
          Platform.OS === 'android'
            ? 'O reconhecimento de voz não está disponível. Verifique se o serviço de reconhecimento de voz do Android está ativado.'
            : 'O reconhecimento de voz não está disponível neste aparelho.';
        setErrorMessage(message);
        announce(message, { haptic: 'warning' });
        return;
      }

      announce('Fale perto do celular. Diga o endereço com calma.', { haptic: 'light' });

      ExpoSpeechRecognitionModule.start({
        lang: 'pt-BR',
        interimResults: true,
        continuous: false,
        recordingOptions: onAudioUri
          ? {
              persist: true,
            }
          : undefined,
      });
    } catch {
      const message =
        'O módulo de reconhecimento de voz não está disponível nesta versão do aplicativo. Instale uma nova versão do aplicativo com o reconhecimento de voz configurado.';
      setRecognizing(false);
      setErrorMessage(message);
      announce(message, { haptic: 'warning' });
    }
  }

  function stopRecognition() {
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch {
      setRecognizing(false);
    }
  }

  function handlePress() {
    onPress?.();
    if (recognizing) {
      stopRecognition();
    } else {
      void startRecognition();
    }
  }

  useEffect(() => {
    if (!autoStart || autoStartedRef.current) return;
    autoStartedRef.current = true;
    const timer = setTimeout(() => {
      void startRecognition();
    }, 350);

    return () => clearTimeout(timer);
  }, [autoStart]);

  return (
    <View style={styles.container}>
      <AccessibleButton
        label={recognizing ? 'Parar de ouvir' : 'Falar'}
        icon={recognizing ? Square : Mic}
        variant={recognizing ? 'danger' : 'secondary'}
        onPress={handlePress}
        style={styles.button}
      />

      {recognizing ? (
        <AccessibleText
          variant="caption"
          weight="bold"
          color={c.primary}
          style={styles.status}
          accessibilityLiveRegion="polite"
        >
          Ouvindo… fale agora.
        </AccessibleText>
      ) : null}

      {errorMessage ? (
        <AccessibleText
          variant="caption"
          color={c.danger}
          style={styles.error}
          accessibilityLiveRegion="polite"
        >
          {errorMessage}
        </AccessibleText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 6,
    alignSelf: 'stretch',
  },
  button: {
    alignSelf: 'stretch',
  },
  status: {
    textAlign: 'center',
  },
  error: {
    textAlign: 'center',
  },
});
