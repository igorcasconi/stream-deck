# Review — stream-deck

**Data:** 2026-11-24

| | |
|---|---|
| **Mode** | Local (sem remoto; base = `313026a`, commit das specs) |
| **Scope** | 173 arquivos (sem locks/imagens), 63 commits |
| **Subagents** | 6 of 6 — Security, Requirements, Tests, Architecture, Regression, Performance |
| **Docs loaded** | `stream-deck/spec.md`, `stream-deck/context.md`, `stream-deck/design.md`, `stream-deck/tasks.md`, `TESTING.md`, `AGENTS.md` (mobile), `CLAUDE.md` (global), `manual-checklist.md`, `README.md` |
| **Gates** | 279 testes passando (agent 82, mobile 175, shared 22); `tsc` limpo nos 3 pacotes |
| **Corrigidos** | SECURITY, 3 CRITICAL e 5 PERFORMANCE — ✅ marcados abaixo (commits `6d42ca8`…`HEAD`) |
| **Findings** | 3 CRITICAL · 1 SECURITY · 5 PERFORMANCE · 14 WARNING · 26 SUGGESTION |

Windows (T6, T13, T15, T31 manual, T38, T39, T41) adiado por decisão ("Mac primeiro") — não contado como falha.

---

## SECURITY (1)

- ✅ **`apps/agent/src/server/ws-server.ts:88` — WebSocketServer sem `maxPayload`.** Default do `ws` = 100 MiB; frames aceitos e parseados (2× `JSON.parse`) antes do auth. Host sem token na LAN pressiona memória/CPU do PC (agente sempre ligado via KeepAlive). Maior mensagem legítima do cliente < 200 B. **Fix:** `new WebSocketServer({ server: http, maxPayload: 16 * 1024 })`; opcional `.max(256)` nos `z.string()` de `token`/`appId`/`reqId`.

## CRITICAL (3)

- ✅ **`apps/mobile/src/features/connection/components/connection-banner.tsx:6` — banner "Re-escanear QR" não aparece com agente fora do ar (CONN-03).** Banner só cobre `offline` (NetInfo sem rede) e `unauthorized`. Agente parado ou IP trocado → status `reconnecting` indefinidamente, sem banner e sem caminho para `/pair`. Contradiz design (tabela de erros) e README. Teste só cobre `offline`/`unauthorized`. **Fix:** incluir `reconnecting` (ou após N tentativas) no banner + teste.
- ✅ **`apps/mobile/src/features/profiles/profile-switcher.tsx:10` — sem como parear um 2º PC.** Únicos caminhos para `/pair`: `EmptyState` (só sem perfis) e o banner (só offline/unauthorized). Com 1 perfil online, impossível adicionar outro PC — bloqueia o Independent Test de PROF e o item pendente do checklist. **Fix:** botão "+ Parear" fixo no `ProfileSwitcher`.
- ✅ **`apps/mobile/app.json:14` — APK release não conecta (`ws://` cleartext bloqueado).** Cleartext só está liberado nos manifests debug; main manifest sem `usesCleartextTraffic` e targetSdk ≥ 28 → OkHttp recusa `ws://`. O fluxo "APK instalável" do README (`assembleRelease`) gera app que nunca conecta; device test passou com dev build. **Fix:** plugin `expo-build-properties` → `android.usesCleartextTraffic: true`; registrar no design o risco aceito (token em claro na LAN).

## PERFORMANCE (5)

- ✅ **`apps/mobile/src/app/index.tsx:18` + `apps/mobile/src/features/deck/app-icon.tsx:17` — deck inteiro re-renderiza a cada métrica (2 s).** `useConnection` assina `status` e `metrics`; `Deck` e cada `AppIcon` só usam `status`. Pager com `removeClippedSubviews={false}` mantém todas as páginas → ~45 árvores de botão reconciliadas a cada 2 s, 24/7. **Fix:** `useConnectionStatus(id)` que seleciona só `status`.
- ✅ **`apps/mobile/src/features/deck/app-icon.tsx:26` — data URI ~25 KB remontada a cada render.** **Fix:** `useMemo` do `source` por `png` (+ item acima).
- ✅ **`apps/agent/src/platform/mac/list-apps.ts:82` — 3 spawns de `plutil` por app em lotes com barreira.** ~900–1500 processos por scan com 300–500 apps; lote espera o mais lento. **Fix:** 1 `plutil -convert json -o -` por app (fallback `-extract`) + `createLimiter` no lugar de `mapInBatches`.
- ✅ **`apps/agent/src/apps/catalog.ts:35` — TTL expirado bloqueia `list`/`find` até o rescan.** Picker aberto após > 60 s espera scan inteiro (ligado aos timeouts corrigidos em `f7a770d`). **Fix:** stale-while-revalidate (devolve snapshot e revalida em background).
- ✅ **`apps/mobile/src/features/deck/icon-cache.ts:34` — cache de ícones sem limite nem limpeza.** ~12,5 MB por perfil rolando picker de 500 apps; ícones órfãos ao remover perfil. **Fix:** apagar chaves `${id}:` no `remove` do perfil; opcional limitar.

## WARNING (14)

**Funcional / requisitos**
- `apps/mobile/src/features/status-bar/metrics-view.tsx:27` — `reconnecting` aparece como "Offline"; spec pede status "reconectando" (CONN-01).
- `apps/agent/src/commands/pair.ts:14` — `pair` usa `identity.port`; agente iniciado com `--port N` gera QR com porta errada (AUTO-05). Só comentado no código, não no README. Fix: persistir `--port` ou aceitar `pair --port`.
- `apps/agent/src/identity.ts:50` — `readIdentity` trata qualquer erro (JSON corrompido, EACCES) como "não existe" → regenera token em silêncio e desautoriza todos os celulares. Fix: só `ENOENT` → null; demais relançam ou logam.

**Arquitetura / duplicação**
- `apps/agent/src/apps/catalog.ts:7` — `Catalog.get` virou código morto após `catalog.find` (só usado em teste). Remover e atualizar design.
- `apps/mobile/src/features/connection/socket.ts:19` + `apps/agent/src/server/ws-server.ts:15` — close codes 4001/4008 duplicados; contrato do protocolo deve viver em `packages/shared/src/constants.ts`.
- `apps/agent/src/apps/launcher.ts:1` (+ `platform/index.ts:3`) — abstração de plataforma importa `LaunchResult` de `platform/mac`; T15 (Windows) terá de importar de `mac/`. Criar `platform/types.ts`.
- `apps/mobile/src/features/connection/components/action-button.tsx:8` — primitivo de UI usado por deck/profiles/telas mora em `features/connection`; design prevê `components/ui/`.
- `apps/mobile/src/app/settings.tsx:13` (+ `profile/[id].tsx:8`, `pair.tsx:10`) — `goBack`/`leave` triplicado. Extrair `goBackOrHome` em `src/lib/navigation.ts`.

**Testes**
- `apps/mobile/src/features/deck/icon-cache.ts:28` + `apps/agent/src/platform/mac/icon.ts:14` — fix de concorrência (`f7a770d`) sem teste de regressão; remover o limiter não quebra nada.
- `apps/agent/src/server/ws-server.ts:96` — `clearTimeout(authTimer)` após `auth.ok` não testado (regressão fecharia todo cliente com 4008 após 3 s).
- `apps/mobile/src/features/connection/connection-manager.ts:117` — contratos sem teste: resposta com `type` errado → `agent_error`; reconnect de `unauthorized` com mesmo endereço; `dispose()`; mensagem inválida/reqId desconhecido ignorados.
- `apps/agent/src/commands/start.ts:46` — gate de métricas não testa parar quando o último cliente sai.

**Segurança (baixa)**
- `apps/agent/src/commands/start.ts:92` — QR com token gravado em `~/Library/Logs/stream-deck-agent.log` a cada restart do KeepAlive (log 0644 dentro de dir 0700). Imprimir QR só com `process.stdout.isTTY`; sem TTY, sugerir `pair`.
- `apps/mobile/app.json:14` — `allowBackup` default `true`: MMKV com token vai para o Auto Backup do Google. Fix: `"allowBackup": false`.

## SUGGESTION (26)

**Segurança**
- `ws-server.ts:97` — mensagem não-auth antes do auth não fecha conexão; fechar com 4001.
- `start.ts:84` — bind em todas as interfaces sem filtro de origem; recusar `remoteAddress` fora de loopback/faixas privadas (reusar `network.ts`).
- `identity.ts:72` — sem rotação de token; `pair --reset-token` preservando `agentId`.

**Testes**
- `use-deck-drag.ts:68` / `deck-pager.tsx:71` — só borda direita testada: faltam saída da zona, borda esquerda, clamp, unmount no meio, offset de `measureInWindow` ≠ 0.
- `use-launch-app.ts:47` — resposta após unmount; teste de reset espiona `setTimeout` (implementação) e restaura fora de `finally`.
- `use-weather.ts:41` — 1ª carga falhando, política de retry, troca para cidade; mock `location` não resetado.
- `label-editor.tsx:16` — rótulo em branco → `undefined`; Cancelar; spy de `Alert` não restaurado.
- `sync.ts:31` — perfil ativo removido (disconnect sem connect); NetInfo `isConnected: null`.
- `icon-cache.ts:66` — transição offline → online buscando ícone.
- `platform/index.ts` — ramo win32 / plataforma não suportada sem teste.

**Arquitetura / limpeza**
- `list-apps.ts:91` — `mapInBatches` duplica `createLimiter` (ver PERFORMANCE).
- `launch.ts:6` + `autostart/types.ts:1` — `ExecFile` duplicado; `RequestMessage` quase igual em agent/mobile → mover para shared.
- `app-picker.tsx:10` — `AppsListRequest` escrito à mão; derivar de `RequestMessage`/`ResponseFor` como icon-cache e use-launch-app.
- `cli.ts:23` / `identity.ts:32` / `qr.ts:12` — validação de porta em 3 lugares; `portSchema` em shared.
- `profiles/store.ts:43` — `grid: { rows; cols }` redeclara `Grid` importado.
- `status-bar.tsx:12` / `profiles/store.ts:24` — nomes `StatusBar` e `DeckButton` colidem (aliases `DeckStatusBar`, `DeckButtonData` ×3).
- `platform/index.ts:12` / `autostart/index.ts:7` — wrappers `(id) => fn(id)` sem efeito.
- Exports sem consumidor: `LAUNCH_AGENT_LABEL`, `launchAgentPlist`, `RUN_VALUE_NAME`, `launcherScript`, `USAGE`, `ICON_SIZE`, `macAppDirs`, `HEARTBEAT_INTERVAL_MS`, `OpenResult` (agent); `BACKOFF_BASE_MS`, `BACKOFF_JITTER`, `PROBE_TIMEOUT_MS`, `IDLE_CONNECTION`, `PAGE_PADDING`, `SLOT_GAP`, `EDGE_ZONE`, `RESULT_RESET_MS`, `parseForecast`, `parseCities`, `WEATHER_SETTINGS_STORAGE_KEY` (mobile); `osSchema`, `agentInfoSchema`, `appEntrySchema`, `clientMessageSchema` (shared).
- `apps/mobile/package.json:6` — deps do template sem uso: `@expo/ui`, `expo-glass-effect`, `expo-symbols`, `expo-image`, `expo-web-browser`, `expo-device`.
- `apps/mobile/assets/images/*` — PNGs do template órfãos (~440 KB); README/LICENSE do scaffold.
- Placeholder `#737373` hardcoded 4× (`app-picker.tsx:187`, `label-editor.tsx:30`, `settings.tsx:61`, `profile/[id].tsx:52`) → `colors.placeholder`.
- `use-immersive-mode.ts:11` — `setVisibilityAsync` é deprecated (uso intencional e justificado); citar a deprecação no comentário.
- `list-apps.ts:25` — `/Applications/Utilities` e `/System/Applications/Utilities` varridos 2× (o `Set` esconde).

**Requisitos / docs**
- Desvios sem registro no design: `limit.ts` (shared), `catalog.find`, cache de ícones em disco no agente.
- Tabela de erros do design: toast "App não encontrado"/"timeout" virou só borda vermelha + `accessibilityValue` genérico.
- `spec.md` traceability: `AUTO-01..05` ainda "In Tasks" com T30/T32 concluídas.

---

## Files With No Findings

Avaliados sem achado: `packages/shared/src/{protocol,qr,parse-json,constants}.ts`; agent `metrics.ts`, `network.ts`, `pairing.ts`, `server/{auth,router,handlers}.ts`, `commands/{install,uninstall}.ts`, `autostart/{mac,win}.ts`, `platform/mac/{launch,icon}.ts` (exceto pontos acima); mobile `features/connection/{probe,backoff,pair-flow,use-pair-scan,store}.ts`, `features/deck/{deck-grid,draggable-slot,drag-overlay,drop-target,page-indicator,app-picker-filter}.tsx?`, `features/profiles/grid-layout.ts`, `features/status-bar/{clock,format}`, `features/weather/{api,location,wmo,settings-store}.ts`, `lib/*`.

---

## Highlights

- **Security:** `tokenMatches` faz sha256 nos dois lados + `timingSafeEqual` (tempo constante, sem vazar tamanho); nenhum shell — tudo `execFile` com argv; allowlist do catálogo em `app.open` e `app.icon`.
- **Requirements:** rastreabilidade commit → task (`[T<N>]`) exemplar; checklist manual honesto sobre o pendente.
- **Tests:** `ws-server.test.ts` com servidor real em porta 0 e close codes exatos; drag testado com `createGestureController` sem mockar reanimated.
- **Architecture:** `grid-layout.ts` 100% puro e imutável; `packages/shared` como fonte única do protocolo; DI por default params em todo o código.
- **Regression:** zero imports fantasma; APIs de gesture-handler v3, worklets, mmkv e reanimated conferidas nos `.d.ts`; fix `55dadcc` do `SharedValue.set` correto.
- **Performance:** sampler com `setTimeout` encadeado só com cliente autenticado; icon-cache com dedupe in-flight + limiter + leitura síncrona do cache; picker bem virtualizado.
