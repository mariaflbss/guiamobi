import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { hapticsService } from '../haptics/hapticsService';

const clickSound = require('../../../assets/click.wav');

let clickPlayer: ReturnType<typeof createAudioPlayer> | null = null;
let audioConfigured = false;
// Espelho da configuração "Som dos botões" (AccessibilityContext). Fica aqui para
// que qualquer ponto do app que toque o clique respeite a preferência, sem depender
// de React. Padrão ativado até as preferências salvas serem carregadas.
let buttonSoundsEnabled = true;

export function setButtonSoundsEnabled(enabled: boolean): void {
  buttonSoundsEnabled = enabled;
}

// Espelho da preferência de vibração, usado só por playClick (controles que não são
// AccessibleButton). Assim desligar a vibração também silencia o toque desses controles.
let clickHapticsEnabled = true;

export function setClickHapticsEnabled(enabled: boolean): void {
  clickHapticsEnabled = enabled;
}

function ensureAudio(): void {
  if (!audioConfigured) {
    audioConfigured = true;
    void setAudioModeAsync({
      playsInSilentMode: true,
      interruptionMode: 'mixWithOthers',
    }).catch(() => undefined);
  }

  if (!clickPlayer) {
    try {
      clickPlayer = createAudioPlayer(clickSound);
    } catch {
      clickPlayer = null;
    }
  }
}

/**
 * Som curto de clique (US18). Respeita a configuração "Som dos botões" e é
 * independente das preferências de voz e vibração. O AccessibleButton chama esta
 * função automaticamente; telas não devem chamá-la de novo para o mesmo botão.
 */
export function playClickSound(): void {
  if (!buttonSoundsEnabled) return;

  try {
    ensureAudio();
    if (!clickPlayer) return;
    clickPlayer.seekTo(0, 0, 0);
    clickPlayer.play();
  } catch {
    // O som é complementar e não pode bloquear a ação principal.
  }
}

/**
 * Clique para controles que NÃO são AccessibleButton (abas): vibração leve (somente
 * com a vibração ativada) + som (somente com "Som dos botões" ativado).
 */
export function playClick(): void {
  if (clickHapticsEnabled) {
    try {
      hapticsService.light();
    } catch {
      // Feedback tátil é complementar.
    }
  }

  playClickSound();
}
