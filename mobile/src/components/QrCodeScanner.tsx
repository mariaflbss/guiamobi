import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Linking, Modal, Pressable, StyleSheet, View } from 'react-native';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { X, QrCode, ExternalLink } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { AccessibleButton } from './AccessibleButton';
import { AccessibleText } from './AccessibleText';
import { Card } from './Card';
import { Icon } from './Icon';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { playClick } from '../services/feedback/clickService';

const INVALID_RETRY_DELAY_MS = 1200;

interface QrCodeScannerProps {
  onStopScanned?: (value: string) => void;
}

function isWebUrl(value: string): boolean {
  return /^https?:\/\/\S+$/i.test(value.trim());
}

export function QrCodeScanner({ onStopScanned }: QrCodeScannerProps) {
  const { i18n } = useTranslation();
  const { announce } = useAccessibility();
  const [permission, requestPermission] = useCameraPermissions();

  const [visible, setVisible] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [scannedValue, setScannedValue] = useState<string | null>(null);

  const lockedRef = useRef(false);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const labels = useMemo(() => {
    const language = i18n.language?.toLowerCase() ?? 'pt';

    if (language.startsWith('en')) {
      return {
        open: 'Read QR Code',
        title: 'Read QR Code',
        instruction: 'Point the camera at the QR Code.',
        permission: 'Camera permission is required to read the QR Code.',
        result: 'QR Code read',
        openLinkTitle: 'Open link?',
        openLinkMessage: 'This QR Code contains a link. Do you want to open it in your browser?',
        openLink: 'Open',
        cancel: 'Cancel',
        close: 'Close',
        browserError: 'The link could not be opened.',
      };
    }

    if (language.startsWith('es')) {
      return {
        open: 'Leer QR Code',
        title: 'Leer QR Code',
        instruction: 'Apunta la cámara al QR Code.',
        permission: 'Se necesita permiso de cámara para leer el QR Code.',
        result: 'QR Code leído',
        openLinkTitle: '¿Abrir enlace?',
        openLinkMessage: 'Este QR Code contiene un enlace. ¿Deseas abrirlo en tu navegador?',
        openLink: 'Abrir',
        cancel: 'Cancelar',
        close: 'Cerrar',
        browserError: 'No fue posible abrir el enlace.',
      };
    }

    return {
      open: 'Ler QR Code',
      title: 'Ler QR Code',
      instruction: 'Aponte a câmera para o QR Code.',
      permission: 'É necessário permitir o acesso à câmera para ler o QR Code.',
      result: 'QR Code lido',
      openLinkTitle: 'Abrir link?',
      openLinkMessage: 'Este QR Code contém um link. Deseja abrir no navegador?',
      openLink: 'Abrir',
      cancel: 'Cancelar',
      close: 'Fechar',
      browserError: 'Não foi possível abrir o link.',
    };
  }, [i18n.language]);

  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearRetryTimer, [clearRetryTimer]);

  function resetScanner() {
    clearRetryTimer();
    lockedRef.current = false;
    setScanned(false);
    setScannedValue(null);
  }

  async function openScanner() {
    resetScanner();

    if (!permission?.granted) {
      const result = await requestPermission();

      if (!result.granted) {
        announce(labels.permission, { haptic: 'warning' });
        return;
      }
    }

    setVisible(true);
  }

  function closeScanner() {
    clearRetryTimer();
    lockedRef.current = false;
    setVisible(false);
    setScanned(false);
    setScannedValue(null);
  }

  async function openScannedLink(value: string) {
    try {
      const supported = await Linking.canOpenURL(value);

      if (!supported) {
        announce(labels.browserError, { haptic: 'warning' });
        return;
      }

      closeScanner();
      await Linking.openURL(value);
    } catch {
      announce(labels.browserError, { haptic: 'warning' });
    }
  }

  function askToOpenLink(value: string) {
    Alert.alert(
      labels.openLinkTitle,
      labels.openLinkMessage,
      [
        {
          text: labels.cancel,
          style: 'cancel',
        },
        {
          text: labels.openLink,
          onPress: () => {
            void openScannedLink(value);
          },
        },
      ],
    );
  }

  function handleBarcodeScanned(result: BarcodeScanningResult) {
    if (lockedRef.current) return;

    const data = (result.data ?? '').trim();

    if (!data) {
      lockedRef.current = true;

      clearRetryTimer();
      retryTimerRef.current = setTimeout(() => {
        retryTimerRef.current = null;
        lockedRef.current = false;
      }, INVALID_RETRY_DELAY_MS);

      return;
    }

    // Qualquer QR legível é aceito.
    // Não existe mais validação específica de "QR de parada".
    lockedRef.current = true;
    clearRetryTimer();

    setScanned(true);
    setScannedValue(data);
    onStopScanned?.(data);

    announce(`${labels.result}: ${data}`, { haptic: 'light' });

    if (isWebUrl(data)) {
      askToOpenLink(data);
    }
  }

  return (
    <>
      <AccessibleButton
        label={labels.open}
        icon={QrCode}
        variant="secondary"
        onPress={() => void openScanner()}
        accessibilityHint={labels.instruction}
      />

      <Modal
        visible={visible}
        animationType="slide"
        onRequestClose={closeScanner}
      >
        <View style={styles.container}>
          <View style={styles.header}>
            <AccessibleText variant="subtitle" weight="extrabold" color="#FFFFFF">
              {labels.title}
            </AccessibleText>

            <Pressable
              onPress={() => {
                playClick();
                closeScanner();
              }}
              accessibilityRole="button"
              accessibilityLabel={labels.close}
              style={styles.close}
            >
              <Icon icon={X} size={24} color="#FFFFFF" />
            </Pressable>
          </View>

          <View style={styles.cameraWrap}>
            {permission?.granted ? (
              <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                active={!scanned}
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={scanned ? undefined : handleBarcodeScanned}
              />
            ) : null}

            <View pointerEvents="none" style={styles.frame} />

            <AccessibleText
              variant="body"
              weight="bold"
              color="#FFFFFF"
              style={styles.instruction}
            >
              {labels.instruction}
            </AccessibleText>
          </View>

          {scannedValue ? (
            <Card style={styles.messageCard}>
              <AccessibleText variant="label" color="#6B7280">
                {labels.result}
              </AccessibleText>

              <AccessibleText variant="body" weight="bold">
                {scannedValue}
              </AccessibleText>

              {isWebUrl(scannedValue) ? (
                <AccessibleButton
                  label={labels.openLink}
                  icon={ExternalLink}
                  onPress={() => askToOpenLink(scannedValue)}
                />
              ) : null}
            </Card>
          ) : null}

          <View style={styles.footer}>
            <AccessibleButton
              label={labels.close}
              variant="secondary"
              icon={X}
              onPress={closeScanner}
            />
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#101827',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 52,
    paddingBottom: 14,
  },
  close: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraWrap: {
    flex: 1,
    minHeight: 320,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  frame: {
    width: '72%',
    aspectRatio: 1,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    borderRadius: 24,
  },
  instruction: {
    position: 'absolute',
    left: 24,
    right: 24,
    bottom: 24,
    textAlign: 'center',
  },
  messageCard: {
    margin: 16,
    padding: 16,
    gap: 10,
  },
  footer: {
    padding: 16,
    paddingBottom: 28,
  },
});


