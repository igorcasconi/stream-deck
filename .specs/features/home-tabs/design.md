# Home Tabs Design

**Spec**: `.specs/features/home-tabs/spec.md`
**Context**: `.specs/features/home-tabs/context.md`
**Status**: Approved

---

## Architecture Overview

Três camadas mudam:

1. **Shared (protocolo)** — mensagens novas, aditivas: push `audio.state` / `media.state`; requests `audio.mute` / `media.command` (convenção `${type}.result` do `ResponseFor`).
2. **Agente (Mac)** — dois serviços novos ligados ao mesmo "client gate" das métricas (só rodam com ≥1 cliente autenticado): `AudioMonitor` (polling `osascript` 2 s) e `MediaWatcher` (processo `media-control stream`). Ao entrar cliente novo, o agente re-broadcasta o último snapshot.
3. **Mobile** — rotas viram `(tabs)` com header global + tabs headless do `expo-router/ui` (tab bar custom com blur fora do alvo de blur). Store de conexão ganha `history`, `audio`, `media`.

```mermaid
graph LR
  subgraph Mac agent
    MC[media-control stream<br/>/usr/bin/perl + adapter] -->|JSON lines diff| MW[MediaWatcher]
    OSA[osascript get volume settings] -->|poll 2s| AM[AudioMonitor]
    MW -->|media.state| SRV[ws-server.broadcast]
    AM -->|audio.state| SRV
    MET[metrics sampler] -->|metrics| SRV
    SRV -->|audio.mute / media.command| RT[router handlers]
    RT --> AM
    RT -->|media-control toggle/next/prev| MC2[media-control CLI]
  end
  SRV <-->|WebSocket| CM[connection-manager]
  subgraph Mobile
    CM --> ST[connection store<br/>metrics, history, audio, media]
    ST --> HOME["(tabs)/index — Início"]
    ST --> APPS["(tabs)/apps — deck"]
    HOME -->|request| CM
  end
```

### Spike (concluído 2026-11-24)

- `brew install media-control` (0.9.0, bottle `arm64_tahoe`, 269 KB, BSD-3) → `media-control test` exit 0 no macOS 26.5.
- `get` com YouTube no Chrome: `title`, `artist`, `album`, `bundleIdentifier` (`com.google.Chrome`), `duration` (s), `elapsedTime` (s), `timestamp` (ISO, resolução de segundo), `playbackRate`, `playing`, `artworkData` (base64 JPEG, ~17,5 K chars), `artworkMimeType`, `contentItemIdentifier`, `supportedCommands`.
- `stream`: linhas `{"type":"data","diff":false,"payload":{…full}}`, depois `{"diff":true,"payload":{…só campos alterados}}`. Pausar gerou `{playing:false}` + `{playbackRate:0, elapsedTime, timestamp, contentItemIdentifier}` — **`contentItemIdentifier` muda em play/pause**, não serve como id de faixa.
- Comandos: `media-control toggle-play-pause | next-track | previous-track` funcionaram.

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --- | --- | --- |
| `createMetricsGate` | `apps/agent/src/commands/start.ts` | Generalizar para `createClientGate(start)`; métricas, áudio e mídia usam o mesmo gate |
| `server.broadcast` / `onClientCountChange` | `apps/agent/src/server/ws-server.ts` | Push dos estados; contagem crescente dispara re-broadcast do snapshot (sem mudar ws-server) |
| `router.register` | `apps/agent/src/server/router.ts` | Handlers `audio.mute`, `media.command` |
| `platformApps` pattern | `apps/agent/src/platform/index.ts` | `platformControls(platform)` com stubs Windows |
| `catalog.find` | `apps/agent/src/apps/catalog.ts` | Nome do app de origem a partir do `bundleIdentifier` (ids do catálogo Mac = bundle id) |
| `createLimiter` / execFile helpers | `packages/shared/src/limit.ts`, `platform/mac/*` | Padrão de `execFile` com timeout |
| `connectionManager.request` + `ResponseFor` | `apps/mobile/src/features/connection/connection-manager.ts` | Requests novas tipadas automaticamente |
| `handleMessage` switch | idem | Novos cases `audio.state`, `media.state` |
| `useConnectionStore` / `selectConnection` | `apps/mobile/src/features/connection/store.ts` | Campos `history`, `audio`, `media` |
| `useLaunchApp` (pending + haptics) | `apps/mobile/src/features/deck/use-launch-app.ts` | Padrão para `useMediaCommand` / `useToggleMute` |
| `formatPercent`, `formatMemory` | `apps/mobile/src/features/status-bar/format.ts` | Valores atuais nos cards |
| `StatusBar`, `ProfileSwitcher`, `ConnectionBanner`, `EmptyState` | `features/status-bar`, `features/profiles`, `features/connection/components` | Header global sem alteração |
| `Deck` (corpo de `app/index.tsx`) | `apps/mobile/src/app/index.tsx` | Move para `(tabs)/apps.tsx` |
| `expo-symbols` (já instalado) | — | Ícones Material Symbols no Android (`home`, `grid_view`, `mic_off`, `volume_off`, `skip_next`, `play_arrow`…) — dispensa `@expo/vector-icons` |

### Integration Points

| System | Integration Method |
| --- | --- |
| `media-control` (Homebrew) | `child_process.spawn` (stream) + `execFile` (comandos), caminho absoluto resolvido |
| macOS volume | `osascript -e 'get volume settings'` / `set volume output muted` / `set volume input volume N` |
| `expo-blur` (novo) | `BlurTargetView` em volta do `TabSlot`; `BlurView blurTarget blurMethod="dimezisBlurViewSdk31Plus"` na tab bar |
| `react-native-svg` (novo) | `Svg` + `Path` nos gráficos |
| `expo-router/ui` | `Tabs`, `TabSlot`, `TabList`, `TabTrigger asChild` (headless) |

Deps novas (mobile): `npx expo install expo-blur react-native-svg` → **novo dev build** (`npx expo run:android --device`).

---

## Components

### Shared — `packages/shared/src/protocol.ts`

- **Purpose**: schemas zod das mensagens novas.
- **Interfaces**:
  - `audioStateSchema = { outputMuted: boolean, inputMuted: boolean | null }` (`null` = sem dispositivo de entrada / volume indisponível)
  - `mediaStateSchema = { title, artist: string|null, album: string|null, appName: string, durationSec: number|null, elapsedSec: number, elapsedAt: number /* epoch ms */, playing: boolean }`
  - Client: `{type:'audio.mute', reqId, target:'input'|'output', muted:boolean}`, `{type:'media.command', reqId, command:'toggle'|'next'|'previous'}`
  - Agent: `{type:'audio.state', state}`, `{type:'media.state', media: MediaState|null, artwork?: {mime, data}|null}` — `artwork` ausente = manter a atual; `null` = sem capa.
  - Agent results: `{type:'audio.mute.result', reqId, state}`, `{type:'media.command.result', reqId, ok:true}`.
- `PROTOCOL_VERSION` permanece 1: mudança aditiva, app e agente atualizados juntos; mensagem desconhecida já é descartada pelo `parseAgentMessage` (retorna null).

### Agent — `apps/agent/src/client-gate.ts`

- **Purpose**: roda um serviço só enquanto há cliente autenticado (extraído de `createMetricsGate`).
- **Interfaces**: `createClientGate(start: () => () => void): { update(count: number): void; stop(): void }`
- **Reuses**: lógica atual de `createMetricsGate` (move, sem mudar comportamento).

### Agent — `apps/agent/src/platform/mac/volume.ts`

- **Purpose**: ler/alterar volume via `osascript`.
- **Interfaces**:
  - `readVolume(): Promise<{ outputMuted: boolean; inputVolume: number | null }>` — parse de `output muted:false, input volume:31` (`missing value` → null)
  - `setOutputMuted(muted: boolean): Promise<void>`
  - `setInputVolume(level: number): Promise<void>`
- **Reuses**: padrão `execFile` com timeout dos outros módulos `platform/mac`.

### Agent — `apps/agent/src/audio/audio-monitor.ts`

- **Purpose**: estado de mute (com semântica de "mute de microfone") + polling + comandos.
- **Interfaces**:
  - `createAudioMonitor(volume: VolumeApi, onChange: (s: AudioState) => void, opts?: { intervalMs = 2000; defaultInputLevel = 50 })`
  - `.start(): () => void` (para o gate; polling encadeado com setTimeout como `startSampling`)
  - `.snapshot(): AudioState | null`
  - `.setMuted(target, muted): Promise<AudioState>` — saída: `setOutputMuted`; entrada: guarda `inputVolume` atual (> 0) em memória e seta 0; desmutar restaura guardado ou `defaultInputLevel`. Após comando, relê e emite.
- **Regra**: `inputMuted = inputVolume === 0`; `onChange` só quando o estado difere do anterior.
- **Pure helper**: `toAudioState(volume)`.

### Agent — `apps/agent/src/media/stream-state.ts` (pure)

- **Purpose**: aplicar linhas do `stream` e mapear para `MediaState`.
- **Interfaces**:
  - `applyStreamLine(current: RawNowPlaying | null, line: unknown): RawNowPlaying | null` — `diff:false` substitui, `diff:true` faz merge (`null` remove chave); payload vazio/sem `title` → null.
  - `toMediaState(raw, appName: string): MediaState` — `elapsedAt = Date.parse(timestamp)`; `duration` não finito → null (bug #28 do adapter).
  - `artworkKey(raw)` — `title|artist|album` + tamanho do `artworkData`; muda → enviar `artwork`.

### Agent — `apps/agent/src/media/media-watcher.ts`

- **Purpose**: processo `media-control stream` + comandos + snapshot.
- **Interfaces**:
  - `createMediaWatcher({ bin: string | null, appName: (bundleId) => Promise<string>, onChange: (msg: MediaStateMessage) => void, spawn?, log? })`
  - `.start(): () => void` — spawn `media-control stream`; lê linhas (readline); on exit inesperado → retry com backoff (1 s → 30 s), nunca loop apertado; stop mata com SIGTERM.
  - `.snapshot(): MediaStateMessage` — estado atual **com** artwork (para cliente novo).
  - `.command(cmd): Promise<void>` — `execFile(bin, ['toggle-play-pause'|'next-track'|'previous-track'])`.
- **Binário**: `resolveMediaControl()` procura `/opt/homebrew/bin/media-control`, `/usr/local/bin/media-control` e `PATH` (LaunchAgent tem PATH mínimo). Ausente → watcher inerte (`media: null`), log uma vez, `media.command` responde `error`.
- **Artwork**: se `artworkData.length > 100_000` chars → redimensiona com `sips -Z 256` antes de enviar; senão envia como veio (spike: ~17 K).

### Agent — wiring `commands/start.ts` + `server/handlers.ts`

- `registerControlHandlers(router, { audio, media })`: `audio.mute` → `{type:'audio.mute.result', reqId, state}`; `media.command` → `{type:'media.command.result', reqId, ok:true}`; erros viram `error` pelo router.
- `onClientCountChange(count)`: atualiza os três gates; se `count` cresceu, broadcast de `audio.snapshot()` e `media.snapshot()` (quando existirem).
- `platform/index.ts`: `platformControls(platform)` → Mac real; Windows `{ volume: null, mediaBin: null }` (handlers respondem `error`, nada é emitido).

### Mobile — rotas

- `src/app/(tabs)/_layout.tsx` — sem perfil → `EmptyState`. Senão: header global (`StatusBar`, `ProfileSwitcher`, `ConnectionBanner`) + `Tabs` headless (`expo-router/ui`): `<BlurTargetView ref={target} style={{flex:1}}><TabSlot /></BlurTargetView>` e `<TabList asChild><FloatingTabBar target={target}>…TabTrigger name="index" href="/" / name="apps" href="/apps"…</FloatingTabBar></TabList>`.
- `src/app/(tabs)/index.tsx` — `HomeScreen`.
- `src/app/(tabs)/apps.tsx` — corpo atual do `Deck` (sem header, que subiu para o layout).
- `src/app/index.tsx` — removido (substituído por `(tabs)/index.tsx`). Stack raiz inalterado; `pair`, `settings`, `profile/[id]` continuam por cima.
- Regenerar typed routes (`CI=1 npx expo start --port 8099` breve).

### Mobile — `features/tabs/floating-tab-bar.tsx` + `tab-button.tsx`

- **Purpose**: pílula vidro centralizada.
- `FloatingTabBar`: `View` absoluta (`bottom: 12`, `alignSelf: 'center'`), `borderRadius: 999`, `overflow: 'hidden'`, borda 1px `rgba(255,255,255,0.15)`; dentro `BlurView blurTarget={target} blurMethod="dimezisBlurViewSdk31Plus" intensity≈40 tint="dark"` + camada `rgba(255,255,255,0.08)`; `flex-row`.
- `TabButton` (recebe `TabTriggerSlotProps`: `isFocused`, `onPress`): `SymbolView name={{ android: 'home' | 'grid_view' }} size={24}`, padding 20/12, ativo = ícone branco sobre pílula `bg-white/20`, inativo = `neutral-400`; `accessibilityRole="tab"`, `accessibilityState={{ selected: isFocused }}`, label "Início"/"Apps".
- `TAB_BAR_SPACE` (altura + margem) exportado → `paddingBottom` das duas telas.
- Renderizada **depois** do `TabSlot` (caveat do expo-blur: BlurView antes de conteúdo dinâmico não atualiza).

### Mobile — store de conexão (`features/connection/store.ts`)

- `ProfileConnection` ganha `history: Metrics[]`, `audio: AudioState | null`, `media: MediaView | null` (`MediaView = MediaState & { artwork: {mime,data} | null }`).
- `setMetrics` também faz `history: appendSample(history, metrics, HISTORY_WINDOW_MS)`.
- `setAudio(id, state)`, `setMedia(id, media, artwork?)` (artwork ausente mantém a anterior).
- `reset` limpa `metrics`, `audio`, `media`; **mantém `history`** (gráfico congelado esmaecido; amostras velhas caem pela janela).
- `features/metrics/history.ts` (pure): `HISTORY_WINDOW_MS = 60_000`; `appendSample(list, sample, windowMs)` → mantém `ts > sample.ts - windowMs`.
- `connection-manager.handleMessage`: cases `audio.state` → `setAudio`; `media.state` → `setMedia`.
- Hooks: `useMetricsHistory(id)`, `useAudioState(id)`, `useMediaState(id)` (seletores finos, como `useConnectionStatus`).

### Mobile — Início (`features/home/`)

- `chart-path.ts` (pure): `areaPath(values: number[], width, height, max = 100): string` — pontos igualmente espaçados pela janela de 30 amostras, fecha na base.
- `area-chart.tsx`: `Svg` + `Path` (área com opacidade + linha), cor por prop.
- `metric-card.tsx`: título, valor atual (`formatPercent` / `formatMemory`), `AreaChart`; `dimmed` → opacidade 0,4. RAM em % = `memUsed / memTotal * 100`.
- `use-progress.ts`: `elapsed = playing ? elapsedSec + (now - elapsedAt)/1000 : elapsedSec`, clamp em `durationSec`; tick 1 s só enquanto `playing` e tela focada.
- `media-card.tsx`: capa (`Image` data URI, memo como `AppIcon`; fallback `SymbolView music_note`), título, artista, `appName`, barra de progresso, botões anterior / play-pause / próxima (`useMediaCommand`). `media === null` → "Nada tocando", controles desabilitados.
- `mute-button.tsx`: ícone `mic`/`mic_off`, `volume_up`/`volume_off`; mutado = `bg-red-600`; `inputMuted === null` ou offline → desabilitado.
- `use-media-command.ts`, `use-toggle-mute.ts`: `connectionManager.request` + haptic de erro; estado exibido vem sempre do store (`audio.mute.result` também atualiza via `setAudio`).
- `home-screen.tsx`: linha 1 = dois `MetricCard`; linha 2 = `MediaCard` (flex-1) + coluna com dois `MuteButton`.

### Mobile — grade

- `profiles/store.ts`: `GRID = { rows: 2, cols: 4 }`. `SLOT_COUNT` segue derivado. Perfis persistidos mantêm `grid` salvo (sem migração). `GRID_LIMITS` inalterado.

---

## Data Models

```typescript
// shared
type AudioState = { outputMuted: boolean; inputMuted: boolean | null }
type MediaState = {
  title: string
  artist: string | null
  album: string | null
  appName: string
  durationSec: number | null
  elapsedSec: number
  elapsedAt: number // epoch ms of elapsedSec
  playing: boolean
}
type Artwork = { mime: string; data: string } // base64

// agent (raw adapter payload, subset)
type RawNowPlaying = {
  title: string
  artist?: string | null
  album?: string | null
  bundleIdentifier: string
  duration?: number
  elapsedTime?: number
  timestamp?: string
  playing: boolean
  artworkData?: string
  artworkMimeType?: string
}

// mobile
type MediaView = MediaState & { artwork: Artwork | null }
interface ProfileConnection {
  status: ConnectionStatus
  metrics: Metrics | null
  info: AgentInfo | null
  history: Metrics[]
  audio: AudioState | null
  media: MediaView | null
}
```

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| --- | --- | --- |
| `media-control` não instalado | `bin = null`, log único, watcher inerte; `media.command` → `error` | Card "Nada tocando" |
| `stream` morre / stderr | Log; retry backoff 1 s→30 s enquanto houver cliente | Card some por alguns s, volta sozinho |
| Linha JSON inválida | Ignorada (log debug) | Nenhum |
| `duration` infinito / ausente | `durationSec: null` | Barra de progresso oculta |
| `osascript` falha no poll | Mantém último estado, tenta no próximo tick | Nenhum |
| `audio.mute` falha | Router responde `error`; app haptic de erro | Botão mantém estado anterior |
| Sem dispositivo de entrada | `inputMuted: null` | Botão de mic desabilitado |
| Agente reiniciado com mic mutado | Nível guardado perdido → restaura `defaultInputLevel` (50) | Mic volta em 50% |
| Mensagem de perfil inativo | Guardada por perfil no store | Nenhum |
| Agente antigo (sem mensagens novas) | `audio`/`media` ficam `null` | Card vazio, mutes desabilitados |

---

## Tech Decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| Distribuição do adapter | Dependência Homebrew `media-control`, resolvida por caminho absoluto | Bottle pronto p/ Tahoe arm64; vendorizar exigiria build cmake + empacotar framework. Ausente = degrada para "Nada tocando" |
| Leitura de mídia | `stream` (push com diff) em vez de polling `get` | Sem latência, sem custo de perl a cada 2 s; diff já vem pronto |
| Id de faixa p/ capa | `title|artist|album` + tamanho do artwork | `contentItemIdentifier` muda em play/pause (spike) |
| Mute de mic | `input volume 0` + restaurar | macOS não tem mute de entrada via AppleScript |
| Estado ao conectar | Re-broadcast do snapshot quando a contagem de clientes cresce | Evita mudar `ws-server`; duplicata para clientes já conectados é idempotente |
| Gate de serviços | `createClientGate` genérico | DRY com métricas; nada roda sem cliente |
| Tabs | Headless `expo-router/ui` | Permite `TabSlot` dentro do `BlurTargetView` e tab bar fora dele (exigência do expo-blur no Android); JS `<Tabs tabBar>` renderizaria a barra dentro do alvo |
| Blur Android | `blurMethod="dimezisBlurViewSdk31Plus"` | Default `'none'` não borra; Sdk31Plus usa RenderNode (Android 12+), fallback translúcido abaixo |
| Ícones | `expo-symbols` (Material Symbols no Android) | Já instalado; `@expo/vector-icons` não instalado e marcado como a ser descontinuado |
| Gráfico | `Path` SVG próprio | 2 gráficos simples; sem lib de chart |
| Histórico | No store de conexão, mantido no `reset` | Gráfico congelado esmaecido offline; janela por `ts` descarta antigos |
| `PROTOCOL_VERSION` | Mantém 1 | Mudança aditiva; mensagens desconhecidas já são descartadas |

---

## Risks

- Adapter usa brecha (`/usr/bin/perl` com bundle `com.apple.*`) — update do macOS pode fechar. Mitigação: degrada para "Nada tocando"; resto intacto.
- `media-control` muda formato em versões minor (0.8→0.9). Mitigação: parser tolerante (campos opcionais), testes com fixtures do spike.
- `expo-router/ui` + `BlurTargetView`: combinação sem exemplo oficial — validar no dispositivo cedo (primeira task de UI).
- Testes jest: `expo-blur` já mockado pelo jest-expo; `react-native-svg` pode exigir `jest.mock` — verificar na primeira task.
