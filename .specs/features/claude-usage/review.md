# Claude Usage — Review

**Data:** 2026-12-15
**Branch:** `feat/claude-usage` → `main`

| | |
|---|---|
| **Mode** | Local |
| **Scope** | 41 arquivos, 25 commits |
| **Subagents** | 6 de 6: Security, Requirements, Tests, Architecture, Regression e Performance |
| **Docs loaded** | `claude-usage/spec.md`, `claude-usage/context.md`, `claude-usage/design.md`, `claude-usage/tasks.md`, `TESTING.md`, `CLAUDE.md` (global), `manual-checklist.md` |
| **Findings** | 25 em 16 arquivos (achados repetidos entre subagentes contados uma vez) |

Verificação: conferi os achados de maior severidade no código antes de consolidar. Os arquivos `.jsonl` atuais chegam a no máximo 18 MB (194 arquivos), por isso o achado de leitura inteira caiu para baixa prioridade.

---

## SECURITY (0)

Nenhum. O token não aparece em log, argv, disco nem protocolo. A URL é fixa, os erros são engolidos de propósito e o arquivo salvo tem modo 0600, com testes para cada ponto.

## CRITICAL (0)

## WARNING (6)

- **`apps/agent/src/claude/compute-usage.ts:51,55`: "Hoje" passa de "Semana" no dia do reset. — ✅ Corrigido.** `dayTokens` conta desde a meia-noite local, mesmo quando a janela semanal começou depois dela. O reset atual é sábado às 18:00. Das 18:00 até a meia-noite, `dayTokens > weekTokens` e a % de Hoje fica maior que a da Semana. Isso acontece toda semana, por cerca de 6h. Correção: na fórmula, usar os tokens desde `max(dayStart, weekStart)`, ou seja, a fatia de hoje *desta* semana. O número de tokens exibido continua seguindo o calendário. Falta teste com `windowStartedAt > dayStart`. *(Requirements + Tests)*
- **`apps/agent/src/claude/keychain-credential.ts:34` e `weekly-source.ts:16`: `execFile` sem timeout. — ✅ Corrigido.** Se o `security` ficar preso esperando um diálogo de ACL do Keychain, ou se o `claude --version` travar, o `tick` não termina e não reagenda. O card congela para sempre, sem log. No caso da versão, o resultado fica em cache (`userAgent ??=`), então a próxima chamada também trava. Correção: passar `{ timeout: 5_000 }` nos dois, com a assinatura injetável aceitando `options`. *(Security)*
- **`apps/agent/src/claude/claude-usage-service.ts:79` com `commands/start.ts:97`: o replay manda `usage: null` antes da primeira leitura. — ✅ Corrigido.** Quando o agente reinicia, o celular reconecta e recebe `null`. O card, que estava esmaecido, some e a linha do player vai para 100%. Ele volta segundos depois, quando a primeira leitura termina. Correção: não fazer replay de `claude` enquanto não houver leitura. *(Regression)*
- **`.specs/features/claude-usage/design.md:125,130,161,311`: design desatualizado.** O documento ainda fala em validação "com zod", em `timeZoneStart` e em `PlatformControls.claudeUsage: boolean`, e não menciona `weekly-source.ts` como dono do backoff. As "Notas (execução)" do tasks.md registram esses desvios, mas o design não. O Done-when da C5 (`tasks.md:217`) ainda cita `claudeUsage: false`. *(Architecture + Requirements)*
- **`apps/agent/src/claude/jsonl-ledger.ts:29`, `oauth-usage.ts:23`, `keychain-credential.ts:13`: `isRecord` repetido.** Somando `media/stream-state.ts:6`, são 4 cópias, o que fere a regra DRY. Extrair para um módulo do agente. *(Architecture + Regression)*
- **Lacunas de teste:** *(Tests)*
  - `weekly-store.ts:39-40`: o `chmod` de um arquivo antigo com modo 0644 não tem teste.
  - `claude-usage-service.ts:44`: falta o caso de `prune(Math.min(...))` em que `dayStart` vence.
  - `claude-usage-service.ts:36,65`: o estado mantido entre `stop` e `start` não é testado.
  - `jsonl-ledger.ts:111`: a falha de leitura de um único arquivo não é testada.

## PERFORMANCE (3)

- **`apps/agent/src/claude/weekly-source.ts:90`: cada reconexão faz um fetch. — ✅ Corrigido.** O gate chama `start()` toda vez que o número de clientes passa de 0 para 1, e cada `start` faz `tick` → Keychain + GET imediatamente. Com o Wi-Fi do celular instável, isso vira várias chamadas por minuto, o que leva a 429 e a até 30 min sem dados. Correção: intervalo mínimo de `CLAUDE_USAGE_INTERVAL_MS` entre fetches OK. *(Performance)*
- **`apps/agent/src/claude/claude-usage-service.ts:59-76`: leituras concorrentes.** Se houver `stop` e `start` enquanto uma leitura está em andamento, duas `read()` rodam sobre o mesmo ledger. O resultado sai certo por causa do dedupe, mas o I/O e o fetch ficam duplicados. Correção: reaproveitar a promise que já está em andamento. *(Performance)*
- **`apps/agent/src/claude/jsonl-ledger.ts:69`: a primeira leitura carrega o arquivo inteiro.** Buffer, string e split ficam ao mesmo tempo na memória, cerca de 3× o tamanho do arquivo. Hoje o maior arquivo tem 18 MB, o que dá um pico de ~54 MB uma única vez. Prioridade baixa. Ler em blocos ou com `readline` resolveria. *(Security + Performance)*

## SUGGESTION (16)

- `jsonl-ledger.ts:32`: `count` aceita valores negativos e fracionários. A mensagem resultante falha em `int().min(0)` e o celular a descarta em silêncio. O mesmo vale para `utilization < 0` em `oauth-usage.ts:36`. Aceitar só inteiros ≥ 0. *(Security + Requirements)*
- `jsonl-ledger.ts:79` e `claude-usage-service.ts:30`: os defaults `root` e `ledger` nunca são usados, e `root` repete o caminho de `platform/index.ts`. Tornar os dois parâmetros obrigatórios. *(Architecture + Regression)*
- `commands/start.ts:143`: `configDir` é resolvido duas vezes (aqui e dentro de `loadOrCreateIdentity`). Resolver uma vez só. *(Architecture)*
- `jsonl-ledger.ts:106`: `listJsonl(...).catch(() => [])` engole também `EACCES` e `EMFILE`. Logar tudo que não for `ENOENT`. *(Regression)*
- `apps/mobile/.../connection/store.ts:100`: `claude` sobrevive ao `reset` e um agente sem o serviço nunca o limpa. Caso raro: re-parear com um PC Windows. *(Regression)*
- `jsonl-ledger.ts:17`: `entries()` deveria retornar `readonly UsageEntry[]`. *(Architecture)*
- `jsonl-ledger.ts:99,117`: `&&` usado para efeito colateral dentro de `forEach`. Trocar por `filter` ou `for…of`. *(Architecture)*
- `apps/mobile/.../usage-ring.tsx:40`: o literal `'—'` repete `PLACEHOLDER` do card. *(Architecture)*
- `weekly-store.ts:17`: `as Record<string, unknown>` sobre JSON externo. Usar um guard. *(Regression)*
- `weekly-source.ts:68`: grava em disco a cada fetch OK, mesmo sem mudança. *(Performance)*
- `jsonl-ledger.ts:98`: dá para pular o `JSON.parse` de linhas que não contêm `"usage"`. *(Performance)*
- `spec.md` CLU-01: o texto diz "quando o agente inicia", mas o serviço só roda com cliente conectado (por design). *(Requirements)*
- Testes: *(Tests)*
  - `installedClaudeVersion` não tem teste.
  - `platformControls.claudeProjects` não tem teste.
  - `parseUsageLine` não cobre contagem inválida nem linha sem `timestamp`.
  - O log das falhas do store não é verificado.

---

## Files With No Findings

- `packages/shared/src/protocol.ts`, `packages/shared/src/constants.ts`: mudança aditiva, compatível com versões antigas nos dois sentidos.
- `apps/agent/src/identity.ts`, `apps/agent/src/platform/index.ts`
- `apps/mobile/src/features/claude-usage/{claude-icon,claude-usage-card,format-tokens,colors}.ts(x)`
- `apps/mobile/src/features/connection/{connection-manager,use-connection}.ts`, `apps/mobile/src/features/home/home-screen.tsx`

---

## Requirements

- 15/15 tasks com commit.
- Critérios de aceite: CLU-02 a CLU-09 e CLU-11 a CLU-15 ✅.
- CLU-01 ⚠️: só o texto da spec diverge (o serviço é ativado pelo gate).
- CLU-10 ⚠️: o caso do dia do reset (primeiro WARNING).
- Os edge cases da spec estão todos tratados.
- Sem scope creep. Os desvios estão documentados nas "Notas (execução)".

---

## Highlights

- **Security:** o token fica isolado. `/usr/bin/security` com argv fixo, erros engolidos inteiros, URL fixa, sem refresh, e o protocolo só carrega números.
- **Requirements:** a C15 nasceu da validação no aparelho e foi rastreada em spec, context, design e tasks.
- **Tests:** os testes de segredo espionam todo o `console`, o teste de timeout usa um `AbortSignal` real e existe um teste do offset antigo num arquivo recriado.
- **Architecture:** o serviço ao vivo (gate + `setTimeout` encadeado + replay) segue o padrão de metrics e media.
- **Regression:** nenhum import fantasma nem API inexistente, e `tsc` passa limpo. A mudança no protocolo é aditiva e não precisou de bump de versão.
- **Performance:** a leitura incremental por offset e o dedupe antes do broadcast fazem o celular receber `claude.usage` só quando o valor muda.

---

## Correções (2026-12-15)

O usuário escolheu corrigir os 4 achados prioritários. Cada um tem teste escrito antes (RED→GREEN):

1. **Fatia de Hoje:** quando a janela semanal começa depois da meia-noite, a % de Hoje usa só os tokens da janela atual. O número de tokens exibido continua contando desde a meia-noite.
2. **Timeout:** `SUBPROCESS_TIMEOUT_MS = 5_000` no `security` e no `claude --version`. `installedClaudeVersion` passou a ser exportado e testável.
3. **Intervalo mínimo:** depois de um fetch OK, o próximo só acontece após `CLAUDE_USAGE_INTERVAL_MS`, mesmo que clientes reconectem antes.
4. **Replay:** `snapshot()` devolve `null` até a primeira leitura, e o replay pula esse caso. Efeito colateral: uma primeira leitura sem uso agora emite `usage: null`, o que corrige o card antigo que ficava no celular.

Gate: typecheck, lint, agent (198), mobile (246) e shared (35) passam. Os demais achados (WARNING de design.md, `isRecord`, lacunas de teste, PERFORMANCE restantes e SUGGESTION) ficam em aberto.
