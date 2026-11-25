const baseConfig = require('./app.json');

module.exports = {
  ...baseConfig.expo,

  extra: {
    eas: {
      projectId: '776d6932-9b7b-4c41-825d-dffd68f934c8',
    },
  },

  android: {
    ...baseConfig.expo.android,
    package: 'com.guiamobi.acessivel',
    googleServicesFile: './google-services.json',
  },

  plugins: [
      [
        'expo-camera',
        {
          cameraPermission:
            'O GuiaMobi precisa acessar a cÃ¢mera para ler o QR Code da parada.',
          barcodeScannerEnabled: true,
          recordAudioAndroid: false,
        },
      ],
    [
      'expo-location',
      {
        locationAlwaysAndWhenInUsePermission:
          'Usamos sua localização para sugerir sua origem e calcular rotas de transporte público.',
      },
    ],
    [
      'expo-speech-recognition',
      {
        microphonePermission:
          'O GuiaMobi precisa acessar o microfone para reconhecer sua voz.',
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

