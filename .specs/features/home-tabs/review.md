# Review — home-tabs

**Date:** 2026-11-24

✅ = corrigido (`6a86200`, `b8ac47e`, `39eed4e`, `81cb6e3`).

| | |
|---|---|
| **Mode** | Local (`main`, base `2e77bc3`) |
| **Scope** | 57 arquivos (sem `.specs/` e lockfile), 33 commits |
| **Subagents** | 6 de 6 — Security, Requirements, Tests, Architecture, Regression, Performance |
| **Docs loaded** | `home-tabs/context.md`, `home-tabs/spec.md`, `home-tabs/design.md`, `home-tabs/tasks.md`, `TESTING.md`, `AGENTS.md` (mobile), `CLAUDE.md` (global) |
| **Findings** | 14 em 10 arquivos (0 SECURITY, 0 CRITICAL, 1 PERFORMANCE, 3 WARNING, 10 SUGGESTION) |

---

### SECURITY (0)

Nenhum. `osascript`/`sips`/`media-control` via `execFile`/`spawn` com array de args (sem shell); `audio.mute.target` e `media.command.command` são `z.enum` mapeados para args fixos; handlers e broadcasts só após auth.

### CRITICAL (0)

### PERFORMANCE (1)

- ✅ `apps/agent/src/commands/start.ts:82-92` — `replay()` usa `broadcast`: cada cliente que entra faz **todos** os conectados receberem de novo `audio.state` + `media.snapshot()` com artwork (até ~150 KB). No app, nova referência de `artwork` invalida o `useMemo` do data URI e re-decodifica a imagem. Baixo impacto com 1 celular. Fix: replay só para o socket novo (ex.: `onClientAuthenticated(send)` no ws-server).

### WARNING (3)

- ✅ `apps/agent/src/media/media-watcher.ts:27,97-98,133` — `bin: string | null` é caminho morto em produção: `start.ts` só cria o watcher quando `mediaBin` existe e o handler já responde erro com `media` null. Ausência do binário tratada duas vezes. Fix: tipar `bin: string`, remover guards + teste `bin: null` (ou sempre criar com `bin: null` e tirar o ternário de `start.ts`).
- ✅ `apps/agent/src/media/artwork.ts:9` — `MAX_ARTWORK_CHARS = 150_000` deixa mensagem chegar a ~150 KB; spec (edge case) pede ≤ ~100 KB, design aprovou 150 K. Fix: baixar para ~100_000 ou alinhar o spec. Risco prático baixo (spike: ~4–17 K).
- ✅ `apps/agent/src/media/media-watcher.ts:84` — fallback `shrink(...).catch(() => null)` (falha do `sips`) sem teste. Fix: caso com `shrink` rejeitando → `media` preenchido, `artwork: null`.

### SUGGESTION (10)

- `apps/agent/src/server/handlers.ts:49,54` + `router.ts:28` — `runHandler` descarta o erro sem log: falhas de `osascript`/`media-control` em `audio.mute`/`media.command` somem sem rastro (comportamento pré-existente do router, agora com mais caminhos dependentes). Fix: logar no `catch` do router.
- `apps/agent/src/audio/audio-monitor.ts:52` — poll engole erro do `osascript` a cada 2 s; falha persistente deixa mutes desabilitados sem log. Fix: logar a primeira falha de uma sequência.
- `apps/agent/src/media/media-watcher.ts:109` — reset do backoff (`attempt = 0` ao receber linha) sem teste.
- `apps/agent/src/media/media-watcher.ts:93` — falha em `publish` (`appName` rejeita) mantendo a fila viva sem teste; idem fallback `'Desconhecido'` sem bundle id.
- `apps/agent/src/media/artwork.ts:36-38` — falha do `sips` + limpeza do tmpdir sem teste.
- Exports sem consumidor: `StreamLine` (`stream-state.ts:25`), `AudioMonitorOptions` (`audio-monitor.ts:4`), `ControlHandlerDeps` (`handlers.ts:37`), `ChartPaths` (`chart-path.ts:6`), `Progress` (`use-progress.ts:6`). Fix: remover `export`.
- `apps/mobile/src/features/home/home-screen.tsx:58-71` — dois `<MuteButton>` repetem a mesma derivação (muted/disabled/onPress). Fix: mapear `[target, label, key]`.
- ✅ `apps/agent/src/commands/start.ts:65` — `volume && createAudioMonitor(...)` vs `mediaBin ? createMediaWatcher(...) : null`: mesma intenção, estilos diferentes. Fix: ternário nos dois.
- `apps/mobile/src/features/home/home-screen.tsx:80-84` — layout final (mutes na linha dos gráficos, mídia embaixo em largura total) diverge de context/design (mídia + mutes na linha 2). Mudança pedida e validada no device; atualizar design.md/context.md.
- `apps/mobile/src/features/home/use-progress.ts:30` — design pede tick "só tocando e tela focada"; código checa só `playing` (tick continua com a tab Apps ativa). Fix: considerar foco ou ajustar design.

---

### Requirements

32/32 critérios de aceite ✅ PASS; edge cases ✅ exceto tamanho máximo da capa (⚠️ WARNING acima). 22/22 tasks refletidas no diff; sem scope creep; sem SPEC_DEVIATION.

### Files With No Findings

Demais arquivos de produção (tabs, `chart-path`/`area-chart`, `metric-card`, `mute-button`, `media-card`, `use-toggle-mute`, `use-media-command`, `history`, stores, `connection-manager`, `volume.ts`, `stream-state.ts` lógica, `client-gate`, `protocol.ts`).

### Highlights

- **Security:** sem shell em nenhum comando novo; protocolo fechado com enums; erros internos não vazam ao cliente.
- **Requirements:** todos os critérios de aceite implementados e rastreáveis às tasks.
- **Tests:** cada módulo novo do agente com teste próprio; handlers testados ponta a ponta via WS (feliz + erro); `setMedia` mantém/troca/limpa capa coberto.
- **Architecture:** `createClientGate` reaproveitado por métricas, áudio e mídia; funções puras separadas de efeitos com deps injetáveis.
- **Regression:** nenhuma API inventada — expo-blur, expo-router/ui, expo-symbols (11 ícones) e react-native-svg conferidos em node_modules.
- **Performance:** serviços só rodam com cliente; capa só na troca de faixa; seletores zustand granulares; tick de progresso isolado e só tocando.
