# Claude Usage Tasks

**Design**: `.specs/features/claude-usage/design.md`
**Testing**: `.specs/codebase/TESTING.md`
**Status**: Done

Convenções:
- IDs `C<N>`, para não colidir com `T<N>`/`H<N>`.
- Commit por task: `feat(<scope>): <desc> [C<N>]`. Scopes: `shared`, `agent`, `mobile`, `docs`.
- Gates (`TESTING.md`):
  - quick = `npm run typecheck && npm test -w <ws>`
  - full = na raiz, `npm run typecheck && npm run lint && npm test`
- Tools padrão: MCP NONE. Skill `search` em task que toca API de lib externa (RN/SVG, `fetch`/`AbortSignal`).
- 📱 = validação manual no aparelho ao fim da task.
- 🔒 = task que manipula a credencial: seguir a seção *Credential Handling* do design. Token nunca em log, disco, argv ou fio.

Slices:
- Phases 1a–1d: story P1 *Tokens* + *Visibilidade*. É a fatia vertical completa, com a % sempre `null`.
- Phase 2: story P1 *Porcentagem*, que liga o endpoint.
- Phase 3: validação final.

---

## Execution Plan

### Phase 1a: Protocolo + núcleo puro do agente — **Est. tokens**: ~67k
```
C1 [P] ──┐
C2 [P] ──┴→ C3
```
(C1 e C2 sem deps; C3 ← C1, C2)

### Phase 1b: Serviço + wiring do agente — **Est. tokens**: ~55k
```
C3 → C4 → C5
```
(C4 ← C2, C3; C5 ← C4)

### Phase 1c: Mobile — estado + peças visuais — **Est. tokens**: ~67k
```
C6 [P]   (← C1)
C7 [P]
C8 [P]
```

### Phase 1d: Mobile — card + home — **Est. tokens**: ~47k
```
C6, C7, C8 → C9 → C10 📱
```
(C9 ← C6, C7, C8; C10 ← C9)

### Phase 2: Porcentagem oficial (endpoint) — **Est. tokens**: ~67k
```
C11 [P] 🔒 ──┐
C12 [P] 🔒 ──┼→ C13 🔒
C4 ──────────┘
```
(C11 e C12 sem deps; C13 ← C4, C11, C12)

### Phase 3: Validação final — **Est. tokens**: ~27k
```
C5, C10, C13 → C14 📱
```

### Phase 3b: Persistência da % (achado da C14) — **Est. tokens**: ~47k
```
C13 → C15 🔒 → C14 📱 (retomar)
```

---

## Task Breakdown

### C1: Schema `claude.usage` no protocolo [P]

**What**:
- `usagePeriodSchema`, `claudeUsageSchema`, membro `claude.usage` (`usage` nullable) na `agentMessageSchema`;
- tipos `UsagePeriod`/`ClaudeUsage`;
- constante `CLAUDE_USAGE_INTERVAL_MS = 300_000`.

**Where**: `packages/shared/src/protocol.ts`, `packages/shared/src/constants.ts` (+ testes em `packages/shared/test/`)
**Depends on**: None
**Reuses**: padrão de `media.state` (nullable)
**Requirement**: CLU-04

**Tools**: MCP NONE · Skill NONE

**Done when**:
- [x] `parseAgentMessage` aceita:
  - `{type:'claude.usage', usage:null}`;
  - payload completo;
  - `tokens`/`percent` `null` por período.
- [x] `parseAgentMessage` rejeita:
  - `tokens` negativo ou não inteiro;
  - `percent` negativo;
  - `usage` ausente.
- [x] `percent > 100` aceito (só `min(0)`).
- [x] `PROTOCOL_VERSION` inalterado.
- [x] Gate quick (`-w packages/shared`) passa; ≥5 testes novos.

**Tests**: unit · **Gate**: quick

---

### C2: Ledger incremental dos JSONL [P]

**What**: `jsonl-ledger.ts` com:
- `parseUsageLine` (pura);
- `createJsonlLedger({ root, fs })`: `refresh(since)` incremental com offset por arquivo, `entries()` e `prune(before)`;
- dedupe por `message.id:requestId`;
- tipo `UsageEntry` exportado.

**Where**: `apps/agent/src/claude/jsonl-ledger.ts` + `apps/agent/test/claude/jsonl-ledger.test.ts`
**Depends on**: None
**Reuses**: padrão de deps injetáveis (`media-watcher.ts`)
**Requirement**: CLU-01, CLU-02
**Nota (execução)**: sem `FsLike`. Os testes usam diretório temporário real, como `identity.test.ts`. O critério de mtime é provado com `utimes`.

**Tools**: MCP NONE · Skill NONE

**Done when**:
- [x] Linha `assistant` com `usage` vira `UsageEntry`.
- [x] Viram `null`:
  - linha sem `usage`;
  - JSON inválido;
  - linha sem `message.id`.
- [x] 3 linhas com o mesmo `id`+`requestId` resultam em 1 entrada.
- [x] Busca recursiva inclui `<sessão>/subagents/*.jsonl`.
- [x] Arquivos com `mtime < since` não são lidos (fs fake conta as leituras).
- [x] Segundo `refresh` lê só os bytes novos.
- [x] Linha final sem `\n` não é consumida e o offset para antes dela.
- [x] Arquivo truncado (`size < offset`) relido do 0; arquivo removido sai do mapa de offsets.
- [x] `root` inexistente → `refresh` retorna `false`, sem lançar.
- [x] `prune(before)` remove entradas antigas.
- [x] Gate quick (`-w apps/agent`) passa; ≥11 testes.

**Tests**: unit · **Gate**: quick

---

### C3: `computeUsage` (janelas, fórmula, visibilidade)

**What**: função pura que transforma `entries` + `WeeklyUsage | null` + `hasJsonl` + `now` + `dayStart` em `ClaudeUsage | null`. Também exporta o tipo `WeeklyUsage`.

**Where**: `apps/agent/src/claude/compute-usage.ts` + `apps/agent/test/claude/compute-usage.test.ts`
**Depends on**: C1, C2
**Reuses**: tipos `ClaudeUsage` (C1) e `UsageEntry` (C2)
**Nota (execução)**: recebe `dayStart: number`, não uma função `timeZoneStart`. Quem chama (C4) calcula a meia-noite local.
**Requirement**: CLU-02, CLU-03, CLU-09, CLU-10, CLU-13

**Tools**: MCP NONE · Skill NONE

**Done when**:
- [x] Soma `input + output + cacheCreation`; `cache_read` não entra (o fixture o inclui para provar).
- [x] Hoje = `[dayStart, now]`.
- [x] Semana:
  - `windowStartedAt`, quando presente;
  - senão `resetsAt − 7d`;
  - sem weekly, `now − 7d`.
- [x] `dayPercent = week% × dayTokens ÷ weekTokens`; `weekTokens = 0` → 0; sem weekly → `null`.
- [x] `hasJsonl = false` → tokens `null` nos dois períodos.
- [x] Retorna `null` quando:
  - `!hasJsonl && weekly === null`;
  - `weekTokens = 0` e `week%` é 0 ou `null`.
- [x] `weekTokens = 0` com `week% > 0` → payload visível com tokens `0`.
- [x] Gate quick passa; ≥10 testes.

**Tests**: unit · **Gate**: quick

---

### C4: `claude-usage-service` (tick, mudança, snapshot)

**What**: serviço com:
- `start()` compatível com `createClientGate`: tick imediato e depois `setTimeout` encadeado de 5 min, sem sobreposição;
- `snapshot()`;
- emissão só quando o resultado muda;
- `prune` por tick;
- dep injetável opcional `weekly: () => Promise<WeeklyUsage | null>`, padrão `async () => null` (ligada na C13);
- estado preservado entre stop/start.

**Where**: `apps/agent/src/claude/claude-usage-service.ts` + `apps/agent/test/claude/claude-usage-service.test.ts`
**Depends on**: C2, C3
**Reuses**: chained `setTimeout` de `metrics.ts`; `sameMedia` (JSON compare) de `media-watcher.ts`
**Requirement**: CLU-01, CLU-04

**Tools**: MCP NONE · Skill NONE

**Done when**:
- [x] Primeiro tick emite `claude.usage`; tick seguinte com o mesmo resultado não emite.
- [x] Mudança nos tokens emite de novo.
- [x] Stop cancela o timer (fake timers) e o tick em voo não emite depois do stop.
- [x] Exceção no ledger é logada e o próximo tick é agendado mesmo assim.
- [x] `snapshot()` antes do primeiro tick → `{type:'claude.usage', usage:null}`.
- [x] Gate quick passa; ≥6 testes.

**Tests**: unit · **Gate**: quick

---

### C5: Wiring no agente (`start.ts` + capacidade de plataforma)

**What**:
- `PlatformControls.claudeUsage: boolean`, `true` só em darwin;
- `createLiveServices` cria o serviço, registra `createClientGate(claude.start)` e inclui `claude.snapshot()` no `replay`.

**Where**: `apps/agent/src/platform/index.ts`, `apps/agent/src/commands/start.ts` (+ testes em `apps/agent/test/commands/start.test.ts`)
**Depends on**: C4
**Reuses**: padrão `mediaBin`/`volume` em `createLiveServices`
**Requirement**: CLU-04
**Nota (execução)**: `PlatformControls.claudeProjects: string | null` (o caminho dos transcripts) no lugar de `claudeUsage: boolean`. Segue o padrão de `mediaBin` e permite injetar uma pasta temporária no teste de integração.

**Tools**: MCP NONE · Skill NONE

**Done when**:
- [x] Cliente `ws` real recebe `claude.usage` logo após `auth.ok` (servidor em porta 0, `HOME`/root fake com 1 JSONL de fixture).
- [x] Com `claudeUsage: false`, nenhuma mensagem `claude.usage` é enviada.
- [x] Testes existentes de `start` continuam passando.
- [x] Gate full passa.

**Tests**: integration · **Gate**: full

---

### C6: Estado `claude` no mobile [P]

**What**:
- `ProfileConnection.claude` + `setClaude`;
- `reset` preserva `claude`;
- `case 'claude.usage'` no `connection-manager`;
- hook `useClaudeUsage`.

**Where**: `apps/mobile/src/features/connection/{store,connection-manager,use-connection}.ts` (+ testes em `__tests__/`)
**Depends on**: C1
**Reuses**: `patch`, padrão `setMedia`/`useMediaState`, `fake-web-socket.ts`
**Requirement**: CLU-04, CLU-07
**Nota (execução)**: os 3 comportamentos (store, `null` e `reset` preservando o valor) ficaram em 1 teste de fluxo no `connection-manager.test.ts`.

**Tools**: MCP NONE · Skill NONE

**Done when**:
- [x] Mensagem `claude.usage` no fake WS → `store.claude` atualizado; `usage:null` → `null`.
- [x] `reset(id)` mantém `claude` e zera `metrics`/`audio`/`media` como antes.
- [x] Gate quick (`-w apps/mobile`) passa; ≥3 testes novos.

**Tests**: unit · **Gate**: quick

---

### C7: `formatTokens` [P]

**What**: formatador puro de tokens abreviados.

**Where**: `apps/mobile/src/features/claude-usage/format-tokens.ts` + `__tests__/format-tokens.test.ts`
**Depends on**: None
**Reuses**: —
**Requirement**: CLU-06

**Tools**: MCP NONE · Skill NONE

**Done when**:
- [x] Casos:

  | Entrada | Saída |
  | --- | --- |
  | `0` | `0` |
  | `850` | `850` |
  | `999` | `999` |
  | `1000` | `1k` |
  | `1049` | `1k` |
  | `1050` | `1.1k` |
  | `10000` | `10k` |
  | `10500` | `10.5k` |
  | `999_949` | `999.9k` |
  | `999_950` | `1M` |
  | `1_200_000` | `1.2M` |
  | `2_500_000_000` | `2.5B` |

- [x] Ponto decimal independente do locale.
- [x] Gate quick passa; ≥12 casos.

**Tests**: unit · **Gate**: quick

---

### C8: `UsageRing` + `ClaudeIcon` [P]

**What**: anel SVG (trilho + arco, começa às 12h, sentido horário, clamp em 100, "—" quando `null`) e ícone do Claude como `Path` inline.

**Where**: `apps/mobile/src/features/claude-usage/{usage-ring,claude-icon}.tsx` + `__tests__/usage-ring.test.tsx`
**Depends on**: None
**Reuses**: `react-native-svg` (como em `area-chart.tsx`), `formatPercent`
**Requirement**: CLU-11, CLU-07
**Nota (execução)**:
- O teste mocka `react-native-svg` como `View`, porque o host recebe o `transform` e as cores já processados.
- Sem arco em 0%: o cap arredondado desenharia um ponto.
- Ícone: starburst de 10 raios gerado por código, não é o path oficial da marca.
- Cor em `colors.ts`.

**Tools**: MCP NONE · Skill `search` (`react-native-svg` `Circle`/`strokeDashoffset`/`rotation`)

**Done when**:
- [x] `percent=45` → texto `45%` e `strokeDashoffset = C × 0.55`.
- [x] `percent=130` → texto `130%` e offset `0`.
- [x] `percent=null` → texto `—`, sem arco (só o trilho).
- [x] Ícone renderiza com `fill="#d97757"` e fica oculto para acessibilidade.
- [x] Gate quick passa; ≥4 testes.

**Tests**: component · **Gate**: quick

---

### C9: `ClaudeUsageCard`

**What**: card com dois `UsageBlock` (Hoje | Semana), ícone no canto, `accessibilityLabel` por bloco, esmaecido quando o status não é `online` e `null` quando não há usage.

**Where**: `apps/mobile/src/features/claude-usage/claude-usage-card.tsx` + `__tests__/claude-usage-card.test.tsx`
**Depends on**: C6, C7, C8
**Reuses**: estilo e dimmed do `MetricCard`
**Requirement**: CLU-05, CLU-07

**Tools**: MCP NONE · Skill NONE

**Done when**:
- [x] Com o store populado: "Hoje" mostra `12%`/`340k` e "Semana" mostra `45%`/`1.2M`.
- [x] `tokens:null` → `—`; `percent:null` → anel com `—`.
- [x] Status `offline` → opacity 0.4 com os valores mantidos.
- [x] `claude:null` → nada é renderizado.
- [x] Gate quick passa; ≥5 testes.

**Tests**: component · **Gate**: quick

---

### C10: Linha 60/40 na home 📱

**What**: `PlayerRow` em `home-screen.tsx`: `MediaCard` em `flex-[3]` e `ClaudeUsageCard` em `flex-[2]` só quando houver usage.

**Where**: `apps/mobile/src/features/home/home-screen.tsx` + `__tests__/home-screen.test.tsx`
**Depends on**: C9
**Reuses**: `MediaCard` sem mudança de API
**Requirement**: CLU-05, CLU-14

**Tools**: MCP NONE · Skill NONE

**Done when**:
- [x] Sem usage: só `MediaCard`, e o card Claude não aparece (query por label).
- [x] Com usage: os dois cards renderizam na mesma linha.
- [x] Testes existentes da home continuam passando.
- [x] 📱 No aparelho: capa, título truncado e 3 controles do `MediaCard` cabem em 60% sem sobreposição; os dois cards ficam com a mesma altura.
- [x] Gate full passa.

**Tests**: component · **Gate**: full

---

### C11: `readClaudeToken` (Keychain) [P] 🔒

**What**: lê `Claude Code-credentials` via `execFile('security', [...,'-w'])` e retorna o `accessToken`, ou `null` quando: falha, JSON inválido, sem token, ou `expiresAt <= now`. Nada é logado com conteúdo.

**Where**: `apps/agent/src/claude/keychain-credential.ts` + `apps/agent/test/claude/keychain-credential.test.ts`
**Depends on**: None
**Reuses**: padrão `execFile` injetável de `platform/mac/*`
**Requirement**: CLU-08
**Nota (execução)**: usa `/usr/bin/security` com caminho absoluto, porque o LaunchAgent roda com PATH mínimo. Os erros são descartados inteiros, já que o texto pode citar o segredo.

**Tools**: MCP NONE · Skill NONE

**Done when**:
- [x] Args exatos: `['find-generic-password', '-s', 'Claude Code-credentials', '-w']`, sem shell.
- [x] Token válido retornado; expirado → `null`; JSON inválido → `null`; erro do `execFile` → `null`.
- [x] Nenhum `log` recebe o token ou o stdout (spy em `log`).
- [x] Gate quick passa; ≥5 testes.

**Tests**: unit · **Gate**: quick

---

### C12: `fetchWeeklyUsage` + `parseWeeklyUsage` [P] 🔒

**What**: GET no endpoint fixo com os headers do spike (`Authorization`, `anthropic-beta: oauth-2025-04-20`, `User-Agent`) e timeout de 10 s. Parser zod de `seven_day` e `seven_day_breakdown.window_started_at`. Retorna `ok | rate_limited | failed`.

**Where**: `apps/agent/src/claude/oauth-usage.ts` + `apps/agent/test/claude/oauth-usage.test.ts`
**Depends on**: None
**Reuses**: zod (já é dependência via shared)
**Requirement**: CLU-08, CLU-12
**Nota (execução)**:
- Sem `zod`, que não é dependência direta do agente: o parser usa type guards, como `stream-state.ts`.
- `timeoutMs` é injetável, para provar o abort no teste.

**Tools**: MCP NONE · Skill `search` (Node `fetch` + `AbortSignal.timeout`)

**Done when**:
- [x] Fixture com a shape real do spike (incluindo campos extras e codinomes `null`) vira `{utilization: 9, resetsAt, windowStartedAt}`.
- [x] `resets_at` com microssegundos é parseado corretamente.
- [x] Sem `seven_day_breakdown` → `windowStartedAt: null`.
- [x] 429 → `rate_limited`; 401/500/timeout/shape inválido → `failed`.
- [x] URL e headers exatos verificados no fake `fetch`.
- [x] O token não aparece em erro nem em log.
- [x] Gate quick passa; ≥8 testes.

**Tests**: unit · **Gate**: quick

---

### C13: Ligar a % no serviço (último valor bom + backoff + UA) 🔒

**What**: no `claude-usage-service`, a dep padrão `weekly` passa a usar `readClaudeToken` → `fetchWeeklyUsage`. O serviço também passa a:
- manter o último `WeeklyUsage` válido até `resetsAt`;
- aplicar backoff em 429 (5→10→20→30 min, reset no `ok`);
- pular o fetch sem token;
- resolver o UA com `claude --version` uma vez por start, com fallback `FALLBACK_CLAUDE_CODE_VERSION`.

**Where**: `apps/agent/src/claude/claude-usage-service.ts` (+ testes no mesmo arquivo de teste da C4)
**Depends on**: C4, C11, C12
**Reuses**: deps injetáveis de C11/C12
**Requirement**: CLU-08, CLU-09, CLU-10, CLU-12
**Nota (execução)**:
- A lógica (último valor bom, backoff e UA) foi para um módulo próprio, `weekly-source.ts` (SRP). O serviço mantém o default `null` e o `start.ts` injeta `createWeeklySource()`.
- `StartDeps.claudeWeekly` permite que o teste de integração não toque no Keychain real.
- O UA é resolvido uma vez por fonte, não por start.
- Foram 7 testes no `weekly-source` e 1 no serviço.

**Tools**: MCP NONE · Skill NONE

**Done when**:
- [x] `ok` → % no payload; falha seguinte mantém a % anterior.
- [x] Depois de `resetsAt` sem novo `ok`, a % vira `null`.
- [x] Sequência de 429 → próximos fetches em +5/+10/+20/+30/+30 min (fake timers); `ok` volta ao ciclo de 5 min.
- [x] Token `null` → `fetch` não é chamado.
- [x] UA `claude-code/<versão>` vem do `execFile('claude',['--version'])` fake; a falha usa o fallback.
- [x] Gate full passa; ≥7 testes novos.

**Tests**: unit · **Gate**: full

---

### C14: Validação final + checklist manual 📱

**What**: adicionar a seção *Claude usage* em `docs/manual-checklist.md` e executá-la no aparelho com o agente real.

**Where**: `docs/manual-checklist.md`
**Depends on**: C5, C10, C13
**Reuses**: formato da checklist existente
**Requirement**: CLU-01 … CLU-14 (verificação)

**Tools**: MCP NONE · Skill NONE

**Done when**:
- [x] A % de "Semana" bate com o `/usage` do Claude Code (dentro de 5 min).
- [x] Os tokens de Hoje/Semana batem com a soma manual (script ad hoc com dedupe e sem `cache_read`).
- [x] Desconectar o Wi-Fi do celular → card esmaecido com o último valor.
- [x] Mac sem uso na semana → só `MediaCard` em 100%.
- [x] Agente iniciado via autostart (LaunchAgent): a % aparece. Se não aparecer, registrar no `STATE`/design (risco do Keychain sob launchd).
- [x] Gate build passa.

**Nota (execução)**:
- A validação achou que a % some quando o agente reinicia com o token expirado. Isso virou a C15.
- O app do aparelho era um build release de 24/11: foi preciso reinstalar (`expo run:android --variant release`).
- `expo-doctor` falha por versões menores do SDK desatualizadas, que já estavam assim antes desta branch.
- Os itens "token expirado" e "sem uso na semana" foram cobertos por teste, sem reprodução no aparelho.

**Tests**: none (docs/manual) · **Gate**: build

---

### C15: Persistir a última % válida 🔒

**What**: `weekly-store.ts` (load/save em JSON, só números, `0600`), ligado no `createWeeklySource` (carrega na 1ª chamada, salva a cada `ok`) e no `start.ts` (pasta de config do agente).
**Where**: `apps/agent/src/claude/weekly-store.ts`, `apps/agent/src/claude/weekly-source.ts`, `apps/agent/src/commands/start.ts` (+ testes)
**Depends on**: C13
**Reuses**: `configDir` de `identity.ts`; padrão de diretório temporário de `identity.test.ts`
**Requirement**: CLU-15

**Tools**: MCP NONE · Skill NONE

**Done when**:
- [x] `save` → `load` devolve o mesmo valor; arquivo com modo `0600` e só as 3 chaves.
- [x] Arquivo ausente ou inválido → `null`, sem lançar.
- [x] Source sem token usa o valor salvo; valor salvo com `resetsAt` passado → `null`.
- [x] `ok` salva o novo valor.
- [x] Gate full passa.

**Tests**: unit · **Gate**: full

---

## Validation

### Check 1: Task Granularity

| Task | Scope | Status |
| --- | --- | --- |
| C1 | schema + 1 constante (shared) | ✅ coeso |
| C2 | 1 módulo (parser puro + ledger, mesmo arquivo) | ✅ coeso |
| C3 | 1 função pura | ✅ |
| C4 | 1 serviço | ✅ |
| C5 | wiring (flag de plataforma + `createLiveServices`) | ⚠️ 2 arquivos, mesma mudança |
| C6 | estado `claude`: store + case + hook | ⚠️ 3 arquivos, 1 conceito (segue o padrão `setMedia`) |
| C7 | 1 função | ✅ |
| C8 | 2 componentes SVG pequenos | ⚠️ coeso (primitivas visuais do card) |
| C9 | 1 componente | ✅ |
| C10 | 1 componente (`PlayerRow`) | ✅ |
| C11 | 1 função | ✅ |
| C12 | 1 função + parser | ✅ coeso |
| C13 | 1 serviço (extensão) | ✅ |
| C14 | 1 doc | ✅ |

### Check 2: Diagram-Definition Cross-Check

| Task | Depends on (body) | Diagram | Status |
| --- | --- | --- | --- |
| C1 | — | raiz 1a [P] | ✅ |
| C2 | — | raiz 1a [P] | ✅ |
| C3 | C1, C2 | C1, C2 → C3 | ✅ |
| C4 | C2, C3 | C3 → C4 (C2 transitivo via C3, anotado) | ✅ |
| C5 | C4 | C4 → C5 | ✅ |
| C6 | C1 | 1c (← C1) | ✅ |
| C7 | — | 1c [P] | ✅ |
| C8 | — | 1c [P] | ✅ |
| C9 | C6, C7, C8 | C6, C7, C8 → C9 | ✅ |
| C10 | C9 | C9 → C10 | ✅ |
| C11 | — | 2 [P] | ✅ |
| C12 | — | 2 [P] | ✅ |
| C13 | C4, C11, C12 | C4, C11, C12 → C13 | ✅ |
| C14 | C5, C10, C13 | C5, C10, C13 → C14 | ✅ |

As tasks [P] de cada fase não dependem entre si.

### Check 3: Test Co-location

| Task | Layer | Matrix | Task | Status |
| --- | --- | --- | --- | --- |
| C1 | shared schemas | unit | unit | ✅ |
| C2 | agent módulo puro (fs mock) | unit | unit | ✅ |
| C3 | agent módulo puro | unit | unit | ✅ |
| C4 | agent módulo (serviço) | unit | unit | ✅ |
| C5 | agent servidor WS / CLI | integration | integration | ✅ |
| C6 | mobile store / ConnectionManager | unit | unit | ✅ |
| C7 | mobile util | unit | unit | ✅ |
| C8 | mobile componente | component | component | ✅ |
| C9 | mobile componente | component | component | ✅ |
| C10 | mobile tela | component | component | ✅ |
| C11 | agent módulo (`execFile` mock) | unit | unit | ✅ |
| C12 | agent módulo (`fetch` mock) | unit | unit | ✅ |
| C13 | agent módulo (serviço) | unit | unit | ✅ |
| C14 | docs | none | none | ✅ |

### Check 4: Phase Token Budget

| Phase | Tasks | Estimate | Status |
| --- | --- | --- | --- |
| 1a | C1 simples + C2 médio + C3 médio | 15 + 12 + 20 + 20 = 67k | ✅ |
| 1b | C4 médio + C5 médio | 15 + 20 + 20 = 55k | ✅ |
| 1c | C6 médio + C7 simples + C8 médio | 15 + 20 + 12 + 20 = 67k | ✅ |
| 1d | C9 médio + C10 simples | 15 + 20 + 12 = 47k | ✅ |
| 2 | C11 simples + C12 médio + C13 médio | 15 + 12 + 20 + 20 = 67k | ✅ |
| 3 | C14 simples | 15 + 12 = 27k | ✅ |
