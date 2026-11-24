# Home Tabs Tasks

**Design**: `.specs/features/home-tabs/design.md`
**Testing**: `.specs/codebase/TESTING.md`
**Status**: In Progress

Convenções:
- Ids `H<N>` (não colidem com `T<N>` do stream-deck). Commit por task: `feat(<scope>): <desc> [H<N>]` (scopes: `shared`, `agent`, `mobile`, `docs`).
- Gates em `TESTING.md`: quick = `npm run typecheck && npm test -w <ws>`; full = raiz `npm run typecheck && npm run lint && npm test`.
- Tools padrão: MCP NONE. Skill `search` em toda task que toca API Expo/RN/libs externas (docs versionadas v58).
- 📱 = validação manual no aparelho ao fim da task/fase (exige dev build novo após H1).

---

## Execution Plan

P1 = Phases 1–2 (tabs, tab bar, gráficos, grade). P2 = Phases 3–4 (mute, mídia). Phase 5 = docs + checklist.

### Phase 1: Tabs + tab bar vidro + grade — **Est. tokens**: ~79k
```
H1 [P] ──────────┐
H2 [P]           ├→ H4 📱
H3 ──────────────┘
```
(H3 sem deps; H4 ← H1, H3)

### Phase 2: Gráficos CPU/RAM — **Est. tokens**: ~59k
```
H5 [P] ──┐
H6 [P] ──┴→ H7 📱
```
(H7 ← H3, H5, H6)

### Phase 3a: Mute — agente — **Est. tokens**: ~91k ⚠️
```
H8 ──────────────┐
H9 [P] ──────────┼──────────→ H12
H10 [P] → H11 ───┘   (H11 ← H8, H10; H12 ← H9, H11)
```

### Phase 3b: Mute — app — **Est. tokens**: ~47k
```
H13 → H14 📱   (H13 ← H8; H14 ← H7, H13)
```

### Phase 4a: Mídia — agente (parser + watcher) — **Est. tokens**: ~82k ⚠️
```
H15 → H16 → H17
```

### Phase 4b: Mídia — wiring + app — **Est. tokens**: ~87k ⚠️
```
H18 (← H9, H17)
H19 [P] (← H15) ──┐
H20 [P] (← H15) ──┴→ H21 📱  (H21 ← H14, H19, H20)
```

### Phase 5: Docs + validação final — **Est. tokens**: ~27k
```
H21, H18 → H22 📱
```

---

## Task Breakdown

### H1: Dependências expo-blur + react-native-svg [P]

**What**: `npx expo install expo-blur react-native-svg` em `apps/mobile`; verificar se jest-expo renderiza ambos (adicionar `jest.mock('react-native-svg')` em setup só se falhar).
**Where**: `apps/mobile/package.json`, `package-lock.json` (+ jest setup se preciso)
**Depends on**: None
**Requirement**: BAR-01, CHART-02
**Tools**: MCP NONE · Skill: `search`

**Done when**:
- [x] Versões SDK-compatíveis instaladas (`expo-blur ~58.0.x`, `react-native-svg 15.16.x`)
- [x] `npx expo-doctor` passa
- [x] Gate build: full + expo-doctor

**Tests**: none (config) · **Gate**: build
**Commit**: `chore(mobile): add expo-blur and react-native-svg [H1]`

---

### H2: Grade 4×2 padrão de perfis novos [P]

**What**: `GRID = { rows: 2, cols: 4 }` em `profiles/store.ts`; perfis persistidos mantêm grid salvo; `GRID_LIMITS` inalterado.
**Where**: `apps/mobile/src/features/profiles/store.ts`
**Depends on**: None
**Requirement**: GRID-01
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [x] Novo perfil (`addProfile`) nasce `{rows:2, cols:4}` com 1 página de 8 slots
- [x] Perfil persistido 3×5 reidratado continua 3×5
- [x] Testes existentes do store ajustados; +2 testes passam

**Tests**: unit · **Gate**: quick (`apps/mobile`)
**Commit**: `feat(mobile): default new profiles to a 4x2 grid [H2]`

---

### H3: Rotas `(tabs)` com header global

**What**: `src/app/(tabs)/_layout.tsx` (EmptyState sem perfil; senão header global StatusBar + ProfileSwitcher + ConnectionBanner + `Tabs` headless do `expo-router/ui` com `TabSlot` e `TabList` provisório sem estilo), `(tabs)/apps.tsx` (corpo do `Deck` atual, sem header), `(tabs)/index.tsx` (placeholder "Início"); remover `src/app/index.tsx`; regenerar typed routes.
**Where**: `apps/mobile/src/app/(tabs)/{_layout,index,apps}.tsx`, `apps/mobile/src/app/index.tsx` (delete), `apps/mobile/src/app/__tests__/deck-screen.test.tsx` (mover/ajustar)
**Depends on**: None
**Reuses**: `app/index.tsx` (`Deck`), `StatusBar`, `ProfileSwitcher`, `ConnectionBanner`, `EmptyState`
**Requirement**: TABS-01, TABS-02, TABS-03, TABS-04
**Tools**: MCP NONE · Skill: `search` (expo-router/ui Tabs)

**Done when**:
- [x] Rota `/` renderiza Início; `/apps` renderiza deck com "Organizar" e pager
- [x] Header global presente nas duas tabs; sem perfil → EmptyState
- [x] `pair`/`settings`/`profile/[id]` continuam no Stack raiz
- [x] Testes do deck-screen migrados passam (sem regressão) + teste de troca de tab
- [x] Gate quick passa

**Tests**: component · **Gate**: quick (`apps/mobile`)
**Commit**: `feat(mobile): split home and apps into tabs with a shared header [H3]`

---

### H4: Tab bar flutuante em vidro

**What**: `FloatingTabBar` (pílula absoluta centralizada, `overflow:hidden`, borda 1px branca 15%, `BlurView blurTarget blurMethod="dimezisBlurViewSdk31Plus"` + camada branca 8%) e `TabButton` (`SymbolView` `home`/`grid_view` 24px, padding 20/12, ativo branco sobre pílula clara, inativo cinza, `accessibilityRole="tab"` + `selected`); `TabSlot` dentro de `BlurTargetView`; `TAB_BAR_SPACE` aplicado como `paddingBottom` nas duas telas.
**Where**: `apps/mobile/src/features/tabs/{floating-tab-bar,tab-button}.tsx`, `apps/mobile/src/app/(tabs)/_layout.tsx`, `(tabs)/{index,apps}.tsx`
**Depends on**: H1, H3
**Requirement**: BAR-01, BAR-02, BAR-03
**Tools**: MCP NONE · Skill: `search` (expo-blur v58, expo-symbols)

**Done when**:
- [x] Toque no ícone troca de tab; `selected` reflete tab ativa
- [x] Labels acessíveis "Início" / "Apps"
- [x] ~4 testes de componente passam; gate quick
- [x] 📱 Novo dev build: pílula centralizada, blur visível sobre o deck, último botão alcançável

**Tests**: component · **Gate**: quick (`apps/mobile`)
**Commit**: `feat(mobile): add floating glass tab bar [H4]`

---

### H5: Histórico de métricas no store [P]

**What**: `features/metrics/history.ts` (`HISTORY_WINDOW_MS = 60_000`, `appendSample`) + `history` em `ProfileConnection` (atualizado em `setMetrics`, mantido em `reset`) + hook `useMetricsHistory(id)`.
**Where**: `apps/mobile/src/features/metrics/history.ts`, `apps/mobile/src/features/connection/{store,use-connection}.ts`
**Depends on**: None
**Requirement**: CHART-01, CHART-03
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [x] 31 amostras a 2 s → mantém só as de `ts > último - 60 s` (30)
- [x] `reset` limpa `metrics` mas mantém `history`
- [x] Histórico isolado por perfil
- [x] ~5 testes passam; gate quick

**Tests**: unit · **Gate**: quick (`apps/mobile`)
**Commit**: `feat(mobile): keep a 60s metrics history per profile [H5]`

---

### H6: Gráfico de área SVG [P]

**What**: `areaPath(values, width, height, max=100)` puro + `AreaChart` (`Svg` + `Path` área e linha, cor via prop, mede largura por `onLayout`).
**Where**: `apps/mobile/src/features/home/{chart-path.ts,area-chart.tsx}`
**Depends on**: None (usa `react-native-svg` de H1 em runtime; testes rodam após H1 instalado — H1 na Phase 1)
**Requirement**: CHART-02
**Tools**: MCP NONE · Skill: `search` (react-native-svg)

**Done when**:
- [x] `areaPath` com 0/1 valor → string vazia; N valores → path fechado na base; valor > max clampado
- [x] `AreaChart` renderiza `Path` com `d` esperado
- [x] ~5 testes passam; gate quick

**Tests**: unit + component · **Gate**: quick (`apps/mobile`)
**Commit**: `feat(mobile): add svg area chart [H6]`

---

### H7: Cards de CPU/RAM na Início

**What**: `MetricCard` (título, valor atual via `formatPercent`/`formatMemory`, `AreaChart`, `dimmed` offline) + `HomeScreen` com os dois cards lado a lado substituindo o placeholder.
**Where**: `apps/mobile/src/features/home/{metric-card,home-screen}.tsx`, `apps/mobile/src/app/(tabs)/index.tsx`
**Depends on**: H3, H5, H6
**Reuses**: `status-bar/format.ts`
**Requirement**: CHART-02, CHART-03
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [x] CPU azul "N%", RAM verde "usado / total" com série `memUsed/memTotal*100`
- [x] Offline → opacidade reduzida mantendo gráfico; sem histórico → sem erro
- [x] ~4 testes passam; gate quick
- [x] 📱 Gráficos se movendo com dados reais

**Tests**: component · **Gate**: quick (`apps/mobile`)
**Commit**: `feat(mobile): show cpu and ram charts on home [H7]`

---

### H8: Protocolo de áudio (shared)

**What**: `audioStateSchema`; client `audio.mute {reqId, target, muted}`; agent `audio.state {state}` e `audio.mute.result {reqId, state}`; tipos exportados.
**Where**: `packages/shared/src/protocol.ts` (+ teste)
**Depends on**: None
**Requirement**: MUTE-01
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [x] Válidos/inválidos (target fora do enum, `inputMuted` null aceito)
- [x] ~4 testes passam; gate quick (`packages/shared`)

**Tests**: unit · **Gate**: quick
**Commit**: `feat(shared): add audio mute messages [H8]`

---

### H9: `createClientGate` genérico [P]

**What**: Extrair `createMetricsGate` de `commands/start.ts` para `client-gate.ts` genérico (`createClientGate(start)`); métricas passam a usá-lo sem mudar comportamento.
**Where**: `apps/agent/src/client-gate.ts`, `apps/agent/src/commands/start.ts` (+ teste)
**Depends on**: None
**Requirement**: MUTE-01, MEDIA-02
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [x] Start com count>0, stop com 0, idempotente
- [x] Testes existentes de start passam; ~3 testes novos
- [x] Gate quick (`apps/agent`)

**Tests**: unit · **Gate**: quick
**Commit**: `refactor(agent): extract client gate from metrics wiring [H9]`

---

### H10: Volume macOS via osascript [P]

**What**: `readVolume`, `setOutputMuted`, `setInputVolume` com `execFile('osascript', ['-e', …])` + parse de `get volume settings` (`missing value` → null).
**Where**: `apps/agent/src/platform/mac/volume.ts` (+ teste)
**Depends on**: None
**Requirement**: MUTE-02, MUTE-03
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [x] Parse de `output volume:100, input volume:31, alert volume:100, output muted:false`
- [x] `input volume:missing value` → `inputVolume: null`
- [x] Args exatos sem shell; ~5 testes passam; gate quick

**Tests**: unit · **Gate**: quick (`apps/agent`)
**Commit**: `feat(agent): read and set macos volume [H10]`

---

### H11: AudioMonitor

**What**: `createAudioMonitor(volume, onChange, opts)` — polling encadeado 2 s, `snapshot()`, `setMuted(target, muted)` (mic guarda nível > 0 e zera; desmuta restaura ou 50), emite só em mudança.
**Where**: `apps/agent/src/audio/audio-monitor.ts` (+ teste)
**Depends on**: H8, H10
**Reuses**: padrão `startSampling` (`metrics.ts`)
**Requirement**: MUTE-01, MUTE-02, MUTE-03
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [x] Mudança externa detectada no próximo tick; sem mudança → sem emit
- [x] Mute/unmute mic restaura nível guardado; sem nível → 50
- [x] Falha de leitura mantém estado; ~7 testes (fake timers) passam

**Tests**: unit · **Gate**: quick (`apps/agent`)
**Commit**: `feat(agent): monitor and toggle audio mute [H11]`

---

### H12: Wiring de áudio no agente

**What**: `registerControlHandlers` com `audio.mute`; `platformControls(platform)` (Windows → handler responde `error`); `start.ts` liga AudioMonitor ao gate e re-broadcasta snapshot quando a contagem de clientes cresce.
**Where**: `apps/agent/src/server/handlers.ts`, `apps/agent/src/platform/index.ts`, `apps/agent/src/commands/start.ts` (+ testes integração)
**Depends on**: H9, H11
**Requirement**: MUTE-01, MUTE-02, MUTE-03
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [x] Cliente autentica → recebe `audio.state`
- [x] `audio.mute` → `audio.mute.result` com estado novo; falha → `error`
- [x] ~4 testes de integração (servidor real + volume fake) passam; gate full
- [x] Rebuild + `launchctl kickstart` do agente; `osascript` real alterna mute

**Tests**: integration · **Gate**: full
**Commit**: `feat(agent): serve audio state and mute commands [H12]`

---

### H13: Estado de áudio no app

**What**: `audio` em `ProfileConnection` + `setAudio`; `handleMessage` case `audio.state`; `reset` limpa; hooks `useAudioState(id)` e `useToggleMute(id)` (request `audio.mute`, `setAudio` com o result, haptic de erro).
**Where**: `apps/mobile/src/features/connection/{store,connection-manager,use-connection}.ts`, `apps/mobile/src/features/home/use-toggle-mute.ts`
**Depends on**: H8
**Reuses**: `useLaunchApp` (padrão pending + haptics)
**Requirement**: MUTE-01, MUTE-04
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [x] `audio.state` atualiza store do perfil certo
- [x] Toggle envia `muted: !atual`; erro mantém estado
- [x] ~5 testes passam; gate quick

**Tests**: unit · **Gate**: quick (`apps/mobile`)
**Commit**: `feat(mobile): track audio state and toggle mute [H13]`

---

### H14: Botões de mute na Início

**What**: `MuteButton` (mic/mic_off, volume_up/volume_off; mutado vermelho; desabilitado offline ou `inputMuted === null`) e coluna com os dois botões no `HomeScreen`.
**Where**: `apps/mobile/src/features/home/{mute-button,home-screen}.tsx`
**Depends on**: H7, H13
**Requirement**: MUTE-04
**Tools**: MCP NONE · Skill: `search` (expo-symbols)

**Done when**:
- [x] Estados visual/disabled corretos; toque chama toggle
- [x] ~4 testes passam; gate quick
- [x] 📱 Mutar pelo app reflete no Mac; mutar no Mac reflete no app ≤ ~2 s

**Tests**: component · **Gate**: quick (`apps/mobile`)
**Commit**: `feat(mobile): add mic and output mute buttons [H14]`

---

### H15: Protocolo de mídia (shared)

**What**: `mediaStateSchema`, `artworkSchema`; client `media.command {reqId, command}`; agent `media.state {media|null, artwork?}` e `media.command.result {reqId, ok:true}`.
**Where**: `packages/shared/src/protocol.ts` (+ teste)
**Depends on**: H8 (mesmo arquivo — sequencial)
**Requirement**: MEDIA-02
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [x] `artwork` ausente vs `null` distinguíveis; `media: null` aceito
- [x] ~4 testes passam; gate quick (`packages/shared`)

**Tests**: unit · **Gate**: quick
**Commit**: `feat(shared): add media state and command messages [H15]`

---

### H16: Parser do stream do media-control

**What**: `applyStreamLine` (full/diff/null remove), `toMediaState(raw, appName)` (`elapsedAt` de `timestamp`, duration não finita → null), `artworkKey(raw)`.
**Where**: `apps/agent/src/media/stream-state.ts` (+ teste com fixtures do spike)
**Depends on**: H15
**Requirement**: MEDIA-01, MEDIA-02
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [x] Sequência do spike (full → `{playing:false}` → `{playbackRate:0,…}` → `{playing:true}`) produz estados corretos
- [x] Payload vazio/sem title → null; JSON inválido ignorado
- [x] Artwork key estável em play/pause, muda na troca de faixa
- [x] ~8 testes passam; gate quick (`apps/agent`)

**Tests**: unit · **Gate**: quick
**Commit**: `feat(agent): parse media-control stream updates [H16]`

---

### H17: MediaWatcher

**What**: `resolveMediaControl()` (homebrew/usr-local/PATH), `createMediaWatcher` (spawn `stream`, readline, retry backoff 1→30 s, SIGTERM no stop, `snapshot()` com artwork, `command()` via execFile, resize `sips -Z 256` se artwork > 150 K chars, app name via callback).
**Where**: `apps/agent/src/media/media-watcher.ts` (+ teste)
**Depends on**: H16
**Requirement**: MEDIA-01, MEDIA-04
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [x] Bin ausente → inerte, log único, `command` rejeita
- [x] Processo morre → reinicia com backoff; stop não reinicia
- [x] Artwork enviada só quando key muda; snapshot sempre com artwork
- [x] ~8 testes (spawn/execFile fakes) passam; gate quick

**Tests**: unit · **Gate**: quick (`apps/agent`)
**Commit**: `feat(agent): watch now playing via media-control [H17]`

---

### H18: Wiring de mídia no agente

**What**: Handler `media.command` em `registerControlHandlers`; `platformControls` com `mediaBin` (Windows null); `start.ts` liga MediaWatcher ao gate, `appName` via `catalog.find(bundleId)?.name ?? bundleId`, snapshot no novo cliente.
**Where**: `apps/agent/src/server/handlers.ts`, `apps/agent/src/platform/index.ts`, `apps/agent/src/commands/start.ts` (+ testes integração)
**Depends on**: H9, H17 (e H12 — mesmos arquivos, sequencial)
**Requirement**: MEDIA-02, MEDIA-04
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] Cliente autentica → recebe `media.state` (com artwork)
- [ ] `media.command` → `ok`; bin ausente → `error`
- [ ] ~3 testes de integração passam; gate full
- [ ] Rebuild + kickstart; log mostra stream ativo com cliente conectado

**Tests**: integration · **Gate**: full
**Commit**: `feat(agent): serve now playing state and media commands [H18]`

---

### H19: Estado de mídia no app [P]

**What**: `media: MediaView | null` + `setMedia(id, media, artwork?)` (ausente mantém capa); case `media.state`; `reset` limpa; hooks `useMediaState(id)`, `useMediaCommand(id)`.
**Where**: `apps/mobile/src/features/connection/{store,connection-manager,use-connection}.ts`, `apps/mobile/src/features/home/use-media-command.ts`
**Depends on**: H15, H13 (mesmos arquivos — sequencial)
**Requirement**: MEDIA-02, MEDIA-04
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] `artwork` ausente mantém, `null` remove, presente substitui
- [ ] Comando envia request; erro → haptic, sem mudar estado
- [ ] ~5 testes passam; gate quick

**Tests**: unit · **Gate**: quick (`apps/mobile`)
**Commit**: `feat(mobile): track now playing state and send media commands [H19]`

---

### H20: Progresso interpolado [P]

**What**: `useProgress(media)` — posição = `elapsedSec + (now - elapsedAt)/1000` se `playing`, clamp `durationSec`; tick 1 s só tocando; função pura `progressAt(media, now)` exportada para teste.
**Where**: `apps/mobile/src/features/home/use-progress.ts` (+ teste)
**Depends on**: H15
**Requirement**: MEDIA-03
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] Pausado → constante; tocando → avança; clamp na duração; `durationSec` null → null
- [ ] ~5 testes (fake timers) passam; gate quick

**Tests**: unit · **Gate**: quick (`apps/mobile`)
**Commit**: `feat(mobile): interpolate media progress locally [H20]`

---

### H21: Card de mídia na Início

**What**: `MediaCard` (capa data URI memo com fallback `music_note`, título, artista, appName, barra de progresso, anterior/play-pause/próxima; vazio "Nada tocando"; disabled offline) integrado ao `HomeScreen` ao lado dos mutes.
**Where**: `apps/mobile/src/features/home/{media-card,home-screen}.tsx`
**Depends on**: H14, H19, H20
**Reuses**: `deck/app-icon.tsx` (memo do data URI)
**Requirement**: MEDIA-03, MEDIA-04
**Tools**: MCP NONE · Skill: `search` (expo-symbols)

**Done when**:
- [ ] Estados: tocando, pausado, sem mídia, offline, sem capa
- [ ] Botões chamam comando certo
- [ ] ~5 testes passam; gate full
- [ ] 📱 Spotify e YouTube no Chrome aparecem e respondem aos controles

**Tests**: component · **Gate**: full
**Commit**: `feat(mobile): add now playing card to home [H21]`

---

### H22: Docs + checklist manual

**What**: README (dependência `brew install media-control`, comportamento sem ela) + seção "Home tabs" em `docs/manual-checklist.md`; executar checklist no aparelho; marcar tasks/spec.
**Where**: `README.md`, `docs/manual-checklist.md`, `.specs/features/home-tabs/{tasks,spec}.md`
**Depends on**: H18, H21
**Requirement**: todos (Success Criteria)
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] README e checklist atualizados
- [ ] 📱 Checklist executado pelo usuário
- [ ] Gate build passa

**Tests**: none (docs) · **Gate**: build
**Commit**: `docs: document home tabs and media-control dependency [H22]`

---

## Validation

### Check 1: Granularity

| Task | Scope | Status |
| --- | --- | --- |
| H1 | 2 deps (1 comando) | ✅ |
| H2 | 1 constante | ✅ |
| H3 | 3 rotas do mesmo layout (move do Deck) | ⚠️ coeso — mesma mudança de navegação |
| H4 | 2 componentes da tab bar + aplicação | ⚠️ coeso |
| H5 | 1 função + campo store + hook | ⚠️ coeso |
| H6 | 1 função + 1 componente | ✅ |
| H7 | 1 componente + composição | ✅ |
| H8, H15 | schemas | ✅ |
| H9 | 1 função | ✅ |
| H10 | 1 módulo plataforma | ✅ |
| H11 | 1 serviço | ✅ |
| H12, H18 | wiring (handler + start) | ⚠️ coeso |
| H13, H19 | campo store + case + hook | ⚠️ coeso |
| H14, H21 | 1 componente + composição | ✅ |
| H16 | 1 módulo puro | ✅ |
| H17 | 1 serviço | ✅ |
| H20 | 1 hook | ✅ |
| H22 | docs | ✅ |

### Check 2: Diagram × Depends on

| Task | Depends on | Diagram | Status |
| --- | --- | --- | --- |
| H1 | — | — | ✅ |
| H2 | — | — | ✅ |
| H3 | — | — | ✅ |
| H4 | H1, H3 | H1, H3 → H4 | ✅ |
| H5 | — | — | ✅ |
| H6 | — (H1 fase anterior) | — | ✅ |
| H7 | H3, H5, H6 | H5, H6 → H7 (H3 fase anterior) | ✅ |
| H8 | — | — | ✅ |
| H9 | — | — | ✅ |
| H10 | — | — | ✅ |
| H11 | H8, H10 | H8, H10 → H11 | ✅ |
| H12 | H9, H11 | H9, H11 → H12 | ✅ |
| H13 | H8 | ← H8 | ✅ |
| H14 | H7, H13 | ← H7, H13 | ✅ |
| H15 | H8 | (fase anterior) | ✅ |
| H16 | H15 | H15 → H16 | ✅ |
| H17 | H16 | H16 → H17 | ✅ |
| H18 | H9, H12, H17 | ← H9, H17 (H12 fase anterior) | ✅ |
| H19 | H13, H15 | ← H15 (H13 fase anterior) | ✅ |
| H20 | H15 | ← H15 | ✅ |
| H21 | H14, H19, H20 | ← H14, H19, H20 | ✅ |
| H22 | H18, H21 | H18, H21 → H22 | ✅ |

[P] na mesma fase sem dependência mútua: H1/H2 ✅, H5/H6 ✅, H9/H10 ✅, H19/H20 ✅ (H18 roda em paralelo a H19/H20 — arquivos distintos: agent vs mobile).

### Check 3: Test co-location

| Task | Layer | Matrix | Task | Status |
| --- | --- | --- | --- | --- |
| H1 | config | none | none | ✅ |
| H2, H5, H13, H19, H20 | mobile store/service | unit | unit | ✅ |
| H3, H4, H7, H14, H21 | mobile componente/tela | component | component | ✅ |
| H6 | pure + componente | component | unit + component | ✅ |
| H8, H15 | shared schemas | unit | unit | ✅ |
| H9, H11, H16, H17 | agent módulos puros/serviços | unit | unit | ✅ |
| H10 | agent platform | unit | unit | ✅ |
| H12, H18 | agent servidor/router | integration | integration | ✅ |
| H22 | docs | none | none | ✅ |

### Check 4: Token budget

| Phase | Tasks | Estimate | Status |
| --- | --- | --- | --- |
| 1 | H1 12 + H2 12 + H3 20 + H4 20 | 15 + 64 = 79k | ✅ |
| 2 | H5 12 + H6 12 + H7 20 | 15 + 44 = 59k | ✅ |
| 3a | H8 12 + H9 12 + H10 12 + H11 20 + H12 20 | 15 + 76 = 91k | ⚠️ |
| 3b | H13 20 + H14 12 | 15 + 32 = 47k | ✅ |
| 4a | H15 12 + H16 20 + H17 35 | 15 + 67 = 82k | ⚠️ |
| 4b | H18 20 + H19 20 + H20 12 + H21 20 | 15 + 72 = 87k | ⚠️ |
| 5 | H22 12 | 15 + 12 = 27k | ✅ |
