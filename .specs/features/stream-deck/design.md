# Stream Deck Android Design

**Spec**: `.specs/features/stream-deck/spec.md`
**Context**: `.specs/features/stream-deck/context.md`
**Status**: Approved (2026-11-23)

---

## Architecture Overview

Monorepo npm workspaces com 3 pacotes. App e agente conversam por um WebSocket na LAN com mensagens JSON tipadas e validadas pelo pacote `shared`. Clima sai direto do celular para Open-Meteo.

```mermaid
graph LR
  subgraph Phone["Android (apps/mobile)"]
    UI[Deck UI / expo-router] --> Store[Zustand stores + MMKV]
    UI --> Conn[ConnectionManager]
    UI --> Weather[WeatherService]
  end
  subgraph PC["Windows / macOS (apps/agent)"]
    WS[WsServer] --> Auth[Auth]
    WS --> Router[MessageRouter]
    Router --> Apps[AppCatalog]
    Router --> Launcher[Launcher]
    Metrics[MetricsSampler] --> WS
    Platform[platform/win | platform/mac] --- Apps
    Platform --- Launcher
  end
  Conn <-- "ws:// LAN, JSON (packages/shared)" --> WS
  Weather -- HTTPS --> OM[Open-Meteo API]
```

### Fluxo principal

```mermaid
sequenceDiagram
  participant A as Agent
  participant M as Mobile
  A->>A: start → gera/carrega agentId+token, escuta porta
  A->>A: imprime QR {v,id,h,p,t}
  M->>M: escaneia QR → cria/atualiza perfil (por agentId)
  M->>A: connect ws://h:p
  M->>A: auth {token}
  A-->>M: auth.ok {agentId, hostname, os}
  loop a cada 2s
    A-->>M: metrics {cpu, memUsed, memTotal}
  end
  M->>A: apps.list {reqId}
  A-->>M: apps.list.result {reqId, apps[]}
  M->>A: app.open {reqId, appId}
  A-->>M: app.open.result {reqId, ok | error}
```

---

## Code Reuse Analysis

Repositório novo (vazio). Reuso vem do projeto irmão `../surf-session` (padrões, não código importado).

### Existing Components to Leverage

| Component | Location | How to Use |
| --- | --- | --- |
| Estrutura Expo Router (`src/app`, `src/features`, `src/components/ui`, `src/hooks`) | `surf-session/src/` | Replicar layout de pastas |
| Config NativeWind (babel, metro, tailwind, `global.css`) | `surf-session/*.config.js` | Copiar e ajustar |
| UI primitives (Button, Card, TextField, Loader) | `surf-session/src/components/ui/` | Copiar como base, tema escuro |
| `tsconfig` com alias `@/*` | `surf-session/tsconfig.json` | Mesmo padrão |
| Regras de AGENTS.md (expo install, CNG, docs versionadas) | `surf-session/AGENTS.md` | Copiar para `apps/mobile` |

### Integration Points

| System | Integration Method |
| --- | --- |
| Open-Meteo Forecast | `GET https://api.open-meteo.com/v1/forecast?latitude&longitude&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1` |
| Open-Meteo Geocoding | `GET https://geocoding-api.open-meteo.com/v1/search?name=&count=5&language=pt&format=json` |
| Windows shell | PowerShell `Get-StartApps` (listagem); `explorer.exe shell:AppsFolder\<AUMID>` (abrir) |
| macOS shell | scan de `.app`; `plutil` (Info.plist); `open -b <bundleId>` (abrir/focar) |

---

## Repository Layout

```
stream-deck-android/
├── package.json              # npm workspaces: apps/*, packages/*
├── tsconfig.base.json
├── packages/shared/          # protocolo + schemas (zod)
│   └── src/{protocol.ts, qr.ts, constants.ts, index.ts}
├── apps/agent/               # Node 22+ / TS, bundle esbuild → dist/agent.js
│   └── src/
│       ├── cli.ts            # start | pair | install | uninstall
│       ├── identity.ts       # agentId + token persistidos
│       ├── network.ts        # escolha do IP LAN
│       ├── server/{ws-server.ts, auth.ts, router.ts}
│       ├── metrics.ts
│       ├── apps/{catalog.ts, launcher.ts}
│       ├── platform/{index.ts, mac/*.ts, win/*.ts}
│       └── autostart/{mac.ts, win.ts}
└── apps/mobile/              # Expo SDK 58
    └── src/
        ├── app/              # rotas: index (deck), pair (scanner), profile/[id], settings
        ├── features/
        │   ├── connection/   # ConnectionManager, useConnection
        │   ├── profiles/     # store + selectors
        │   ├── deck/         # Grid, DeckButton, AppPicker
        │   ├── status-bar/   # Metrics, Clock, WeatherWidget
        │   └── weather/      # service + store
        ├── components/ui/
        ├── lib/storage.ts    # MMKV + adapter Zustand persist
        └── hooks/
```

---

## Components

### packages/shared — Protocol

- **Purpose**: Fonte única de tipos e validação das mensagens app ↔ agente.
- **Location**: `packages/shared/src/`
- **Interfaces**:
  - `ClientMessage` / `AgentMessage` — unions discriminadas por `type`.
  - `parseClientMessage(raw: string): ClientMessage | null` / `parseAgentMessage(raw: string): AgentMessage | null` — zod `safeParse`.
  - `encodePairing(p: PairingPayload): string` / `decodePairing(s: string): PairingPayload | null`.
  - `PROTOCOL_VERSION = 1`, `DEFAULT_PORT = 47821`, `METRICS_INTERVAL_MS = 2000`, `COMMAND_TIMEOUT_MS = 5000`, `AUTH_TIMEOUT_MS = 3000`.
- **Dependencies**: `zod`.
- **Reuses**: —

### Agent — CLI

- **Purpose**: Entrada do agente; despacha subcomandos.
- **Location**: `apps/agent/src/cli.ts`
- **Interfaces**: `start [--port N] [--host IP]`, `pair`, `install`, `uninstall` (P2: `install`/`uninstall`/`pair`).
- **Dependencies**: Identity, WsServer, Autostart, `qrcode` (terminal).
- `pair` com agente já rodando: lê identity + porta do arquivo de config e só imprime QR (não sobe servidor).

### Agent — Identity

- **Purpose**: Gerar e persistir `agentId` (UUID) e `token` (32 bytes base64url) + porta.
- **Location**: `apps/agent/src/identity.ts`
- **Interfaces**: `loadOrCreateIdentity(): Promise<Identity>`
- **Storage**: macOS `~/Library/Application Support/stream-deck-agent/config.json`; Windows `%APPDATA%\stream-deck-agent\config.json`. Permissão 0600 no macOS.

### Agent — Network

- **Purpose**: Escolher IP LAN para o QR.
- **Location**: `apps/agent/src/network.ts`
- **Interfaces**: `pickLanAddress(override?: string): string`
- **Regra**: `os.networkInterfaces()` → IPv4, não `internal`, faixa privada (10/8, 172.16/12, 192.168/16); prioriza 192.168 > 10 > 172; ignora nomes de interfaces virtuais (`vEthernet`, `VirtualBox`, `VMware`, `utun`, `docker`, `bridge`). `--host` sobrescreve.

### Agent — WsServer + Auth + Router

- **Purpose**: Aceitar conexões, autenticar, rotear mensagens, fazer broadcast de métricas para clientes autenticados.
- **Location**: `apps/agent/src/server/`
- **Interfaces**:
  - `createServer({ port, host?, identity, agent, router?, onClientCountChange? }): Promise<Server>` (catalog/launcher entram como handlers do router no T17; métricas via `server.broadcast` no T11) — falha com erro claro se `EADDRINUSE` (exit code 2).
  - Auth: primeira mensagem DEVE ser `auth` em ≤ `AUTH_TIMEOUT_MS`; comparação com `crypto.timingSafeEqual`; falha → `auth.error` + close 4001.
  - Protocolo divergente → `auth.error` (`protocol_mismatch`) + close 4001. Timeout de auth → close 4008.
  - Router: `apps.list` → catalog; `app.open` → launcher; mensagem inválida → `error`.
  - Heartbeat: ping do `ws` a cada 10s; cliente sem pong é encerrado.
- **Dependencies**: `ws`.
- Múltiplos clientes aceitos (mesmo token).

### Agent — MetricsSampler

- **Purpose**: Amostrar CPU/RAM a cada 2s só enquanto houver cliente autenticado.
- **Location**: `apps/agent/src/metrics.ts`
- **Interfaces**: `startSampling(onSample: (m: Metrics) => void): () => void`
- **Regra**: `si.currentLoad().currentLoad` (descarta 1ª amostra); RAM = `si.mem().active` / `total` (evita cache inflar `used`, crítico no macOS).
- **Dependencies**: `systeminformation`.

### Agent — AppCatalog

- **Purpose**: Listar apps instalados com id estável; manter cache em memória para validar `app.open` (allowlist).
- **Location**: `apps/agent/src/apps/catalog.ts` + `platform/*/list-apps.ts`
- **Interfaces**: `list(): Promise<AppEntry[]>` (cache 60s), `get(id): AppEntry | undefined`
- **macOS**: varre `/Applications`, `/Applications/Utilities`, `/System/Applications`, `/System/Applications/Utilities`, `~/Applications` (1 nível + subpastas `*.app`); `plutil -extract CFBundleIdentifier raw` → `id = bundleId`; nome = `CFBundleDisplayName` | `CFBundleName` | nome do arquivo.
- **Windows**: `powershell -NoProfile -Command "Get-StartApps | ConvertTo-Json -Compress"` → `id = AppID` (AUMID; cobre Win32 e UWP); nome = `Name`. Dedup por id; ordena por nome.

### Agent — Launcher

- **Purpose**: Abrir (ou focar) app por id, somente se presente no catálogo.
- **Location**: `apps/agent/src/apps/launcher.ts` + `platform/*/launch.ts`
- **Interfaces**: `open(id: string): Promise<Result<void, LaunchError>>`
- **macOS**: `execFile('open', ['-b', bundleId])` — foca se já aberto (nativo).
- **Windows P1**: `execFile('explorer.exe', ['shell:AppsFolder\\' + aumid])`. Nota: `explorer.exe` retorna exit code 1 mesmo em sucesso → tratar como sucesso; erro só se spawn falhar.
- **Windows P2 (FOCUS)**: antes de abrir, resolve processo do app → janela principal → foco via `koffi` (user32): `ShowWindow(SW_RESTORE)` se minimizada, truque ALT (`keybd_event`) + `AttachThreadInput` + `SetForegroundWindow`. Sem processo ou foco falhou → abre normalmente.
  - Win32: alvo exe derivado do AUMID (path) ou do `.lnk` → `Get-Process` por `Path` → `MainWindowHandle`.
  - UWP: `EnumWindows` + `SHGetPropertyStoreForWindow` (AUMID da janela). **Spike obrigatório** antes de implementar.
- Sempre `execFile` com args em array (sem shell, sem interpolação).

### Agent — Autostart (P2)

- **macOS**: plist `~/Library/LaunchAgents/tech.streamdeck.agent.plist` (`RunAtLoad`, `KeepAlive`), `launchctl bootstrap gui/$UID` / `bootout`. Log em `~/Library/Logs/stream-deck-agent.log` (stdout/stderr, inclui o QR).
- **Windows**: chave `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` valor `StreamDeckAgent` (via `reg add`/`reg delete`), sem admin. Processo iniciado oculto via `wscript.exe` + launcher `%APPDATA%\stream-deck-agent\launch.vbs` (`Run …, 0`). Decidido: `.vbs` em vez de `conhost --headless` (não documentado, ausente em builds antigos do Win10). `install` também inicia o agente na hora; `uninstall` não mata o processo em execução.
- Aprovado: HKCU Run em vez de Task Scheduler (`schtasks /SC ONLOGON` frequentemente exige admin). Spec AUTO-02 atualizado.

### Mobile — Storage

- **Purpose**: Persistência local síncrona.
- **Location**: `apps/mobile/src/lib/storage.ts`
- **Interfaces**: `storage = createMMKV()`; `zustandStorage: StateStorage` (adapter para `persist`).
- **Dependencies**: `react-native-mmkv` v4 + `react-native-nitro-modules`.

### Mobile — Profiles Store

- **Purpose**: CRUD de perfis e botões; perfil ativo.
- **Location**: `apps/mobile/src/features/profiles/store.ts`
- **Interfaces**:
  - `upsertFromPairing(p: PairingPayload, info: AgentInfo): ProfileId` — se `agentId` existe → atualiza host/porta/token; senão cria.
  - `setActive(id)`, `rename(id, name)`, `remove(id)`
  - `addButton(profileId, slot, app)`, `updateButton`, `removeButton`, `moveButton` (P2)
- **Dependencies**: Zustand `persist` + `zustandStorage`. Atualizações imutáveis.

### Mobile — ConnectionManager

- **Purpose**: Uma conexão WS por perfil, autenticação, reconexão, request/response com timeout.
- **Location**: `apps/mobile/src/features/connection/`
- **Interfaces**:
  - `connect(profile)`, `disconnect(profileId)`
  - `request<T>(profileId, msg): Promise<T>` — `reqId` (uuid) + timeout 5s.
  - `useConnection(profileId): { status, metrics }` (Zustand store não persistido).
- **Regras**:
  - Mantém conectado apenas o perfil ativo (outros em `idle`) — economiza bateria e cumpre TEL-02.
  - Backoff: 1s, 2s, 4s… teto 30s, jitter ±20%.
  - `AppState` → `active`: reconecta imediatamente (zera backoff). `NetInfo` sem Wi-Fi → `offline`.
  - Close 4001 (token inválido) → status `unauthorized`, sem retry; UI pede re-scan.
  - Close 4008 (auth não enviado em `AUTH_TIMEOUT_MS`) → erro transitório, segue backoff normal (não é `unauthorized`).
  - Status: `idle | connecting | online | reconnecting | offline | unauthorized`.
- **Dependencies**: WebSocket nativo do RN, `@react-native-community/netinfo`.

### Mobile — Deck (Grid, DeckButton, AppPicker)

- **Purpose**: Renderizar grade do perfil ativo e criar/editar botões.
- **Location**: `apps/mobile/src/features/deck/`
- **Regras**:
  - P1: grade 5×3 fixa, slots por índice; P2: `rows×cols` por perfil + páginas (`FlatList` horizontal `pagingEnabled`) + drag (`react-native-reanimated` + `gesture-handler`).
  - DeckButton: estados `idle | pending | ok | error`; ignora toques em `pending`; `expo-haptics` no resultado; estado ok/erro volta a idle em 1.5s.
  - Offline → botões desabilitados (opacidade).
  - AppPicker: modal com `TextInput` busca + `FlatList` virtualizada; dados via `apps.list`.

### Mobile — Pair Screen

- **Location**: `apps/mobile/src/app/pair.tsx`
- `CameraView` com `barcodeScannerSettings={{ barcodeTypes: ['qr'] }}`; ref trava após 1º scan válido; `decodePairing` → connect + auth → `upsertFromPairing` → volta ao deck.
- Permissão negada → texto explicativo + `Linking.openSettings()`.

### Mobile — Status Bar (Metrics, Clock, Weather)

- **Location**: `apps/mobile/src/features/status-bar/`
- Clock: `Intl.DateTimeFormat('pt-BR')`, 24h; timer alinhado ao próximo minuto.
- Metrics: CPU %, RAM `x.x / y.y GB (z%)`; offline → `—`.
- Weather (P2): temp, ícone por `weather_code` (tabela WMO → ícone), mín/máx; atribuição "Open-Meteo" em Settings.

### Mobile — WeatherService (P2)

- **Location**: `apps/mobile/src/features/weather/`
- `expo-location` (permissão foreground, `getLastKnownPositionAsync` → fallback `getCurrentPositionAsync`); negada → cidade via geocoding, salva no store.
- Refresh 30 min + ao voltar a `active` se stale; falha mantém último valor + `updatedAt`.
- Fetch com `@tanstack/react-query` (`staleTime` 30 min) — mesmo padrão do surf-session.

### Mobile — Deck UX shell

- `app.json`: `orientation: "landscape"`, `userInterfaceStyle: "dark"`, plugins `expo-camera` (texto da permissão), `expo-location`, `expo-navigation-bar` e `expo-status-bar` com `hidden`.
- Root `_layout.tsx`: `useKeepAwake()`, `<StatusBar hidden />`, `useImmersiveMode()` (`NavigationBar.setVisibilityAsync('hidden')` no mount e em `AppState` `active` — `<NavigationBar hidden />` não re-chama o nativo após o Android restaurar a barra), safe-area via `ExpoRoot` (edge-to-edge sempre ativo).

---

## Data Models

```typescript
// packages/shared
type Os = 'windows' | 'macos'

interface PairingPayload { v: 1; id: string; h: string; p: number; t: string }
// QR = JSON.stringify(PairingPayload) — ~120 chars, QR pequeno

interface AgentInfo { agentId: string; hostname: string; os: Os; agentVersion: string }

interface AppEntry { id: string; name: string } // mac: bundleId; win: AUMID

interface Metrics { cpu: number; memUsed: number; memTotal: number; ts: number } // bytes

type ClientMessage =
  | { type: 'auth'; token: string; protocol: 1 }
  | { type: 'apps.list'; reqId: string }
  | { type: 'app.open'; reqId: string; appId: string }
  | { type: 'app.icon'; reqId: string; appId: string } // P3

type AgentMessage =
  | { type: 'auth.ok'; info: AgentInfo }
  | { type: 'auth.error'; reason: 'invalid_token' | 'protocol_mismatch' }
  | { type: 'metrics'; data: Metrics }
  | { type: 'apps.list.result'; reqId: string; apps: AppEntry[] }
  | { type: 'app.open.result'; reqId: string; ok: true }
  | { type: 'app.open.result'; reqId: string; ok: false; error: 'not_found' | 'launch_failed' }
  | { type: 'app.icon.result'; reqId: string; png: string | null } // base64, P3
  | { type: 'error'; reqId?: string; message: string }
```

```typescript
// apps/mobile (persistido em MMKV)
interface DeckButton { id: string; appId: string; appName: string; label?: string }

interface Profile {
  id: string            // uuid local
  agentId: string       // chave de dedupe no re-scan
  name: string          // default = hostname
  os: Os
  host: string
  port: number
  token: string
  grid: { rows: number; cols: number }        // P1 fixo 3×5
  pages: (DeckButton | null)[][]              // P1: 1 página, 15 slots
  createdAt: number
}

interface ProfilesState { profiles: Record<string, Profile>; activeId: string | null }

interface WeatherSettings { mode: 'gps' | 'city'; city?: { name: string; lat: number; lon: number } }
```

**Relationships**: `Profile.agentId` ↔ `AgentInfo.agentId` (1:1). `DeckButton.appId` ↔ `AppEntry.id` do agente do perfil.

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| --- | --- | --- |
| QR inválido | `decodePairing` → null | Toast "QR não reconhecido" |
| Token inválido | close 4001, sem retry | Perfil "não autorizado" + "Re-escanear QR" |
| Agente fora do ar / IP mudou | backoff até 30s | Barra "reconectando…"; botões desabilitados; ação re-scan |
| Sem Wi-Fi (NetInfo) | pausa retries | Todos perfis offline; reconecta ao voltar |
| `app.open` id fora do catálogo | `not_found` | Botão vermelho + toast "App não encontrado no PC" |
| Spawn falha | `launch_failed` | Botão vermelho |
| Sem resposta em 5s | timeout no `request` | Botão vermelho "timeout" |
| Porta ocupada no agente | log + exit 2 | Mensagem no terminal com porta e flag `--port` |
| `Get-StartApps` indisponível | fallback: varrer `.lnk` de `%ProgramData%` e `%APPDATA%\...\Start Menu\Programs` | Lista sem UWP |
| Clima falha | mantém último valor | Mostra "atualizado às HH:mm" |
| Permissão câmera negada | tela explicativa | Botão "Abrir configurações" |

---

## Tech Decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| Expo SDK | 58 (RN 0.88, minSdk 24) | Suporta Android 10+; New Architecture obrigatória (ok para mmkv v4) |
| Monorepo | npm workspaces | surf-session usa npm; Expo SDK 52+ configura Metro para monorepo automaticamente |
| Validação de protocolo | zod no `shared` | Mensagens vêm da rede; tipos + runtime check em um lugar |
| Auth | token na 1ª mensagem (não header/query) | Funciona com WebSocket do RN sem depender de headers; não vaza em logs de URL |
| RAM | `mem.active / mem.total` | `used` inclui cache (≈100% no macOS) |
| Windows listagem/abertura | `Get-StartApps` + `shell:AppsFolder\<AUMID>` | Um id cobre Win32 e UWP; resolve open question do interview |
| Windows foco (P2) | `koffi` → user32 | `SetForegroundWindow` sozinho falha em processo background; koffi tem binários prontos |
| macOS abrir/focar | `open -b <bundleId>` | Foca nativamente; bundleId estável mesmo se app mudar de pasta |
| Conexões ativas | só perfil ativo | Economia de bateria; spec só exige métricas do ativo |
| Empacotamento do agente | MVP: `node dist/agent.js` (Node 22+ instalado), bundle esbuild | SEA é viável (Node 26) mas addon nativo (koffi) complica; adiar para depois do MVP |
| QR no terminal | `qrcode` (`toString` type terminal) | Mantido; mesma lib serve PNG se precisar |
| Ícones (P3) | mac: JXA `NSWorkspace.iconForFile` → PNG; win: `IShellItemImageFactory` via `shell:AppsFolder\<AUMID>` | `.icns` falta em apps com `Assets.car` (macOS 26); `ExtractAssociatedIcon` só 32px e não cobre UWP |
| Clima | Open-Meteo sem chave | Uso pessoal = não comercial; atribuição CC BY 4.0 nas Settings |
| Transporte | `ws://` sem TLS; cleartext liberado no APK release via `expo-build-properties` (`usesCleartextTraffic`) | Android ≥ 9 bloqueia cleartext por padrão e network security config não aceita faixas de IP. Risco aceito: token trafega em claro na LAN (sniffing no mesmo Wi-Fi o captura) |

---

## Risks & Spikes

| Risk | Mitigation |
| --- | --- |
| Cobertura de `Get-StartApps` (Win32 vs UWP) não documentada oficialmente | Spike Windows no início do agente: rodar em Win 10/11, validar ids e abertura |
| Foco de janela UWP no Windows | Spike antes de FOCUS; fallback = relançar AUMID |
| NativeWind v4 com Expo SDK 58 / RN 0.88 | Verificar compatibilidade no setup; fallback `StyleSheet` |
| Barras do Android reaparecem com swipe (comportamento de `hidden` não documentado) | Testar em aparelho Android 10 real; re-aplicar `hidden` no `AppState active` |
| Android 16 ignora orientação em telas ≥ 600dp | Alvo é celular; tablets fora do escopo |
| Agente sem binário: exige Node instalado no PC | README com pré-requisito; SEA vai para Deferred Ideas |
