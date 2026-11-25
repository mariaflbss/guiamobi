$ErrorActionPreference = 'Stop'

Set-Location (Split-Path -Parent $MyInvocation.MyCommand.Path)

Write-Host 'Substituindo os arquivos corrigidos...'

Copy-Item `
  .\mobile\src\components\MicrophoneButton.tsx `
  C:\Users\Fernanda\test\mobile\src\components\MicrophoneButton.tsx `
  -Force

Copy-Item `
  .\mobile\src\screens\ArrivalScreen.tsx `
  C:\Users\Fernanda\test\mobile\src\screens\ArrivalScreen.tsx `
  -Force

Copy-Item `
  .\mobile\src\navigation\types.ts `
  C:\Users\Fernanda\test\mobile\src\navigation\types.ts `
  -Force

Set-Location C:\Users\Fernanda\test\mobile

Write-Host 'Instalando o módulo nativo de reconhecimento de voz...'
npm install expo-speech-recognition@58.0.1

Write-Host 'Garantindo o config plugin do reconhecimento de voz...'

$configPath = '.\app.config.js'
$config = Get-Content $configPath -Raw

if ($config -notmatch 'expo-speech-recognition') {
  if ($config -match 'plugins\s*:\s*\[') {
    $config = $config -replace '(plugins\s*:\s*\[)', '$1`r`n      ''expo-speech-recognition'','
  }
  elseif ($config -match 'expo\s*:\s*\{') {
    $config = $config -replace '(expo\s*:\s*\{)', '$1`r`n    plugins: [''expo-speech-recognition''],'
  }
  else {
    throw 'Não consegui localizar a configuração expo/plugins em app.config.js.'
  }

  Set-Content $configPath $config -Encoding UTF8
}

Write-Host ''
Write-Host 'Arquivos aplicados.'
Write-Host 'Agora valide com:'
Write-Host '  npx tsc --noEmit'
Write-Host ''
Write-Host 'IMPORTANTE: o expo-speech-recognition é nativo.'
Write-Host 'Expo Go não contém esse módulo. Depois da validação, gere uma nova build Android.'
