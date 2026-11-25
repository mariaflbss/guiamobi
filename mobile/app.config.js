const baseConfig = require('./app.json');

module.exports = {
  ...baseConfig.expo,

  name: 'GuiaMobi Acessível',

  extra: {
    eas: {
      projectId: '776d6932-9b7b-4c41-825d-dffd68f934c8',
    },
  },

  android: {
    ...baseConfig.expo.android,
    permissions: Array.from(
      new Set([
        ...(baseConfig.expo.android?.permissions ?? []),
        'READ_CALENDAR',
        'WRITE_CALENDAR',
      ]),
    ),
    package: 'com.guiamobi.acessivel',
    googleServicesFile: './google-services.json',
  },

  plugins: [
    [
      'expo-camera',
      {
        cameraPermission:
          'O GuiaMobi precisa acessar a câmera para ler o QR Code da parada.',
        barcodeScannerEnabled: true,
        recordAudioAndroid: false,
      },
    ],
    [
      'expo-location',
      {
        locationAlwaysAndWhenInUsePermission:
          'Usamos sua localização para sugerir sua origem e calcular rotas de transporte público.',
        isAndroidBackgroundLocationEnabled: true,
        isIosBackgroundLocationEnabled: true,
      },
    ],
    [
      'expo-calendar',
      {
        calendarPermission:
          'O GuiaMobi precisa acessar seu calendário para agendar a viagem.',
      },
    ],
    [
      'expo-speech-recognition',
      {
        speechRecognitionPermission:
          'O GuiaMobi precisa usar o reconhecimento de voz para entender o que você fala.',
      },
    ],
    [
      'expo-image-picker',
      {
        cameraPermission:
          'O GuiaMobi precisa acessar a câmera para você tirar uma foto de perfil.',
      },
    ],
    [
      'expo-build-properties',
      {
        android: {
          extraProguardRules:
            '-keep class * extends androidx.room.RoomDatabase { <init>(); }\n' +
            '-keep class * extends androidx.work.InputMerger { <init>(); }',
        },
      },
    ],
    'expo-asset',
    'expo-audio',
    'expo-font',
    'expo-notifications',
    'expo-task-manager',
    'expo-background-task',
    'expo-secure-store',
    'expo-sqlite',
    'expo-status-bar',
  ],
};
