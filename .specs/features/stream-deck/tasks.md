# Stream Deck Android Tasks

**Design**: `.specs/features/stream-deck/design.md`
**Testing**: `.specs/codebase/TESTING.md`
**Status**: In Progress

Convenções:
- Gates em `TESTING.md`. `quick` = `npm run typecheck && npm test -w <ws>`.
- Commit por task: `feat(<scope>): <desc> [T<N>]` (scopes: `repo`, `shared`, `agent`, `mobile`, `docs`).
- Tools padrão: MCP NONE. Skill `search` em toda task que toca API Expo/RN/libs externas (docs versionadas — "Expo has changed").
- ⚙ = exige máquina Windows (manual / executado pelo usuário).

---

## Execution Plan

MVP (P1) = Phases 1–9. P2 = Phases 10–13. P3 = Phase 14.

### Phase 1: Monorepo + shared — **Est. tokens**: ~59k
```
T1 ──┬→ T2 [P]
     └→ T3 [P]
```

### Phase 2: Scaffolds + spike Windows — **Est. tokens**: ~82k ⚠️
```
T1 ──┬→ T4 [P]
     └→ T5 [P]
T6 [P] ⚙ (sem deps)
```

### Phase 3: Agent — pareamento + métricas (slice) — **Est. tokens**: ~91k ⚠️
```
T4 ──┬→ T7 [P] ──┐
     ├→ T8 [P] ──┼──────────→ T11
T2 ──┼→ T9 [P] ──┤             ↑
     └───────────┴→ T10 ───────┘   (T10 ← T2, T7; T11 ← T3, T8, T9, T10)
```

### Phase 4: Agent — plataformas (listar/abrir) — **Est. tokens**: ~79k
```
T4 ──┬→ T12 [P]
     ├→ T13 [P]  (← T6)
     ├→ T14 [P]
     └→ T15 [P]  (← T6)
```

### Phase 5: Agent — catálogo + comandos (slice) — **Est. tokens**: ~47k
```
T12, T13 → T16 ─┐
T10, T14, T15 ──┴→ T17
```

### Phase 6: Mobile — fundação — **Est. tokens**: ~67k
```
T5 ──┬→ T18 [P] ──→ T21 (← T2)
     └→ T19 [P]
```

### Phase 7: Mobile — conexão + pareamento (slice) — **Est. tokens**: ~70k
```
T2, T5 → T20 ──→ T22 (← T3, T21)
```

### Phase 8: Mobile — componentes do deck — **Est. tokens**: ~95k ⚠️
```
T20 ──┬→ T23 [P]
      ├→ T25 [P]
      └→ T26 [P]
T21 ───→ T24 [P]
```

### Phase 9: Mobile — composição + validação MVP — **Est. tokens**: ~59k
```
T21, T25 → T27 ──→ T28 (← T19, T22, T23, T24, T26) ──→ T29 (← T11, T17)
```

### Phase 10 (P2): Agent — autostart — **Est. tokens**: ~59k
```
T4 ──┬→ T30 [P] ─┐
     └→ T31 [P] ─┴→ T32 (← T11)
```

### Phase 11 (P2): Mobile — clima — **Est. tokens**: ~55k
```
T5 → T33 ──→ T34 (← T23)
```

### Phase 12 (P2): Mobile — grade configurável — **Est. tokens**: ~75k
```
T21 → T35 ──→ T36 (← T27) ──→ T37
```

### Phase 13 (P2): Agent — abrir ou focar no Windows — **Est. tokens**: ~62k
```
T38 ⚙ ──→ T39 (← T15)
```

### Phase 14 (P3): Ícones reais — **Est. tokens**: ~95k ⚠️
```
T4 ──┬→ T40 [P] ─┐
T6 ──┴→ T41 [P] ─┴→ T42 (← T17) ──→ T43 (← T25)
```

---

## Task Breakdown

### T1: Scaffold do monorepo

**What**: Raiz com npm workspaces (`apps/*`, `packages/*`), `tsconfig.base.json` strict, ESLint + Prettier, scripts raiz (`typecheck`, `lint`, `test`, `build`), `.gitignore`, `git init`.
**Where**: `package.json`, `tsconfig.base.json`, `eslint.config.js`, `.prettierrc`, `.gitignore`
**Depends on**: None
**Reuses**: convenções de `../surf-session` (prettier, strict TS)
**Requirement**: — (infra)
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [x] `npm install` na raiz sem erros
- [x] `npm run typecheck` e `npm run lint` executam (sem workspaces = no-op ok)

**Tests**: none · **Gate**: quick (typecheck)

---

### T2: Protocolo e schemas no shared [P]

**What**: `packages/shared` com `constants.ts` (PROTOCOL_VERSION, DEFAULT_PORT, timeouts, intervalos), `protocol.ts` (tipos + schemas zod de `ClientMessage`/`AgentMessage`, `parseClientMessage`, `parseAgentMessage`), `index.ts`.
**Where**: `packages/shared/src/{constants,protocol,index}.ts`, `packages/shared/package.json`, `vitest.config.ts`
**Depends on**: T1
**Reuses**: Data Models do design
**Requirement**: PAIR-03, PAIR-04, LAUNCH-04, LAUNCH-05, TEL-01
**Tools**: MCP NONE · Skill: `search` (zod atual)

**Done when**:
- [x] Todas as mensagens do design (inclusive `app.icon*` P3) tipadas e com schema
- [x] parse retorna `null` para JSON inválido, `type` desconhecido, campos faltando
- [x] ~12 testes passam

**Tests**: unit · **Gate**: quick

---

### T3: Codec de pareamento (QR) [P]

**What**: `encodePairing` / `decodePairing` com validação (v=1, porta 1–65535, host IPv4, token base64url).
**Where**: `packages/shared/src/qr.ts`
**Depends on**: T1
**Requirement**: PAIR-01, PAIR-05
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [x] Round-trip encode/decode
- [x] `decodePairing` retorna `null` para texto qualquer, JSON sem campos, versão diferente
- [x] ~8 testes passam

**Tests**: unit · **Gate**: quick

---

### T4: Scaffold do agente [P]

**What**: `apps/agent` com TS (Node 22+, ESM), Vitest, bundle esbuild → `dist/agent.js`, `cli.ts` com parse de subcomandos (`start [--port] [--host]`, `pair`, `install`, `uninstall`) despachando para handlers stub.
**Where**: `apps/agent/{package.json,tsconfig.json,build.mjs}`, `apps/agent/src/cli.ts`
**Depends on**: T1
**Requirement**: — (infra)
**Tools**: MCP NONE · Skill: `search` (esbuild)

**Done when**:
- [ ] `npm run build -w apps/agent` gera `dist/agent.js` executável com `node`
- [ ] Parse de args testado (subcomando desconhecido → uso + exit 1)
- [ ] ~5 testes passam

**Tests**: unit · **Gate**: quick

---

### T5: Scaffold do app mobile [P]

**What**: `apps/mobile` com Expo SDK 58 (template router), alias `@/*`, NativeWind (verificar compat SDK 58; fallback StyleSheet documentado), jest-expo + RNTL, `AGENTS.md` copiado do surf-session, `minSdkVersion` ≥ 29 não forçado (padrão 24 ok), dep `@stream-deck/shared` do workspace funcionando no Metro.
**Where**: `apps/mobile/**` (config: `app.json`, `babel.config.js`, `metro.config.js`, `tailwind.config.js`, `global.css`, `jest.config.js`)
**Depends on**: T1
**Reuses**: `../surf-session` (config NativeWind, `src/components/ui/*`, AGENTS.md)
**Requirement**: UX-05
**Tools**: MCP NONE · Skill: `search` (Expo SDK 58 monorepo, NativeWind)

**Done when**:
- [ ] `npx expo-doctor` sem erros
- [ ] `npx expo run:android` (dev build) abre tela inicial em emulador
- [ ] Import de `@stream-deck/shared` resolve no app
- [ ] 1 teste de render smoke passa

**Tests**: component · **Gate**: build

---

### T6: Spike Windows — listar e abrir apps ⚙ [P]

**What**: Script PowerShell/Node de validação: `Get-StartApps | ConvertTo-Json`, abrir 3 Win32 + 2 UWP via `explorer.exe shell:AppsFolder\<AUMID>`; registrar formato dos AppIDs, exit code do explorer, apps ausentes da lista.
**Where**: `docs/spikes/windows-apps.md`, `apps/agent/spikes/win-apps.ps1`
**Depends on**: None
**Requirement**: LAUNCH-02 (risco)
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] Resultado registrado para Windows 10 e/ou 11
- [ ] Decisão: `Get-StartApps` suficiente OU fallback `.lnk` necessário

**Tests**: none (spike) · **Gate**: —

---

### T7: Identity do agente [P]

**What**: `loadOrCreateIdentity()` — gera `agentId` (uuid) + token (32 bytes base64url) + porta; persiste em config dir por SO (0600 no macOS); reutiliza nas execuções seguintes.
**Where**: `apps/agent/src/identity.ts`
**Depends on**: T4
**Requirement**: PAIR-02
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] 1ª chamada cria arquivo; 2ª retorna mesmos valores
- [ ] Path correto por plataforma (mock `process.platform`)
- [ ] ~5 testes passam

**Tests**: unit · **Gate**: quick

---

### T8: Escolha de IP LAN [P]

**What**: `pickLanAddress(override?)` conforme regra do design (IPv4 privado, ignora internos/virtuais, prioridade 192.168 > 10 > 172).
**Where**: `apps/agent/src/network.ts`
**Depends on**: T4
**Requirement**: PAIR-01 (edge case múltiplas interfaces)
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] Casos: só loopback → erro claro; vEthernet + Wi-Fi → Wi-Fi; override respeitado
- [ ] ~6 testes passam

**Tests**: unit · **Gate**: quick

---

### T9: MetricsSampler [P]

**What**: `startSampling(onSample)` — a cada 2s `si.currentLoad()` + `si.mem()`; descarta 1ª amostra de CPU; RAM = `active/total`; retorna função de stop.
**Where**: `apps/agent/src/metrics.ts`
**Depends on**: T4, T2
**Requirement**: TEL-01
**Tools**: MCP NONE · Skill: `search` (systeminformation)

**Done when**:
- [ ] Fake timers: emite a cada 2s, para ao chamar stop
- [ ] Usa `mem.active` (não `used`)
- [ ] ~4 testes passam

**Tests**: unit · **Gate**: quick

---

### T10: WsServer + Auth

**What**: `createServer()` com `ws`: auth na 1ª mensagem (≤3s, `timingSafeEqual`), `auth.ok`/`auth.error` + close 4001, heartbeat 10s, múltiplos clientes, `broadcast` só para autenticados, `EADDRINUSE` → erro tipado. Router com handler registry (apps vem em T17).
**Where**: `apps/agent/src/server/{ws-server,auth,router}.ts`
**Depends on**: T2, T7
**Requirement**: PAIR-03, PAIR-04, edge cases (múltiplos clientes, porta ocupada)
**Tools**: MCP NONE · Skill: `search` (ws)

**Done when**:
- [ ] Integration: token válido → `auth.ok` com `AgentInfo`; inválido → close 4001; sem auth em 3s → close
- [ ] 2 clientes autenticados recebem broadcast
- [ ] Mensagem antes do auth / malformada → `error`, sem crash
- [ ] ~8 testes passam

**Tests**: integration · **Gate**: quick

---

### T11: Comando `start` (slice pareamento + métricas)

**What**: Handler `start`: identity → network → server → sampler (liga só com ≥1 cliente) → imprime QR (`qrcode` terminal) + host/porta em texto; `EADDRINUSE` → mensagem + exit 2; SIGINT encerra limpo.
**Where**: `apps/agent/src/commands/start.ts`
**Depends on**: T3, T8, T9, T10
**Requirement**: PAIR-01, TEL-01, edge case porta ocupada
**Tools**: MCP NONE · Skill: `search` (qrcode)

**Done when**:
- [ ] Integration: processo sobe em porta efêmera, cliente autentica e recebe `metrics` em ≤ 2.5s
- [ ] Porta ocupada → exit code 2
- [ ] Manual: `node dist/agent.js start` mostra QR legível
- [ ] ~4 testes passam

**Tests**: integration · **Gate**: full

---

### T12: Listar apps — macOS [P]

**What**: `listMacApps()` — varre diretórios do design (1 nível + subpastas), lê `CFBundleIdentifier`/nome via `plutil` (`execFile`, args array), dedup por bundleId.
**Where**: `apps/agent/src/platform/mac/list-apps.ts`
**Depends on**: T4
**Requirement**: LAUNCH-02
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] fs/execFile mockados: lista correta, app sem bundleId ignorado, duplicado removido
- [ ] ~5 testes passam

**Tests**: unit · **Gate**: quick

---

### T13: Listar apps — Windows [P]

**What**: `listWinApps()` — `Get-StartApps | ConvertTo-Json -Compress` via `execFile('powershell', [...])`; normaliza objeto único vs array; fallback `.lnk` se spike (T6) indicar.
**Where**: `apps/agent/src/platform/win/list-apps.ts`
**Depends on**: T4, T6
**Requirement**: LAUNCH-02
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] Fixtures reais do spike: Win32 + UWP parseados
- [ ] PowerShell falha → erro tipado (ou fallback)
- [ ] ~5 testes passam

**Tests**: unit · **Gate**: quick

---

### T14: Abrir app — macOS [P]

**What**: `launchMac(bundleId)` → `execFile('open', ['-b', bundleId])`; exit ≠ 0 → `launch_failed`.
**Where**: `apps/agent/src/platform/mac/launch.ts`
**Depends on**: T4
**Requirement**: LAUNCH-04, LAUNCH-07
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] Args exatos verificados; erro mapeado
- [ ] ~3 testes passam

**Tests**: unit · **Gate**: quick

---

### T15: Abrir app — Windows [P]

**What**: `launchWin(aumid)` → `execFile('explorer.exe', ['shell:AppsFolder\\' + aumid])`; exit code 1 do explorer = sucesso; erro só em falha de spawn.
**Where**: `apps/agent/src/platform/win/launch.ts`
**Depends on**: T4, T6
**Requirement**: LAUNCH-04
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] Args exatos; exit 1 tratado como ok; ENOENT → `launch_failed`
- [ ] ~3 testes passam

**Tests**: unit · **Gate**: quick

---

### T16: AppCatalog

**What**: `createCatalog(platform)` — `list()` com cache 60s, `get(id)` para allowlist; seleciona impl por `process.platform`; ordena por nome.
**Where**: `apps/agent/src/apps/catalog.ts`, `apps/agent/src/platform/index.ts`
**Depends on**: T12, T13
**Requirement**: LAUNCH-02, LAUNCH-04
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] Cache respeitado (fake timers); `get` de id ausente → undefined
- [ ] ~4 testes passam

**Tests**: unit · **Gate**: quick

---

### T17: Launcher + handlers `apps.list` / `app.open` (slice comandos)

**What**: `launcher.open(id)` valida no catálogo → impl da plataforma; registra handlers no router: `apps.list` → `apps.list.result`; `app.open` → `app.open.result` (`not_found` | `launch_failed`). Wire no `start`.
**Where**: `apps/agent/src/apps/launcher.ts`, `apps/agent/src/server/handlers.ts`
**Depends on**: T10, T14, T15, T16
**Requirement**: LAUNCH-02, LAUNCH-04, LAUNCH-05
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] Integration (plataforma mockada): cliente lista apps, abre id válido → ok; id inexistente → `not_found` sem chamar impl
- [ ] Manual macOS: abrir app real via cliente `ws` de teste
- [ ] ~5 testes passam

**Tests**: integration · **Gate**: full

---

### T18: Storage MMKV + adapter Zustand [P]

**What**: `storage = createMMKV()` e `zustandStorage` (`getItem`/`setItem`/`removeItem`).
**Where**: `apps/mobile/src/lib/storage.ts`
**Depends on**: T5
**Requirement**: PROF-03, PROF-04
**Tools**: MCP NONE · Skill: `search` (react-native-mmkv v4)

**Done when**:
- [ ] Mock MMKV: set/get/remove via adapter
- [ ] ~3 testes passam

**Tests**: unit · **Gate**: quick

---

### T19: Shell de UX do deck [P]

**What**: `app.json` (`orientation: landscape`, `userInterfaceStyle: dark`, plugins camera/location/navigation-bar/status-bar com `hidden`); root `_layout.tsx` com `useKeepAwake`, `StatusBar hidden`, `NavigationBar hidden` (re-aplica em `AppState active`), tema escuro, safe-area.
**Where**: `apps/mobile/app.json`, `apps/mobile/src/app/_layout.tsx`, `apps/mobile/src/constants/theme.ts`
**Depends on**: T5
**Requirement**: UX-01, UX-02, UX-03, UX-04
**Tools**: MCP NONE · Skill: `search` (expo-navigation-bar, expo-status-bar, keep-awake SDK 58)

**Done when**:
- [ ] Component test: layout renderiza; keep-awake e setHidden chamados (mocks)
- [ ] Manual (emulador): paisagem, sem barras, tela não apaga
- [ ] ~3 testes passam

**Tests**: component · **Gate**: quick

---

### T20: ConnectionManager

**What**: Conexão por perfil ativo: auth na abertura, status (`idle|connecting|online|reconnecting|offline|unauthorized`), backoff 1s→30s ±20%, `request()` com `reqId` + timeout 5s, store de `metrics`, reconexão em `AppState active`, NetInfo offline, close 4001 → `unauthorized` sem retry. Hook `useConnection`.
**Where**: `apps/mobile/src/features/connection/{connection-manager,store,use-connection}.ts`
**Depends on**: T2, T5
**Requirement**: CONN-01, CONN-02, PAIR-04, edge cases (timeout 5s, sem Wi-Fi)
**Tools**: MCP NONE · Skill: `search` (NetInfo)

**Done when**:
- [ ] WebSocket fake + fake timers: sequência de backoff, teto 30s, reset ao conectar
- [ ] `request` resolve por `reqId`, rejeita em 5s
- [ ] 4001 → `unauthorized`, sem novas tentativas
- [ ] ~10 testes passam

**Tests**: unit · **Gate**: quick

---

### T21: Profiles store

**What**: Zustand + persist (MMKV): `upsertFromPairing` (dedupe por `agentId`, preserva botões), `setActive`, `rename`, `remove`, `addButton`, `updateButton`, `removeButton`; atualizações imutáveis; grid P1 3×5, 1 página.
**Where**: `apps/mobile/src/features/profiles/store.ts`
**Depends on**: T2, T18
**Requirement**: PROF-03, PROF-04, CONN-04, LAUNCH-03
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] Re-pair com mesmo `agentId` atualiza host/porta/token e mantém botões
- [ ] remove ativo → ativo passa para outro ou null
- [ ] Rehydrate restaura estado
- [ ] ~10 testes passam

**Tests**: unit · **Gate**: quick

---

### T22: Tela de pareamento (slice pareamento)

**What**: Rota `pair.tsx`: `CameraView` QR, trava após 1º scan válido, `decodePairing` → conecta/auth (via ConnectionManager) → `upsertFromPairing` → volta ao deck; QR inválido → toast; token recusado → erro; permissão negada → explicação + `Linking.openSettings()`.
**Where**: `apps/mobile/src/app/pair.tsx`, `apps/mobile/src/features/connection/pair-flow.ts`
**Depends on**: T3, T20, T21
**Requirement**: PAIR-03, PAIR-05, PAIR-06, CONN-04
**Tools**: MCP NONE · Skill: `search` (expo-camera SDK 58)

**Done when**:
- [ ] Component (camera mockada): scan válido cria perfil; inválido mostra erro; scan duplicado ignorado
- [ ] Permissão negada → botão "Abrir configurações"
- [ ] Manual: parear com agente real (T11) em emulador/aparelho
- [ ] ~6 testes passam

**Tests**: component · **Gate**: full

---

### T23: Barra de status — relógio + métricas [P]

**What**: `Clock` (pt-BR, 24h, timer alinhado ao minuto) e `MetricsView` (CPU %, RAM `x.x / y.y GB (z%)`, `—` + indicador offline).
**Where**: `apps/mobile/src/features/status-bar/{clock,metrics-view,status-bar}.tsx`
**Depends on**: T20
**Requirement**: TEL-02, TEL-03, TEL-04
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] Formatação de bytes/percentual; offline mostra `—`
- [ ] Clock atualiza na virada do minuto (fake timers)
- [ ] ~6 testes passam

**Tests**: component · **Gate**: quick

---

### T24: Seletor de perfil + estado vazio + tela de perfil [P]

**What**: `ProfileSwitcher` (topo, perfil ativo, troca), `EmptyState` ("Parear PC"), rota `profile/[id].tsx` (renomear, excluir com confirmação).
**Where**: `apps/mobile/src/features/profiles/{profile-switcher,empty-state}.tsx`, `apps/mobile/src/app/profile/[id].tsx`
**Depends on**: T21
**Requirement**: PROF-01, PROF-03, PROF-05
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] Troca chama `setActive`; excluir pede confirmação
- [ ] Sem perfis → estado vazio com ação
- [ ] ~6 testes passam

**Tests**: component · **Gate**: quick

---

### T25: DeckButton [P]

**What**: Botão com ícone genérico + label; estados `idle|pending|ok|error` (volta a idle em 1.5s); ignora toques em `pending`; `app.open` via `request`; haptics no resultado; desabilitado offline; long-press → menu editar label / remover.
**Where**: `apps/mobile/src/features/deck/deck-button.tsx`
**Depends on**: T20
**Requirement**: LAUNCH-04, LAUNCH-05, LAUNCH-06, LAUNCH-08, LAUNCH-09, edge case toque repetido
**Tools**: MCP NONE · Skill: `search` (expo-haptics)

**Done when**:
- [ ] Toque duplo durante pending → 1 request
- [ ] Resposta `not_found`/timeout → estado error
- [ ] Offline → disabled
- [ ] ~7 testes passam

**Tests**: component · **Gate**: quick

---

### T26: AppPicker [P]

**What**: Modal com busca + `FlatList` virtualizada; carrega `apps.list`; loading/erro/vazio; seleção retorna `AppEntry`.
**Where**: `apps/mobile/src/features/deck/app-picker.tsx`
**Depends on**: T20
**Requirement**: LAUNCH-01, LAUNCH-03, edge case >300 apps
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] Busca filtra case/acento-insensitive
- [ ] 500 apps mockados renderizam sem erro (virtualização)
- [ ] ~5 testes passam

**Tests**: component · **Gate**: quick

---

### T27: Grade 5×3

**What**: `DeckGrid` renderiza 15 slots do perfil ativo; slot vazio abre AppPicker → `addButton`; slot preenchido = DeckButton.
**Where**: `apps/mobile/src/features/deck/deck-grid.tsx`
**Depends on**: T21, T25
**Requirement**: LAUNCH-10, LAUNCH-01, LAUNCH-09
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] 15 slots; vazio → callback de picker; preenchido → DeckButton
- [ ] ~4 testes passam

**Tests**: component · **Gate**: quick

---

### T28: Tela do deck (composição)

**What**: Rota `index.tsx`: StatusBar (T23) + ProfileSwitcher (T24) + DeckGrid (T27) + AppPicker (T26); conecta perfil ativo ao montar/trocar; offline/unauthorized → banner com "Re-escanear QR" (→ `pair`); sem perfis → EmptyState.
**Where**: `apps/mobile/src/app/index.tsx`
**Depends on**: T19, T22, T23, T24, T26, T27
**Requirement**: PROF-02, PROF-05, CONN-03
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] Troca de perfil → `connect` do novo, `disconnect` do anterior
- [ ] Status offline → banner re-scan navega para `pair`
- [ ] ~5 testes passam

**Tests**: component · **Gate**: full

---

### T29: README + validação manual do MVP

**What**: README (pré-requisitos Node 22+, rodar agente, build APK, reserva DHCP, atribuição Open-Meteo) + `docs/manual-checklist.md` com Success Criteria P1; executar checklist em aparelho Android 10 com macOS (e Windows se disponível).
**Where**: `README.md`, `docs/manual-checklist.md`
**Depends on**: T11, T17, T28
**Requirement**: CONN-05, UX-05 (verificação)
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] Checklist P1 executado e resultado registrado
- [ ] Gate build passa

**Tests**: none (docs + manual) · **Gate**: build

---

### T30: Autostart macOS [P] (P2)

**What**: `installMac()`/`uninstallMac()` — escreve plist (`RunAtLoad`, `KeepAlive`, caminho absoluto do node + `dist/agent.js start`), `launchctl bootstrap|bootout gui/<uid>`.
**Where**: `apps/agent/src/autostart/mac.ts`
**Depends on**: T4
**Requirement**: AUTO-01, AUTO-03
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] Conteúdo do plist validado; args de `launchctl` exatos; uninstall remove arquivo
- [ ] ~4 testes passam

**Tests**: unit · **Gate**: quick

---

### T31: Autostart Windows [P] (P2)

**What**: `installWin()`/`uninstallWin()` — `reg add|delete HKCU\...\Run /v StreamDeckAgent`; execução oculta (launcher `.vbs` ou `conhost --headless`, decidir e documentar).
**Where**: `apps/agent/src/autostart/win.ts`
**Depends on**: T4
**Requirement**: AUTO-02, AUTO-03
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] Args de `reg` exatos; comando ≤ 260 chars
- [ ] ~4 testes passam
- [ ] ⚙ Manual: logoff/logon sobe agente sem janela

**Tests**: unit · **Gate**: quick

---

### T32: Comandos `install` / `uninstall` / `pair` (P2)

**What**: Handlers CLI: `install`/`uninstall` despacham por plataforma; `pair` lê identity + porta e imprime QR sem subir servidor.
**Where**: `apps/agent/src/commands/{install,uninstall,pair}.ts`
**Depends on**: T11, T30, T31
**Requirement**: AUTO-03, AUTO-04, AUTO-05
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] Integration: `pair` imprime payload com mesmo `agentId`/token do `start`
- [ ] Manual macOS: `install` → reboot → app conecta sem ação
- [ ] ~4 testes passam

**Tests**: integration · **Gate**: full

---

### T33: WeatherService (P2)

**What**: Funções `fetchForecast(lat, lon)` e `searchCity(name)` (Open-Meteo), mapa WMO `weather_code` → ícone/label, hook `useWeather` (react-query, staleTime 30 min, refetch em foreground se stale, mantém último valor em erro); localização via `expo-location` com fallback cidade.
**Where**: `apps/mobile/src/features/weather/{api,wmo,use-weather}.ts`
**Depends on**: T5
**Requirement**: WTHR-01, WTHR-02, WTHR-04, WTHR-05
**Tools**: MCP NONE · Skill: `search` (expo-location SDK 58, react-query)

**Done when**:
- [ ] fetch mockado: URL com params do design; parse current + daily
- [ ] Erro mantém último dado + `updatedAt`
- [ ] ~7 testes passam

**Tests**: unit · **Gate**: quick

---

### T34: WeatherWidget + configuração de cidade (P2)

**What**: Widget na barra (temp, ícone, mín/máx, "atualizado às HH:mm" quando stale); rota `settings.tsx` com modo GPS/cidade (busca geocoding) + atribuição Open-Meteo.
**Where**: `apps/mobile/src/features/status-bar/weather-widget.tsx`, `apps/mobile/src/app/settings.tsx`
**Depends on**: T33, T23
**Requirement**: WTHR-02, WTHR-03, WTHR-05
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] Render com dados / stale / sem dados
- [ ] Busca de cidade salva seleção
- [ ] ~5 testes passam

**Tests**: component · **Gate**: quick

---

### T35: Grade configurável — lógica (P2)

**What**: No profiles store: `setGrid(profileId, rows, cols)` com reflow (nenhum botão perdido; excedentes vão para páginas seguintes), `moveButton(from, to)` entre páginas.
**Where**: `apps/mobile/src/features/profiles/grid-layout.ts` (+ actions no store)
**Depends on**: T21
**Requirement**: GRID-01, GRID-02, GRID-04
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] 10 botões, 5×3 → 3×2: 2 páginas, ordem preservada
- [ ] `moveButton` entre páginas
- [ ] ~8 testes passam

**Tests**: unit · **Gate**: quick

---

### T36: Paginação do deck (P2)

**What**: DeckGrid vira pager (`FlatList` horizontal `pagingEnabled`) + indicador de página; editor rows×cols na tela de perfil.
**Where**: `apps/mobile/src/features/deck/{deck-pager,page-indicator}.tsx`, `apps/mobile/src/app/profile/[id].tsx`
**Depends on**: T35, T27
**Requirement**: GRID-01, GRID-03
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] N páginas renderizadas; indicador reflete página
- [ ] Editor altera grid via `setGrid`
- [ ] ~4 testes passam

**Tests**: component · **Gate**: quick

---

### T37: Arrastar para reordenar (P2)

**What**: Modo edição com drag (`gesture-handler` + `reanimated`), drop chama `moveButton`, arrastar na borda troca página.
**Where**: `apps/mobile/src/features/deck/draggable-slot.tsx`
**Depends on**: T36
**Requirement**: GRID-04
**Tools**: MCP NONE · Skill: `search` (gesture-handler, reanimated atuais)

**Done when**:
- [ ] Component: drop em slot chama `moveButton` correto
- [ ] Manual: reordenar e reiniciar app → posição mantida
- [ ] ~3 testes passam

**Tests**: component · **Gate**: full

---

### T38: Spike foco de janela Windows ⚙ (P2)

**What**: Validar com koffi: AUMID → processo/janela (Win32 via path; UWP via `EnumWindows` + AUMID da janela) e foco (`ShowWindow`, ALT trick, `AttachThreadInput`, `SetForegroundWindow`) disparado de processo background.
**Where**: `docs/spikes/windows-focus.md`, `apps/agent/spikes/win-focus.ts`
**Depends on**: None
**Requirement**: FOCUS-01 (risco)
**Tools**: MCP NONE · Skill: `search` (koffi)

**Done when**:
- [ ] Resultado para Notepad, app Win32 multi-instância e 1 UWP
- [ ] Decisão: UWP suportado ou só fallback relançar

**Tests**: none (spike) · **Gate**: —

---

### T39: Abrir ou focar — Windows (P2)

**What**: `focusOrLaunchWin(aumid)`: resolve janela (abordagem do spike) → foca; sem processo ou falha → `launchWin`. Integrado no launcher para Windows.
**Where**: `apps/agent/src/platform/win/focus.ts`
**Depends on**: T38, T15
**Requirement**: FOCUS-01, FOCUS-02, FOCUS-03
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] koffi mockado: processo existente → foca e não lança; ausente → lança; foco falha → lança
- [ ] ⚙ Manual: Notepad aberto → focado, sem 2ª instância
- [ ] ~4 testes passam

**Tests**: unit · **Gate**: quick

---

### T40: Ícone — macOS [P] (P3)

**What**: `iconMac(bundleId)` → PNG 128px base64 via JXA (`NSWorkspace.iconForFile`) usando `osascript -l JavaScript` (args array); cache em disco.
**Where**: `apps/agent/src/platform/mac/icon.ts`
**Depends on**: T4
**Requirement**: ICON-01
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] execFile mockado: retorna base64; falha → null
- [ ] Manual: ícone de app com `Assets.car` (ex. app do sistema) correto
- [ ] ~3 testes passam

**Tests**: unit · **Gate**: quick

---

### T41: Ícone — Windows [P] (P3)

**What**: `iconWin(aumid)` → PNG via `IShellItemImageFactory` (`shell:AppsFolder\<AUMID>`) em PowerShell `Add-Type`; cache em disco.
**Where**: `apps/agent/src/platform/win/icon.ts`
**Depends on**: T4, T6
**Requirement**: ICON-01
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] execFile mockado: retorna base64; falha → null
- [ ] ⚙ Manual: ícone Win32 e UWP
- [ ] ~3 testes passam

**Tests**: unit · **Gate**: quick

---

### T42: Handler `app.icon` no agente (P3)

**What**: Router `app.icon` → valida no catálogo → impl plataforma → `app.icon.result` (`png` ou `null`).
**Where**: `apps/agent/src/server/handlers.ts`
**Depends on**: T17, T40, T41
**Requirement**: ICON-01
**Tools**: MCP NONE · Skill: NONE

**Done when**:
- [ ] Integration: id válido → png; inválido → null sem chamar impl
- [ ] ~3 testes passam

**Tests**: integration · **Gate**: quick

---

### T43: Cache e exibição de ícones no app (P3)

**What**: Cache por `agentId + appId` (arquivo via `expo-file-system` ou MMKV), busca sob demanda no picker e no DeckButton, fallback ícone genérico.
**Where**: `apps/mobile/src/features/deck/app-icon.tsx`, `apps/mobile/src/features/deck/icon-cache.ts`
**Depends on**: T42, T25
**Requirement**: ICON-02, ICON-03
**Tools**: MCP NONE · Skill: `search` (expo-file-system SDK 58)

**Done when**:
- [ ] Cache hit não chama `request`; png null → genérico
- [ ] ~5 testes passam

**Tests**: unit + component · **Gate**: quick

---

## Validation

### Check 1: Granularity

| Task | Scope | Status |
| --- | --- | --- |
| T1 | Config raiz (coeso) | ⚠️ OK (scaffold) |
| T2 | constants + protocol (mesmo pacote, coeso) | ⚠️ OK |
| T3, T7, T8, T9, T12–T16, T18, T30, T31, T33, T35, T40, T41 | 1 módulo | ✅ |
| T4, T5 | Scaffold de 1 workspace | ⚠️ OK (scaffold) |
| T6, T38 | 1 spike | ✅ |
| T10 | server + auth + router (1 subsistema, 3 arquivos coesos) | ⚠️ OK |
| T11, T17, T32, T42 | 1 comando/handler | ✅ |
| T19 | app.json + root layout (1 conceito: shell) | ⚠️ OK |
| T20 | 1 serviço (manager + store + hook) | ⚠️ OK |
| T21 | 1 store | ✅ |
| T22, T28 | 1 tela | ✅ |
| T23 | 2 componentes pequenos da mesma barra | ⚠️ OK |
| T24 | switcher + empty + tela perfil | ⚠️ OK (mesma feature) |
| T25, T26, T27, T34, T36, T37, T39, T43 | 1 componente/função | ✅ |
| T29 | docs + checklist | ✅ |

### Check 2: Diagram ↔ Depends on

| Task | Depends on (body) | Diagram | Status |
| --- | --- | --- | --- |
| T1 | — | — | ✅ |
| T2, T3 | T1 | T1 → | ✅ |
| T4, T5 | T1 | T1 → | ✅ |
| T6 | — | sem deps | ✅ |
| T7, T8 | T4 | T4 → | ✅ |
| T9 | T4, T2 | T4, T2 → | ✅ |
| T10 | T2, T7 | T2, T7 → | ✅ |
| T11 | T3, T8, T9, T10 | anotado | ✅ |
| T12, T14 | T4 | T4 → | ✅ |
| T13, T15 | T4, T6 | T4 → (← T6) | ✅ |
| T16 | T12, T13 | ✅ | ✅ |
| T17 | T10, T14, T15, T16 | ✅ | ✅ |
| T18, T19 | T5 | T5 → | ✅ |
| T20 | T2, T5 | ✅ | ✅ |
| T21 | T2, T18 | T18 → (← T2) | ✅ |
| T22 | T3, T20, T21 | ✅ | ✅ |
| T23, T25, T26 | T20 | T20 → | ✅ |
| T24 | T21 | T21 → | ✅ |
| T27 | T21, T25 | ✅ | ✅ |
| T28 | T19, T22, T23, T24, T26, T27 | ✅ | ✅ |
| T29 | T11, T17, T28 | ✅ | ✅ |
| T30, T31 | T4 | T4 → | ✅ |
| T32 | T11, T30, T31 | ✅ | ✅ |
| T33 | T5 | T5 → | ✅ |
| T34 | T33, T23 | ✅ | ✅ |
| T35 | T21 | T21 → | ✅ |
| T36 | T35, T27 | ✅ | ✅ |
| T37 | T36 | ✅ | ✅ |
| T38 | — | sem deps | ✅ |
| T39 | T38, T15 | ✅ | ✅ |
| T40 | T4 | T4 → | ✅ |
| T41 | T4, T6 | ✅ | ✅ |
| T42 | T17, T40, T41 | ✅ | ✅ |
| T43 | T42, T25 | ✅ | ✅ |

Tasks [P] na mesma fase não dependem entre si: ✅ (T2/T3, T4/T5/T6, T7/T8/T9, T12–T15, T18/T19, T23–T26, T30/T31, T40/T41).

### Check 3: Test co-location

| Task | Layer | Matrix | Task says | Status |
| --- | --- | --- | --- | --- |
| T1 | config | none | none | ✅ |
| T2, T3 | shared | unit | unit | ✅ |
| T4 | agent módulo (cli parse) | unit | unit | ✅ |
| T5 | config + 1 tela | component | component | ✅ |
| T6, T38 | spike | none | none | ✅ |
| T7, T8, T9, T16 | agent puro | unit | unit | ✅ |
| T12–T15, T30, T31, T39–T41 | agent platform | unit | unit | ✅ |
| T10, T11, T17, T32, T42 | agent server/CLI | integration | integration | ✅ |
| T18, T20, T21, T33, T35 | mobile store/service | unit | unit | ✅ |
| T19, T22–T28, T34, T36, T37 | mobile componente/tela | component | component | ✅ |
| T29 | docs | none | none | ✅ |
| T43 | service + componente | unit + component | unit + component | ✅ |

### Check 4: Token budget

| Phase | Tasks | Estimate | Status |
| --- | --- | --- | --- |
| 1 | T1 s, T2 m, T3 s | 15+12+20+12 = 59k | ✅ |
| 2 | T4 m, T5 c, T6 s | 15+20+35+12 = 82k | ⚠️ |
| 3 | T7 s, T8 s, T9 s, T10 m, T11 m | 15+12+12+12+20+20 = 91k | ⚠️ |
| 4 | T12 m, T13 m, T14 s, T15 s | 15+20+20+12+12 = 79k | ✅ |
| 5 | T16 s, T17 m | 15+12+20 = 47k | ✅ |
| 6 | T18 s, T19 m, T21 m | 15+12+20+20 = 67k | ✅ |
| 7 | T20 c, T22 m | 15+35+20 = 70k | ✅ |
| 8 | T23 m, T24 m, T25 m, T26 m | 15+80 = 95k | ⚠️ |
| 9 | T27 s, T28 m, T29 s | 15+12+20+12 = 59k | ✅ |
| 10 | T30 s, T31 s, T32 m | 15+12+12+20 = 59k | ✅ |
| 11 | T33 m, T34 m | 15+20+20 = 55k | ✅ |
| 12 | T35 m, T36 m, T37 m | 15+60 = 75k | ✅ |
| 13 | T38 s, T39 c | 15+12+35 = 62k | ✅ |
| 14 | T40 m, T41 m, T42 m, T43 m | 15+80 = 95k | ⚠️ |

Nota: a fase 6 contém T21 (← T18) sequencial; a fase 7 contém T20 que não depende da fase 6 e pode rodar em paralelo com ela.
