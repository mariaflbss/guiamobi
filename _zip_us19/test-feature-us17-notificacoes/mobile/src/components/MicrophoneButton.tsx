import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { AccessibleButton } from './AccessibleButton';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { speechService } from '../services/speech/speechService';
import i18n from '../locales/i18n';

type SpeechRecognitionResultEvent = {
  results?: Array<{ transcript?: string; confidence?: number }>;
  isFinal?: boolean;
};

type SpeechRecognitionErrorEvent = {
  error?: string;
  message?: string;
};

type SpeechRecognitionAudioEndEvent = {
  uri?: string;
};

type SpeechRecognitionModule = {
  requestPermissionsAsync: () => Promise<{ granted: boolean; canAskAgain?: boolean }>;
  isRecognitionAvailable: () => boolean;
  start: (options: Record<string, unknown>) => void;
  stop: () => void;
  abort: () => void;
  addListener: (event: string, listener: (payload?: any) => void) => { remove: () => void };
  supportsRecording?: () => boolean;
};

function getSpeechRecognitionModule(): SpeechRecognitionModule | null {
  try {
    const mod = require('expo-speech-recognition') as {
      ExpoSpeechRecognitionModule?: SpeechRecognitionModule;
    };
    return mod.ExpoSpeechRecognitionModule ?? null;
  } catch {
    return null;
  }
}

function speechLanguage(): string {
  const language = i18n.language?.toLowerCase() ?? 'pt';
  if (language.startsWith('en')) return 'en-US';
  if (language.startsWith('es')) return 'es-ES';
  return 'pt-BR';
}

interface MicrophoneButtonProps {
  onTranscript?: (text: string) => void;
  onAudioUri?: (uri: string) => void;
  onPress?: () => void;
  autoStart?: boolean;
}

/**
 * Microfone real de reconhecimento de voz.
 * Mantém a área/feedback acessíveis do botão original, mas não depende mais
 * do microfone do teclado: inicia o reconhecimento nativo do aparelho.
 */
export function MicrophoneButton({ onTranscript, onAudioUri, onPress, autoStart = false }: MicrophoneButtonProps) {
  const { t } = useTranslation();
  const { announce, theme } = useAccessibility();
  const [listening, setListening] = useState(false);
  const finalTranscriptRef = useRef('');
  const audioUriRef = useRef<string | null>(null);
  const transcriptHandlerRef = useRef(onTranscript);
  const audioHandlerRef = useRef(onAudioUri);
  transcriptHandlerRef.current = onTranscript;
  audioHandlerRef.current = onAudioUri;
  const autoStartedRef = useRef(false);
  const startTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleRecognitionError = useCallback((event: SpeechRecognitionErrorEvent) => {
    setListening(false);

    const code = event.error ?? 'unknown';
    finalTranscriptRef.current = '';
    audioUriRef.current = null;

    const message =
      code === 'no-speech' || code === 'speech-timeout'
        ? t('microphone.noSpeech')
        : code === 'not-allowed'
          ? t('microphone.permissionDenied')
          : code === 'service-not-allowed' || code === 'language-not-supported'
            ? t('microphone.unavailable')
            : t('microphone.recognitionError');

    announce(message, { haptic: 'warning' });
  }, [announce, t]);

  useEffect(() => {
    const module = getSpeechRecognitionModule();
    if (!module) return;

    const listeners = [
      module.addListener('start', () => {
        setListening(true);
        announce(t('microphone.listening'), { haptic: 'light' });
      }),
      module.addListener('result', (event: SpeechRecognitionResultEvent) => {
        const text = event.results?.[0]?.transcript?.trim() ?? '';
        if (event.isFinal && text) {
          finalTranscriptRef.current = text;
        }
      }),
      module.addListener('audioend', (event: SpeechRecognitionAudioEndEvent) => {
        if (event.uri) audioUriRef.current = event.uri;
      }),
      module.addListener('end', () => {
        setListening(false);
        const transcript = finalTranscriptRef.current.trim();
        const audioUri = audioUriRef.current;

        finalTranscriptRef.current = '';
        audioUriRef.current = null;

        if (transcript) {
          transcriptHandlerRef.current?.(transcript);
          if (audioUri) audioHandlerRef.current?.(audioUri);
          announce(t('microphone.recognized', { text: transcript }), { haptic: 'success' });
        }
      }),
      module.addListener('error', handleRecognitionError),
      module.addListener('nomatch', () => {
        setListening(false);
        finalTranscriptRef.current = '';
        audioUriRef.current = null;
        announce(t('microphone.noSpeech'), { haptic: 'warning' });
      }),
    ];

    return () => listeners.forEach((listener) => listener.remove());
  }, [announce, handleRecognitionError, t]);

  const startListening = useCallback(async () => {
    const module = getSpeechRecognitionModule();
    if (!module) {
      announce(t('microphone.moduleUnavailable'), { haptic: 'warning' });
      return;
    }

    if (listening) {
      module.stop();
      return;
    }

    if (!module.isRecognitionAvailable()) {
      announce(t('microphone.unavailable'), { haptic: 'warning' });
      return;
    }

    try {
      const permission = await module.requestPermissionsAsync();
      if (!permission.granted) {
        announce(t('microphone.permissionDenied'), { haptic: 'warning' });
        return;
      }

      finalTranscriptRef.current = '';
      audioUriRef.current = null;

      // A orientação por voz vem antes da captura, evitando que a própria
      // instrução seja confundida com o destino/observação do usuário.
      speechService.stop();
      announce(t('microphone.speakCloseToPhone'), { haptic: 'light' });

      if (startTimerRef.current) clearTimeout(startTimerRef.current);
      startTimerRef.current = setTimeout(() => {
        try {
          module.start({
            lang: speechLanguage(),
            interimResults: true,
            maxAlternatives: 3,
            continuous: false,
            contextualStrings: [
              'São José dos Campos',
              'Vale do Paraíba',
              'Rodoviária',
              'Centro',
              'Parque',
              'Praça',
              'Hospital',
              'Farmácia',
              'Banco',
              'Avenida',
              'Rua',
              'Ônibus',
              'Parada',
            ],
            androidIntentOptions: {
              EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 2500,
            },
            iosTaskHint: 'search',
            iosVoiceProcessingEnabled: true,
            recordingOptions: onAudioUri && module.supportsRecording?.() ? { persist: true } : undefined,
          });
        } catch {
          handleRecognitionError({ error: 'unknown' });
        }
      }, 1800);
    } catch {
      announce(t('microphone.recognitionError'), { haptic: 'warning' });
    }
  }, [announce, handleRecognitionError, listening, onAudioUri, t]);

  useEffect(() => {
    if (!autoStart || autoStartedRef.current) return;
    autoStartedRef.current = true;
    startTimerRef.current = setTimeout(() => {
      void startListening();
    }, 450);

    return () => {
      if (startTimerRef.current) clearTimeout(startTimerRef.current);
    };
  }, [autoStart, startListening]);

  useEffect(() => () => {
    const module = getSpeechRecognitionModule();
    try {
      module?.abort();
    } catch {
      // O reconhecimento é complementar; a desmontagem não pode quebrar a tela.
    }
    if (startTimerRef.current) clearTimeout(startTimerRef.current);
  }, []);

  const label = listening ? t('microphone.listeningLabel') : t('microphone.label');
  const hint = listening ? t('microphone.stopHint') : t('microphone.hint');

  return (
    <AccessibleButton
      label={label}
      icon={listening ? MicOff : Mic}
      onPress={() => {
        if (!onTranscript && onPress) onPress();
        void startListening();
      }}
      accessibilityHint={hint}
      variant={listening ? 'warning' : 'secondary'}
      style={listening ? { borderColor: theme.colors.warningStrong, borderWidth: 2 } : undefined}
    />
  );
}
