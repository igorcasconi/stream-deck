# Stream Deck Android

Painel tipo stream deck para celular Android: botões que abrem apps no PC, CPU/RAM do PC e data/hora.
Funciona só na rede local (LAN). Dois componentes:

- **Agente** (`apps/agent`) — Node.js no PC (macOS; Windows em andamento). Expõe WebSocket na LAN, lista e abre apps, envia métricas.
- **App** (`apps/mobile`) — React Native/Expo no Android 10+ (API 29), paisagem, imersivo, tela sempre ligada.

`packages/shared` contém o protocolo (schemas zod) usado pelos dois.

## Pré-requisitos

- Node **22.12+** (`.nvmrc` fixa 22.16.0 → `nvm use`)
- Celular e PC na **mesma rede Wi-Fi**
- Para gerar o APK: JDK 17 e Android SDK (`ANDROID_HOME`), ou EAS Build

```bash
nvm use
npm install
```

## Agente (PC)

```bash
npm run build -w apps/agent
node apps/agent/dist/agent.js start
```

O terminal mostra um QR code e `Agent listening on <IP>:<porta>`.

- `--port N` — outra porta (padrão: 47821).
- `--host IP` — força o IP anunciado no QR (útil com várias interfaces de rede).
- Identidade (`agentId`, token, porta) fica em `~/Library/Application Support/stream-deck-agent/config.json` (macOS) ou `%APPDATA%\stream-deck-agent\config.json` (Windows). Apagar o arquivo invalida os pareamentos.
- `pair` — mostra o QR de novo sem subir outro agente (útil com o agente em background).

### Iniciar com o sistema

```bash
node apps/agent/dist/agent.js install    # registra e já inicia em background
node apps/agent/dist/agent.js uninstall  # remove o registro
```

- macOS: LaunchAgent `~/Library/LaunchAgents/tech.streamdeck.agent.plist`; log em `~/Library/Logs/stream-deck-agent.log`.
- Windows: valor `StreamDeckAgent` em `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` (sem admin), roda oculto via `launch.vbs`. `uninstall` não encerra o processo atual (finalize `node.exe` ou faça logoff).
- O registro aponta para o caminho atual de `node` e `dist/agent.js`: rode `install` de novo se mover o projeto ou trocar a versão do Node.
- Pare um `start` manual antes do `install` (mesma porta).
- macOS: se o celular não conecta, libere conexões de entrada para `node` em Ajustes do Sistema › Rede › Firewall.

## App (Android)

### Desenvolvimento (dev build)

Com o celular via USB (depuração USB ativa) ou emulador:

```bash
cd apps/mobile
npx expo run:android --device
```

### APK instalável

```bash
cd apps/mobile
npx expo prebuild --platform android --clean
cd android && ./gradlew assembleRelease
adb install -r app/build/outputs/apk/release/app-release.apk
```

O APK release usa a keystore de debug do template — serve para uso pessoal, não para a Play Store.

## Uso

1. Rode o agente no PC.
2. No app, toque **Parear PC** e escaneie o QR. O perfil é criado com o nome do PC.
3. Toque um slot vazio (`+`) e escolha um app da lista. Toque o botão para abrir o app no PC.
4. Long-press no botão → editar rótulo ou remover.
5. Mais de um PC: pareie cada um; alterne pelo seletor no topo. **Configurar** renomeia/exclui o perfil.

## Rede: reserve o IP do PC

O QR guarda o IP do PC. Se o roteador entregar outro IP (DHCP), o app fica offline até re-escanear.
Recomendado: **reserva DHCP** no roteador (vincular o MAC do PC a um IP fixo).

Se o IP mudar mesmo assim: toque **Re-escanear QR** no banner de offline. O app reconhece o mesmo PC
(`agentId`) e atualiza endereço/token **sem perder os botões**.

## Clima (P2)

Dados de clima fornecidos por [Open-Meteo](https://open-meteo.com/) (CC BY 4.0).

## Desenvolvimento

```bash
npm test          # todos os workspaces
npm run typecheck
npm run lint
```

Clone novo: o typecheck do app depende de tipos de rota gerados pelo Expo (`apps/mobile/.expo/types`, ignorado no git) — rode `npx expo start` uma vez em `apps/mobile` antes do `tsc`.

Checklist de validação manual do MVP: [`docs/manual-checklist.md`](docs/manual-checklist.md).
