# Nexo Pessoas — Gerar apps nativos (iOS/Android) com Capacitor

O app já é um **PWA instalável** (funciona no navegador do celular via "Adicionar à tela de início").
Para publicar nas **lojas (App Store / Play Store)** como app nativo, use o Capacitor **na sua máquina**
(o build nativo exige Xcode/Android Studio e não roda no ambiente Emergent).

- **App ID (Bundle ID):** `com.nexopessoas.app`
- **Nome do app:** `Nexo Pessoas`
- Config já criada em: `frontend/capacitor.config.json`
- Ícone/splash de origem: `frontend/resources/icon.png` e `frontend/resources/splash.png`

## Pré‑requisitos
- Node 18+, Yarn
- **Android:** Android Studio + JDK 17
- **iOS:** macOS + Xcode + CocoaPods (`sudo gem install cocoapods`)

## Passo a passo
```bash
cd frontend

# 0) Instalar as dependências do Capacitor (na SUA máquina)
#    Capacitor 8 requer Node >=22. Se usar Node 18/20, instale a linha 6:
yarn add @capacitor/core@latest @capacitor/cli@latest @capacitor/ios@latest @capacitor/android@latest \
         @capacitor/push-notifications@latest @capacitor/splash-screen@latest @capacitor/status-bar@latest
#    (Node 18/20) -> troque "@latest" por "@6"

# 1) Apontar o Capacitor para a URL do backend (ou usar build estático)
#    O app web já usa REACT_APP_BACKEND_URL do .env — mantenha-o apontando para produção.

# 2) Build web
yarn build

# 3) Adicionar plataformas (uma vez)
npx cap add android
npx cap add ios        # só em macOS

# 4) Gerar ícones e splash a partir de resources/
npx @capacitor/assets generate --iconBackgroundColor '#173B67' --splashBackgroundColor '#173B67'

# 5) Copiar o build para as plataformas
npx cap sync

# 6) Abrir nos IDEs
npx cap open android   # Android Studio -> Build > Generate Signed Bundle/APK
npx cap open ios       # Xcode -> Product > Archive -> Distribute App
```

## Notificações push nativas (FCM/APNs)
O Web Push (PWA) já funciona sem configuração extra. Para push **nativo** nas lojas:

**Android (Firebase Cloud Messaging):**
1. Crie um projeto no Firebase e registre o app Android com o package `com.nexopessoas.app`.
2. Baixe `google-services.json` e coloque em `android/app/`.
3. `npx cap sync android`.

**iOS (APNs):**
1. Conta Apple Developer; habilite a capability **Push Notifications** no target do Xcode.
2. Crie uma APNs Key (.p8) no portal Apple. Se usar Firebase, crie o app iOS, adicione
   `GoogleService-Info.plist` e faça upload da APNs Key no Firebase.
3. `npx cap sync ios`.

O app já registra o token nativo automaticamente em `POST /api/push/native-registration`
(veja `frontend/src/lib/nativePush.js`). Falta apenas o backend enviar via FCM/APNs
(funções `send_via_fcm` / `send_via_apns` — a serem plugadas quando você tiver as credenciais).

## Observações
- `capacitor.config.json` já define splash (fundo `#173B67`) e status bar.
- Mantenha o Service Worker/PWA — ele continua servindo o Web Push no navegador.
