module.exports = {
  name: 'GuiaMobi Acessível',
  slug: 'guiamobi-acessivel',
  scheme: 'guiamobi',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',

  ios: {
    supportsTablet: true,
    infoPlist: {
      NSLocationWhenInUseUsageDescription:
        'Usamos sua localização para sugerir sua origem e calcular rotas de transporte público.',
    },
  },

  android: {
    package: 'com.guiamobi.acessivel',
    googleServicesFile: './google-services.json',
    permissions: [
      'ACCESS_FINE_LOCATION',
      'ACCESS_COARSE_LOCATION',
      'READ_CALENDAR',
      'WRITE_CALENDAR',
    ],
  },

  extra: {
    eas: {
      projectId: '776d6932-9b7b-4c41-825d-dffd68f934c8',
    },
  },

  plugins: [
      ['react-native-maps', { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY }],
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
