# Claude Usage Design

**Spec**: `.specs/features/claude-usage/spec.md`
**Context**: `.specs/features/claude-usage/context.md`
**Status**: Draft

---

## Spike Results (2026-12-15)

Verificado neste Mac (Claude Code 2.1.333). Partes ainda não verificadas estão marcadas.

### JSONL

- Linhas `type: "assistant"` têm `message.usage.{input_tokens, output_tokens, cache_creation_input_tokens, cache_read_input_tokens}`, `timestamp` (ISO UTC), `message.id` e `requestId`.
- **Duplicatas confirmadas:** a mesma mensagem aparece em 3+ linhas com o mesmo `message.id` + `requestId` e `usage` idêntico (uma linha por bloco de conteúdo). Isso confirma a dedupe da spec.
- Os JSONL de subagentes ficam em `<projeto>/<sessão>/subagents/agent-*.jsonl`. A busca precisa ser recursiva.
- Volume: 174 MB / 186 arquivos no total, dos quais só 80 com mtime dentro de 7 dias. Arquivos com mtime anterior ao início da janela são ignorados sem abrir.

### Endpoint `/api/oauth/usage`

- `GET https://api.anthropic.com/api/oauth/usage` → **200**, com os headers:
  - `Authorization: Bearer <accessToken>`
  - `anthropic-beta: oauth-2025-04-20`
  - `User-Agent: claude-code/<versão>`
- Campos usados: `seven_day.utilization` (float, escala 0–100; amostra: `9.0`) e `seven_day.resets_at` (ISO com microssegundos, ex.: `2026-12-20T21:00:01.001094+00:00`).
- `seven_day_breakdown.window_started_at` (string) também existe e dá o início da janela direto, sem calcular. A resposta tem dezenas de outros campos (codinomes, `null`); o parser lê só os acima e ignora o resto.
- **Não verificado (relatos da comunidade):**
  - rate limit agressivo sem o `User-Agent` `claude-code/*` (429 persistente mesmo com 10 min);
  - com esse UA, ~3 min seria seguro;
  - não há `Retry-After`.
  - Fontes: [anthropics/claude-code#31637](https://github.com/anthropics/claude-code/issues/31637), [Claude-Code-Usage-Monitor#202](https://github.com/Maciek-roboblog/Claude-Code-Usage-Monitor/issues/202).

### Credencial

- Keychain, serviço `Claude Code-credentials` (conta = usuário do macOS). O segredo é um JSON `{ claudeAiOauth: { accessToken, refreshToken, expiresAt (epoch ms), … } }`.
- `accessToken` expira em ~1h, e é o Claude Code quem renova. Renovar por fora queima o `refreshToken` (uso único) e desloga o Claude Code (relato em #31637), por isso **o agente nunca renova**.
- A leitura via `security find-generic-password -s … -w` funcionou sem diálogo do Keychain neste Mac. Sob launchd (autostart) **não foi verificado**.

---

## Architecture Overview

O agente ganha o serviço `claude-usage`, com o mesmo formato dos serviços ao vivo:
- roda sob `createClientGate`, só com cliente conectado;
- faz broadcast só quando o valor muda;
- envia o estado atual para clientes que entram depois (`replay`).

O serviço junta duas fontes independentes (JSONL e endpoint), calcula as janelas e emite `claude.usage`. No mobile, a nova mensagem entra no `connection store`, e a home renderiza o card ao lado do `MediaCard`.

```mermaid
graph LR
  subgraph Agente Mac
    J[jsonl-ledger<br/>leitura incremental + dedupe] --> S[claude-usage service<br/>tick 5 min]
    K[keychain-credential] --> O[oauth-usage<br/>GET /api/oauth/usage]
    O --> S
    S --> C[compute-usage<br/>janelas + fórmula + visibilidade]
    C --> S
    S -->|broadcast na mudança + replay| WS[ws-server]
  end
  WS -->|claude.usage| CM[connection-manager]
  CM --> ST[connection store<br/>claude: ClaudeUsage or null]
  ST --> H[HomeScreen<br/>linha 60/40]
  H --> CC[ClaudeUsageCard<br/>UsageRing x2 + ícone]
```

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --- | --- | --- |
| `createClientGate` | `apps/agent/src/client-gate.ts` | Gate do serviço: só roda com cliente autenticado |
| `createLiveServices` | `apps/agent/src/commands/start.ts` | Registrar o serviço e acrescentar ao `replay` |
| Chained `setTimeout` | `apps/agent/src/metrics.ts` | Mesmo padrão de tick sem sobreposição |
| `parseJsonWith` / `agentMessageSchema` | `packages/shared/src/` | Novo membro `claude.usage` na union |
| `handleMessage` switch | `apps/mobile/src/features/connection/connection-manager.ts` | Novo `case 'claude.usage'` |
| `useConnectionStore` / `patch` | `apps/mobile/src/features/connection/store.ts` | Campo `claude` + `setClaude` |
| `MetricCard` (dimmed) | `apps/mobile/src/features/home/metric-card.tsx` | Padrão de opacity 0.4 offline |
| `react-native-svg` | `apps/mobile/src/features/home/area-chart.tsx` | Anel (`Circle` + `strokeDasharray`) e ícone (`Path`) |
| `formatPercent` | `apps/mobile/src/features/status-bar/format.ts` | % arredondada no centro do anel |

### Integration Points

| System | Integration Method |
| --- | --- |
| `~/.claude/projects/**/*.jsonl` | `fs.promises` (stat + leitura a partir do offset), sem watcher |
| macOS Keychain | `execFile('security', ['find-generic-password', '-s', 'Claude Code-credentials', '-w'])` a cada consulta |
| `api.anthropic.com` | `fetch` nativo do Node, timeout 10 s (`AbortSignal.timeout`) |
| Versão do Claude Code (UA) | `execFile('claude', ['--version'])` uma vez por start do serviço. Se falhar, constante `FALLBACK_CLAUDE_CODE_VERSION` |

---

## Components

### Agente — `apps/agent/src/claude/`

#### `jsonl-ledger.ts`

- **Purpose**: guardar as entradas de uso deduplicadas lidas dos JSONL, de forma incremental.
- **Interfaces**:
  - `createJsonlLedger(deps?: { root?: string; fs?: FsLike }): JsonlLedger`
  - `ledger.refresh(since: number): Promise<boolean>`: percorre `root` recursivamente e ignora arquivos com `mtime < since`. Lê de `offset[file]` até a última `\n` completa e avança o offset só até ali. Se `size < offset` (arquivo truncado ou substituído), recomeça do 0. Arquivos que somem perdem o offset. Retorna `false` se `root` não existe ou não há JSONL.
  - `ledger.entries(): readonly UsageEntry[]`: entradas mantidas, deduplicadas por chave.
  - `ledger.prune(before: number)`: descarta entradas com `ts < before`, para a memória não crescer.
- **Parsing**: função pura `parseUsageLine(line): UsageEntry | null`. Linha inválida, sem `usage` ou sem `message.id`/`requestId` → `null`. Com `requestId` ausente mas `message.id` presente, a chave usa só o `id`.
- **Dependencies**: `node:fs/promises`, `node:os` (`homedir`)
- **Reuses**: —

#### `keychain-credential.ts`

- **Purpose**: ler o access token do Claude Code no Keychain sob demanda, sem guardar nada.
- **Interfaces**: `readClaudeToken(deps?: { execFile? ; now? }): Promise<string | null>`
  - Retorna `null` quando: `security` falha, JSON inválido, sem `claudeAiOauth.accessToken`, ou `expiresAt <= now`. Com o token expirado o agente nem chama o endpoint (evita 401 e gasto de cota); o Claude Code renova quando voltar a ser usado.
- **Segurança**: ver a seção *Credential Handling*.

#### `oauth-usage.ts`

- **Purpose**: buscar a utilização semanal oficial.
- **Interfaces**:
  - `fetchWeeklyUsage(token: string, deps: { fetch?; userAgent: string }): Promise<WeeklyUsageResult>`
  - `type WeeklyUsageResult = { kind: 'ok'; usage: WeeklyUsage } | { kind: 'rate_limited' } | { kind: 'failed' }`
  - Função pura `parseWeeklyUsage(body: unknown): WeeklyUsage | null`, validada com zod (`seven_day.utilization`, `seven_day.resets_at`, `seven_day_breakdown.window_started_at` opcional).

#### `compute-usage.ts` (puro)

- **Purpose**: transformar entradas + utilização semanal no payload `ClaudeUsage | null`.
- **Interfaces**: `computeUsage(input: { entries: readonly UsageEntry[]; weekly: WeeklyUsage | null; hasJsonl: boolean; now: number; timeZoneStart: (now: number) => number }): ClaudeUsage | null`
- **Regras** (spec):
  - `weekStart = weekly?.windowStartedAt ?? (weekly ? resetsAt − 7d : now − 7d)`.
  - `dayStart = timeZoneStart(now)`, a meia-noite local. Injetada para teste.
  - `tokens(entry) = input + output + cacheCreation`.
  - `weekPercent = weekly?.utilization ?? null`
  - `dayPercent = weekPercent === null ? null : weekTokens === 0 ? 0 : weekPercent × dayTokens ÷ weekTokens`
  - Tokens: `hasJsonl` false → `null` (aparece "—"). Senão, a soma (pode ser 0).
  - **Visibilidade → `null`**:
    - sem fontes: `!hasJsonl && weekly === null`;
    - sem uso: `(weekTokens ?? 0) === 0 && (weekPercent ?? 0) === 0`.

#### `claude-usage-service.ts`

- **Purpose**: orquestrar o tick de 5 min, as duas fontes, o backoff e a detecção de mudança.
- **Interfaces**:
  - `createClaudeUsageService(deps: { onChange: (msg: ClaudeUsageMessage) => void; ledger?; readToken?; fetchUsage?; now?; log?; intervalMs?: number }): ClaudeUsageService`
  - `service.start(): () => void`: casa com `createClientGate`. Faz um tick imediato e depois encadeia `setTimeout(CLAUDE_USAGE_INTERVAL_MS)`.
  - `service.snapshot(): ClaudeUsageMessage`: usado no `replay`.
- **Tick**:
  1. `ledger.refresh(weekStart)` e `ledger.prune(weekStart − 1d)`.
  2. Consulta ao endpoint, se `now >= nextFetchAt` e houver token.
  3. `computeUsage`.
  4. Emite só se o JSON do resultado mudou (mesmo `sameX` do media watcher).
- **Último valor bom**: a última `WeeklyUsage` válida continua em uso enquanto `now < resetsAt`. Uma falha ou 429 isolado não derruba a % para "—". Passado o `resetsAt` sem valor novo, ela vira `null`.
- **Backoff em 429**: `nextFetchAt = now + min(5 min × 2^n, 30 min)`, com reset ao primeiro `ok`. Outra falha mantém o ciclo normal de 5 min.
- O estado (ledger, último weekly) sobrevive a stop/start do gate. Assim, reconectar não relê tudo do zero.

#### Wiring — `apps/agent/src/commands/start.ts`

- Em `createLiveServices`, o serviço é criado só quando `platform === 'darwin'` (Windows deferido): `createClientGate(claude.start)`, e o `replay` envia `claude.snapshot()`.
- Exige passar `platform` para `createLiveServices` (hoje recebe `controls`). Alternativa: um campo `claudeUsage?: boolean` em `PlatformControls`, decidido em `platformControls`. **Escolha:** o campo em `PlatformControls`. Segue o padrão `mediaBin`/`volume` (capacidade por plataforma) e não muda a assinatura.

#### `weekly-store.ts` (adicionado na validação; ver context.md → Persistência da %)

- **Purpose**: guardar a última `WeeklyUsage` válida entre reinícios do agente.
- **Location**: `apps/agent/src/claude/weekly-store.ts`. Arquivo `claude-weekly.json` na pasta de config do agente (`identity.configDir`), com modo `0600`.
- **Interfaces**: `createWeeklyStore(dir): WeeklyStore`, com `load(): Promise<WeeklyUsage | null>` (arquivo ausente ou inválido → `null`) e `save(usage): Promise<void>`.
- **Conteúdo**: só `{ utilization, resetsAt, windowStartedAt }`. O token nunca é gravado.
- **Uso**: `createWeeklySource({ store })` carrega na primeira chamada e salva a cada `ok`. O valor carregado segue a mesma regra do último valor bom (descartado após `resetsAt`).

### Shared — `packages/shared/src/`

- `protocol.ts`:
  - `usagePeriodSchema = z.object({ tokens: z.number().int().min(0).nullable(), percent: z.number().min(0).nullable() })`
  - `claudeUsageSchema = z.object({ today: usagePeriodSchema, week: usagePeriodSchema })`
  - Membro da union: `z.object({ type: z.literal('claude.usage'), usage: claudeUsageSchema.nullable() })`
  - Tipos `ClaudeUsage` e `UsagePeriod`.
- `constants.ts`: `CLAUDE_USAGE_INTERVAL_MS = 5 * 60_000`.
- **Sem bump de `PROTOCOL_VERSION`**: a mudança é aditiva, como `media.state` foi. Um app antigo descarta a mensagem desconhecida (`parseJsonWith` → `null`).

### Mobile — `apps/mobile/src/features/`

#### `connection/store.ts` + `connection-manager.ts` + `use-connection.ts`

- `ProfileConnection.claude: ClaudeUsage | null` (inicial `null`) e a ação `setClaude(id, usage)`.
- **`reset` preserva `claude`**, como `history`: offline mostra o último valor esmaecido (spec CLU-07). O `replay` do agente sobrescreve ao reconectar.
- `case 'claude.usage': return store.getState().setClaude(id, msg.usage)`.
- `useClaudeUsage(profileId)` é um seletor dedicado, para a home não re-renderizar a cada métrica.

#### `claude-usage/format-tokens.ts` (puro)

- `formatTokens(n: number): string`:
  - `< 1000` → inteiro;
  - acima disso, unidades `k`/`M`/`B` com 1 casa e sem `.0`;
  - promoção quando o arredondamento chega a 1000 (`999_950` → `1M`);
  - ponto decimal fixo (sem `Intl`).

#### `claude-usage/usage-ring.tsx`

- **Purpose**: anel SVG de ~56dp com o texto da % no centro.
- **Props**: `{ percent: number | null; size?: number; strokeWidth?: number }`
- Usa `Circle` de trilho (`#404040`, neutral-700) + `Circle` de arco (`#d97757`, `strokeDasharray = C`, `strokeDashoffset = C × (1 − clamp(p, 0, 100) / 100)`, `strokeLinecap="round"`), com `rotation=-90` em torno do centro para começar às 12h.
- `percent === null` → só o trilho e "—". O texto vem de `formatPercent(percent)`, que mostra o valor real mesmo acima de 100.

#### `claude-usage/claude-icon.tsx`

- Asterisco do Claude como `Path` SVG inline, ~16dp, `fill="#d97757"`, `accessibilityElementsHidden`.

#### `claude-usage/claude-usage-card.tsx`

- **Props**: `{ profileId: ProfileId }`. Lê `useClaudeUsage` e `useConnectionStatus`.
- Retorna `null` quando `usage === null` (o pai decide o layout; ver abaixo).
- Layout: `rounded-2xl bg-neutral-900 p-3`, `flex-row` com dois `UsageBlock` (`flex-1`) e o ícone em posição absoluta no canto superior direito.
- `UsageBlock`: `UsageRing` + coluna com o label (`text-sm text-neutral-400`) e os tokens (`text-base font-bold text-white`, `formatTokens` ou "—").
- `accessibilityLabel` por bloco: "Claude hoje 12%, 340k tokens".
- `opacity: 0.4` quando `status !== 'online'`.

#### `home/home-screen.tsx`

```tsx
function PlayerRow({ profileId }) {
  const usage = useClaudeUsage(profileId)
  return (
    <View className="flex-row gap-4">
      <View className="flex-[3]"><MediaCard profileId={profileId} /></View>
      {usage ? <View className="flex-[2]"><ClaudeUsageCard profileId={profileId} /></View> : null}
    </View>
  )
}
```

- `flex-[3]`/`flex-[2]` dá 60/40 do espaço livre (o gap fica fora). Sem `usage`, a wrapper do `MediaCard` ocupa 100%.
- A altura da linha é a do `MediaCard` (capa de 80 + p-3). O card Claude estica por `alignItems: stretch` (padrão do RN). Os `UsageBlock` centralizam o conteúdo na vertical.
- `MediaCard` não muda de API. Validar no device que capa + título truncado + 3 controles cabem em 60% (spec edge case).

---

## Data Models

```typescript
// agente — interno
interface UsageEntry {
  key: string // `${message.id}:${requestId}`
  ts: number // epoch ms (timestamp)
  input: number
  output: number
  cacheCreation: number
}

interface WeeklyUsage {
  utilization: number // 0–100, pode passar de 100
  resetsAt: number // epoch ms
  windowStartedAt: number | null // epoch ms
}

// shared — no fio
type UsagePeriod = { tokens: number | null; percent: number | null }
type ClaudeUsage = { today: UsagePeriod; week: UsagePeriod }
type ClaudeUsageMessage = { type: 'claude.usage'; usage: ClaudeUsage | null }
```

`percent` vai **sem arredondar**. O mobile arredonda na exibição (`formatPercent`), como já faz com a CPU.

---

## Credential Handling

Pedido explícito do usuário: garantir que o token não fique exposto.

| Regra | Como |
| --- | --- |
| Nenhuma cópia persistida | O Keychain é a única fonte. O agente lê a cada consulta (5 min) e não grava em disco, config ou cache |
| Vida curta em memória | Token só dentro de `readClaudeToken` → `fetchWeeklyUsage`. Não fica em closure ou estado do serviço |
| Nunca em log | Logs de erro usam só `kind`/status HTTP. Nunca a mensagem do `execFile`, headers ou body do request |
| Nunca no fio | O payload `claude.usage` tem só números. Token, `accountUuid`, `subscriptionType` etc. não saem do agente |
| Nunca em argv | O token não vai em argumento de processo (visível em `ps`): o request é feito por `fetch` dentro do Node |
| Só leitura | O agente não renova o token nem toca no `refreshToken`. Assim não quebra a sessão do Claude Code |
| Host fixo | URL `https://api.anthropic.com/api/oauth/usage` constante, sem override por config ou env |
| Testes | Fakes de `execFile`/`fetch` com token fictício. Um teste garante que o `log` nunca recebe o token |

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| --- | --- | --- |
| `~/.claude/projects` inexistente | `hasJsonl = false`, tokens `null` | "—" nos tokens; se também não houver %, card some |
| Linha JSONL inválida/incompleta | Ignorada; offset só avança até a última `\n` | Nenhum |
| JSONL truncado/removido | Offset resetado/descartado | Nenhum (próximo tick recontabiliza) |
| Erro de I/O num arquivo | Log curto, segue com os demais | Tokens podem ficar levemente baixos até o próximo tick |
| Sem credencial / token expirado | `readClaudeToken` → `null`, sem request | % = último valor bom até `resetsAt`; depois "—" |
| HTTP 401/5xx/timeout/shape inválido | `failed`; mantém o último valor bom | Igual acima |
| HTTP 429 | Backoff exponencial 5→30 min | Igual acima |
| `claude --version` falha | UA com `FALLBACK_CLAUDE_CODE_VERSION` | Nenhum |
| Exceção no tick | Capturada; próximo tick agendado mesmo assim | Nenhum (valor anterior permanece) |

---

## Tech Decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| Início da janela semanal | `seven_day_breakdown.window_started_at`, fallback `resets_at − 7d` | Campo direto confirmado no spike; o fallback cobre a remoção do campo |
| Polling sem watcher | `stat` + leitura incremental a cada 5 min | Decisão do usuário (econômico); evita `fs.watch` recursivo no macOS |
| Filtro por mtime | Arquivos com `mtime < weekStart` não são abertos | 174 MB no total, ~80 arquivos relevantes |
| Último valor bom da % | Mantido até `resetsAt` | O token expira em ~1h sem uso do Claude Code; sem isso a % piscaria para "—" |
| Não chamar com token expirado | Checa `expiresAt` antes | Evita 401 e consumo do rate limit |
| UA `claude-code/<versão>` | Lido via `claude --version` | Sem ele, relatos de 429 persistente (não verificado aqui) |
| Mensagem aditiva | Sem bump de `PROTOCOL_VERSION` | App antigo ignora o tipo desconhecido; precedente `media.state` |
| `reset` preserva `claude` | Igual `history` | Spec: offline esmaece mostrando o último valor |
| Habilitação | `PlatformControls.claudeUsage` | Padrão existente de capacidades por plataforma |

---

## Risks

- **Endpoint não documentado**: pode mudar ou sumir. A falha degrada para tokens + "—", e o parser tolera campos extras.
- **Rate limit**: thresholds reais desconhecidos. Mitigado com 5 min + UA + backoff; ajustar `CLAUDE_USAGE_INTERVAL_MS` se aparecer 429 em uso real.
- **Keychain sob launchd**: não verificado. Se o autostart (LaunchAgent) disparar um diálogo de permissão ou falhar, a % fica "—". Testar no fluxo `install` do agente.
- **Precisão da % do dia**: estimativa (peso por modelo), aceita no context.md.
