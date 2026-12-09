# Arquitetura do GuiaMobi

Este documento apresenta a arquitetura técnica do GuiaMobi, descrevendo a organização do aplicativo mobile, da API, do banco de dados e das principais integrações utilizadas pelo sistema.

## Visão geral

O GuiaMobi utiliza uma arquitetura dividida principalmente em duas aplicações:

```text
┌──────────────────────────────┐
│           MOBILE             │
│      React Native + Expo     │
│                              │
│  Telas · Componentes · Hooks │
│  Serviços · Estado · i18n    │
└──────────────┬───────────────┘
               │
               │ HTTP / REST
               ▼
┌──────────────────────────────┐
│             API              │
│      Node.js + TypeScript    │
│                              │
│  Autenticação · Rotas        │
│  POIs · Usuários · Viagens   │
│  Histórico · Relatórios      │
└──────────────┬───────────────┘
               │
               ▼
┌──────────────────────────────┐
│          PostgreSQL          │
│       Persistência de dados  │
└──────────────────────────────┘
```

Além da comunicação entre mobile, API e banco de dados, o sistema utiliza serviços e fontes externas para fornecer informações de transporte, mapas, pontos de interesse, voz e envio de e-mails.

## Componentes

### Mobile

O aplicativo mobile é responsável pela interface utilizada pelo usuário e pela interação com os recursos do dispositivo.

Principais responsabilidades:

- apresentação das telas;
- navegação entre funcionalidades;
- interação com localização e mapas;
- reconhecimento de voz;
- reprodução de orientações por voz;
- gerenciamento de favoritos e histórico;
- acompanhamento da viagem;
- alertas e feedback;
- comunicação com a API.

Tecnologias principais:

- React Native
- Expo
- TypeScript
- React Navigation
- React Native Maps
- Expo Speech Recognition
- Expo Calendar

### API

A API centraliza as regras de negócio e a comunicação com os serviços externos.

Entre suas responsabilidades estão:

- autenticação e gerenciamento de usuários;
- recuperação de senha;
- gerenciamento de viagens;
- consulta de transporte;
- consulta de pontos de interesse;
- persistência de dados;
- histórico;
- relatórios;
- integração com serviços externos.

Tecnologias principais:

- Node.js
- TypeScript
- API REST
- PostgreSQL

## Organização do código

### Mobile

```text
mobile/
└── src/
    ├── components/
    ├── hooks/
    ├── locales/
    ├── screens/
    ├── services/
    └── utils/
```

A organização separa a interface, a lógica reutilizável, os serviços de comunicação e funções auxiliares.

### API

```text
api/
└── src/
    ├── modules/
    ├── integrations/
    └── ...
```

A API utiliza uma organização por módulos, mantendo funcionalidades relacionadas agrupadas e separando as integrações externas da lógica principal da aplicação.

## Comunicação entre as camadas

O aplicativo mobile não acessa diretamente o banco de dados.

O fluxo principal é:

```text
Usuário
   │
   ▼
Aplicativo Mobile
   │
   │ Requisição HTTP
   ▼
API
   │
   ├──────────────► PostgreSQL
   │
   ├──────────────► GTFS / transporte
   │
   ├──────────────► OpenStreetMap / Overpass
   │
   ├──────────────► Google Maps
   │
   ├──────────────► Serviço de voz
   │
   └──────────────► Serviço de e-mail
```

Essa separação permite que as regras de negócio e o acesso aos dados permaneçam concentrados na API, enquanto o aplicativo mobile fica responsável principalmente pela experiência do usuário.

## Principais integrações

### GTFS

Os dados de transporte público são utilizados para consultar informações relacionadas a:

- linhas;
- paradas;
- trajetos;
- horários.

O processamento dessas informações permite que o aplicativo apresente opções de transporte e acompanhe a viagem.

### OpenStreetMap / Overpass

Os dados do OpenStreetMap são utilizados para localizar pontos de interesse próximos ao usuário.

Entre as categorias utilizadas pelo GuiaMobi estão:

- hospitais;
- clínicas;
- farmácias;
- dentistas;
- bancos;
- praças.

Quando disponível, o nome do estabelecimento é utilizado para apresentar a informação ao usuário durante a navegação.

### Google Maps

O Google Maps é utilizado nos recursos relacionados à visualização cartográfica e localização no aplicativo.

### Voz

O GuiaMobi utiliza recursos de reconhecimento e síntese de voz para permitir interações por áudio e fornecer orientações durante a viagem.

O reconhecimento de fala é utilizado para transformar a entrada de voz em texto em funcionalidades que possuem entrada por linguagem natural.

A síntese de voz é utilizada para transformar informações da viagem em orientações auditivas.

### PostgreSQL

O PostgreSQL é responsável pela persistência das informações utilizadas pela API.

Entre os dados relacionados ao sistema estão informações de usuários, viagens, histórico e outros registros necessários às funcionalidades da aplicação.

### E-mail

O serviço de e-mail é utilizado principalmente em funcionalidades relacionadas à conta do usuário, como recuperação de senha.

## Fluxo de uma viagem

O fluxo principal de uma viagem pode ser representado da seguinte maneira:

```text
┌───────────────┐
│   Origem      │
│   e destino   │
└───────┬───────┘
        │
        ▼
┌───────────────┐
│ Busca de rota │
│ e linhas      │
└───────┬───────┘
        │
        ▼
┌───────────────┐
│ Escolha da    │
│ rota          │
└───────┬───────┘
        │
        ▼
┌────────────────────┐
│ Início da viagem   │
└─────────┬──────────┘
          │
          ▼
┌────────────────────┐
│ Localização em     │
│ tempo real         │
└─────────┬──────────┘
          │
          ├──────────────► Próximas paradas
          │
          ├──────────────► Orientações por voz
          │
          ├──────────────► Alertas de proximidade
          │
          ├──────────────► Pontos de interesse
          │
          └──────────────► Recálculo de rota
          │
          ▼
┌────────────────────┐
│ Chegada ao destino │
└─────────┬──────────┘
          │
          ▼
┌────────────────────┐
│ Avaliação /        │
│ relatório da viagem│
└────────────────────┘
```

## Pontos de interesse

A funcionalidade de POIs funciona a partir da combinação entre localização do usuário e dados externos.

De forma simplificada:

```text
Localização do usuário
          │
          ▼
      API de POI
          │
          ▼
Dados do OpenStreetMap
          │
          ▼
Categorias e nomes
          │
          ▼
API
          │
          ▼
Mobile
          │
          ├── Exibe no mapa
          └── Anuncia por voz
```

O sistema também utiliza regras de proximidade para definir quando um ponto deve aparecer no mapa e quando deve ser anunciado durante a viagem.

## Navegação e localização

Durante uma viagem, o aplicativo utiliza a localização do dispositivo para acompanhar o deslocamento do usuário.

A posição atual é utilizada em conjunto com as informações da rota para:

- identificar a posição do usuário;
- determinar a próxima parada;
- acompanhar o progresso;
- identificar proximidade do destino;
- gerar alertas;
- detectar situações que podem exigir recálculo;
- identificar pontos de interesse próximos.

## Acessibilidade na arquitetura

A acessibilidade não está concentrada em uma única camada.

Ela aparece em diferentes partes do sistema:

```text
Mobile
 │
 ├── Interface acessível
 ├── Leitores de tela
 ├── Reconhecimento de voz
 ├── Síntese de voz
 ├── Vibração
 ├── Alertas
 └── Modos de visualização
       │
       ▼
      API
       │
       ├── Dados de transporte
       ├── Informações de localização
       └── Pontos de interesse
```

Dessa forma, recursos de acessibilidade dependem tanto da interface quanto das informações processadas pelo sistema.

## Deploy

A infraestrutura do projeto é separada entre a aplicação mobile e os serviços de backend.

A API é hospedada na plataforma **Render**, utilizando PostgreSQL para persistência.

O aplicativo Android possui um fluxo de build automatizado utilizando **GitHub Actions**, responsável pela geração da versão instalável do aplicativo.

```text
GitHub
  │
  ├── mobile
  │
  └── api
       │
       ▼
   GitHub Actions
       │
       ▼
     APK Android
```

## Resumo da arquitetura

```text
                    ┌──────────────────┐
                    │      Usuário     │
                    └────────┬─────────┘
                             │
                             ▼
                    ┌──────────────────┐
                    │      Mobile      │
                    │ React Native/Expo │
                    └────────┬─────────┘
                             │
                         HTTP/REST
                             │
                             ▼
                    ┌──────────────────┐
                    │       API        │
                    │ Node.js/TS       │
                    └───────┬──────────┘
                            │
            ┌───────────────┼────────────────┐
            │               │                │
            ▼               ▼                ▼
       PostgreSQL      Serviços externos   Dados GTFS
                            │
                 ┌──────────┼───────────┐
                 │          │           │
                 ▼          ▼           ▼
             OSM/POI    Google Maps    Voz/E-mail
```

## Objetivo da arquitetura

A arquitetura do GuiaMobi foi organizada para separar a experiência do usuário das regras de negócio e da persistência de dados.

Essa divisão facilita a manutenção do sistema, permite a evolução independente do aplicativo e da API e mantém as integrações externas concentradas nos pontos responsáveis por cada serviço.
