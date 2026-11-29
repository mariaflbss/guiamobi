import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';
import { Mic, Square } from 'lucide-react-native';
import { AccessibleButton } from './AccessibleButton';
import { AccessibleText } from './AccessibleText';
import { Icon } from './Icon';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { playClickSound } from '../services/feedback/clickService';

interface MicrophoneButtonProps {
  onPress?: () => void;
  onTranscript?: (text: string) => void;
  onFinalTranscript?: (text: string) => void;
  onAudioUri?: (uri: string) => void;
  continuous?: boolean;
  autoStart?: boolean;
  /** Em buscas de destino, encerra após a primeira transcrição final. */
  autoStopOnFinal?: boolean;
  /** Botão compacto para ficar ao lado do campo de endereço. */
  compact?: boolean;
}

const ERROR_MESSAGES: Record<string, string> = {
  'not-allowed': 'Permissão de microfone ou reconhecimento de voz não concedida.',
  'service-not-allowed': 'O reconhecimento de voz não está disponível neste aparelho.',
  'language-not-supported': 'O reconhecimento de voz em português não está disponível neste aparelho.',
  'audio-capture': 'Não foi possível acessar o microfone.',
  network: 'Não foi possível concluir o reconhecimento de voz.',
  'no-speech': 'Não identifiquei uma fala. Tente falar novamente.',
  'speech-timeout': 'Não identifiquei uma fala. Tente falar novamente.',
};

function joinTranscript(...parts: string[]): string {
  return parts
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function MicrophoneButton({
  onPress,
  onTranscript,
  onFinalTranscript,
  onAudioUri,
  continuous = true,
  autoStart = false,
  autoStopOnFinal = false,
  compact = false,
}: MicrophoneButtonProps) {
  const { theme, announce } = useAccessibility();
  const [recognizing, setRecognizing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const autoStartedRef = useRef(false);
  const stoppingRef = useRef(false);
  const finalTranscriptRef = useRef('');
  const interimTranscriptRef = useRef('');
  const c = theme.colors;
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speechDetectedRef = useRef(false);
  const silenceTimedOutRef = useRef(false);

  function clearSilenceTimer() {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }

  function armInitialSpeechTimer() {
    clearSilenceTimer();
    silenceTimerRef.current = setTimeout(() => {
      if (speechDetectedRef.current || stoppingRef.current) return;
      silenceTimedOutRef.current = true;
      stoppingRef.current = true;
      setRecognizing(false);
      const message = 'Não ouvi nada. Tente falar novamente.';
      setErrorMessage(message);
      try {
        ExpoSpeechRecognitionModule.stop();
      } catch {
        stoppingRef.current = false;
      }
      announce(message, { haptic: 'warning' });
    }, 5000);
  }

  function publishTranscript(interim = '') {
    const full = joinTranscript(finalTranscriptRef.current, interim);
    if (full) onTranscript?.(full);
  }

  useSpeechRecognitionEvent('start', () => {
    stoppingRef.current = false;
    silenceTimedOutRef.current = false;
    speechDetectedRef.current = false;
    setRecognizing(true);
    setErrorMessage(null);
    armInitialSpeechTimer();
  });

  useSpeechRecognitionEvent('end', () => {
    clearSilenceTimer();
    setRecognizing(false);

    const fallbackTranscript = joinTranscript(
      finalTranscriptRef.current,
      interimTranscriptRef.current,
    );

    publishTranscript(interimTranscriptRef.current);

    if (!finalTranscriptRef.current && fallbackTranscript) {
      onFinalTranscript?.(fallbackTranscript);
    }

    interimTranscriptRef.current = '';
    stoppingRef.current = false;
  });

  useSpeechRecognitionEvent('result', (event) => {
    const transcript = event.results?.[0]?.transcript?.trim();
    if (!transcript) return;

    speechDetectedRef.current = true;
    clearSilenceTimer();

    if (event.isFinal) {
      finalTranscriptRef.current = joinTranscript(
        finalTranscriptRef.current,
        transcript,
      );
      interimTranscriptRef.current = '';
      publishTranscript();
      onFinalTranscript?.(finalTranscriptRef.current);

      if (autoStopOnFinal) {
        stoppingRef.current = true;
        try {
          ExpoSpeechRecognitionModule.stop();
        } catch {
          stoppingRef.current = false;
        }
      }
      return;
    }

    interimTranscriptRef.current = transcript;
    publishTranscript(transcript);
  });

  useSpeechRecognitionEvent('audioend', (event) => {
    if (event.uri) onAudioUri?.(event.uri);
  });

  useSpeechRecognitionEvent('error', (event) => {
    clearSilenceTimer();
    if (stoppingRef.current && !silenceTimedOutRef.current) return;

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
      finalTranscriptRef.current = '';
      interimTranscriptRef.current = '';
      stoppingRef.current = false;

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

      if (!compact) {
        announce('Fale agora. Você pode falar com calma.', { haptic: 'light' });
      }

      ExpoSpeechRecognitionModule.start({
        lang: 'pt-BR',
        interimResults: true,
        maxAlternatives: 1,
        continuous,
        requiresOnDeviceRecognition: false,
        androidIntentOptions: {
          EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 5000,
          EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS: 5000,
        },
        contextualStrings: [
          'GuiaMobi',
          'ônibus',
          'parada',
          'linha',
          'acessibilidade',
          'motorista',
          'ponto de orientação',
        ],
        recordingOptions: onAudioUri ? { persist: true } : undefined,
      });
    } catch {
      const message =
        'O reconhecimento de voz não está disponível nesta versão do aplicativo. Instale uma nova versão do aplicativo com o reconhecimento de voz configurado.';
      setRecognizing(false);
      setErrorMessage(message);
      announce(message, { haptic: 'warning' });
    }
  }

  function stopRecognition() {
    clearSilenceTimer();
    stoppingRef.current = true;
    publishTranscript(interimTranscriptRef.current);
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch {
      setRecognizing(false);
      stoppingRef.current = false;
    }
  }

  function handlePress() {
    playClickSound();
    onPress?.();
    if (recognizing) {
      stopRecognition();
    } else {
      void startRecognition();
    }
  }

  useEffect(() => {
    return () => clearSilenceTimer();
  }, []);

  useEffect(() => {
    if (!autoStart || autoStartedRef.current) return;
    autoStartedRef.current = true;
    const timer = setTimeout(() => {
      void startRecognition();
    }, 350);

    return () => clearTimeout(timer);
  }, [autoStart]);

  if (compact) {
    return (
      <View style={styles.compactContainer}>
        <Pressable
          onPress={handlePress}
          accessibilityRole="button"
          accessibilityLabel={recognizing ? 'Parar de ouvir' : 'Falar agora'}
          accessibilityHint="Use o microfone para informar o destino por voz."
          accessibilityState={{ busy: recognizing }}
          style={[
            styles.compactButton,
            {
              backgroundColor: recognizing ? c.errorSoft : c.surface,
              borderColor: recognizing ? c.error : c.borderStrong,
            },
          ]}
        >
          <Icon
            icon={recognizing ? Square : Mic}
            size={22}
            color={recognizing ? c.error : c.primary}
            strokeWidth={2.2}
          />
        </Pressable>
        {recognizing ? (
          <AccessibleText
            variant="caption"
            weight="bold"
            color={c.primary}
            style={styles.status}
            accessibilityLiveRegion="polite"
          >
            Ouvindo…
          </AccessibleText>
        ) : null}
        {errorMessage ? (
          <AccessibleText
            variant="caption"
            color={c.error}
            style={styles.error}
            accessibilityLiveRegion="polite"
          >
            {errorMessage}
          </AccessibleText>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <AccessibleButton
        label={recognizing ? 'Parar de ouvir' : 'Falar agora'}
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
          color={c.error}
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
  compactContainer: {
    alignItems: 'center',
    gap: 4,
    width: 56,
  },
  compactButton: {
    width: 52,
    height: 52,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  status: {
    textAlign: 'center',
  },
  error: {
    textAlign: 'center',
  },
});
