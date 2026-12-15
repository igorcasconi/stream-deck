# Claude Usage Specification

**Context**: `.specs/features/claude-usage/context.md`

## Problem Statement

Hoje, para saber quanto do limite do plano Claude já foi gasto, é preciso abrir o Claude Code (`/usage`) ou o claude.ai no próprio Mac. A tela Início do app já funciona como painel do Mac (CPU, RAM, mídia), mas não mostra o consumo do Claude. Com isso, o limite semanal pode estourar sem aviso no meio do trabalho.

## Proposed Solution

Na tela Início, a linha do player passa a ter o `MediaCard` em 60% da largura e um card Claude em 40%. O card tem dois mini-blocos lado a lado, **Hoje** e **Semana**. Cada bloco mostra:

- um anel de progresso laranja com a % no centro;
- o label e os tokens abreviados (`340k`, `1.2M`).

O agente Mac lê os logs locais do Claude Code para contar os tokens e consulta o endpoint OAuth de uso para obter a % do limite semanal. Ele publica tudo numa mensagem nova, `claude.usage`.

- Valor faltante: aparece "—".
- Card some quando o Claude não é usado no Mac. Nesse caso, o `MediaCard` volta a ocupar 100% da linha.

## Goals

- [ ] Ver no celular a % do limite semanal do Claude e a fatia gasta hoje, sem abrir nada no Mac
- [ ] Ver os tokens gastos hoje e na semana, em formato abreviado
- [ ] Card só aparece quando há uso do Claude no Mac, sem ocupar espaço à toa

## Out of Scope

| Feature | Reason |
| --- | --- |
| Histórico/gráfico de uso | Deferido (context.md) |
| Custo em $ | Deferido (context.md) |
| % da sessão de 5h | Deferido: só Hoje e Semana |
| Windows | Mac first; deferido |
| Contar `cache_read_input_tokens` | Excluído por decisão: infla números sem refletir trabalho novo |
| Atualização em tempo real (`fs.watch`) | Usuário escolheu ciclo de 5 min |

---

## User Stories

### P1: Tokens do dia e da semana no card Claude ⭐ MVP

**User Story**: Como usuário do Claude Code no Mac, quero ver no celular quantos tokens gastei hoje e na semana, para acompanhar meu consumo sem sair do que estou fazendo.

**Why P1**: É a fatia vertical completa: agente → protocolo → card. Usa só dados locais e não depende do endpoint não documentado.

**Acceptance Criteria**:

1. WHEN o agente inicia ou se passam 5 min desde a última leitura THEN agente SHALL ler os JSONL em `~/.claude/projects/**/*.jsonl` de forma incremental (só linhas novas desde o último offset de cada arquivo).
2. WHEN soma tokens THEN agente SHALL somar `input_tokens + output_tokens + cache_creation_input_tokens` de `message.usage` e SHALL ignorar `cache_read_input_tokens`.
3. WHEN há entradas com o mesmo `message.id` + `requestId` THEN agente SHALL contá-las uma única vez.
4. WHEN calcula "Hoje" THEN agente SHALL considerar entradas da meia-noite local do Mac até agora.
5. WHEN calcula "Semana" sem `resets_at` disponível THEN agente SHALL considerar os últimos 7 dias corridos.
6. WHEN o valor calculado difere do último enviado THEN agente SHALL enviar `claude.usage` a todos os clientes autenticados.
7. WHEN um cliente recebe `auth.ok` THEN agente SHALL enviar em seguida o `claude.usage` atual (mesmo padrão de `media.state`).
8. WHEN a tela Início recebe `claude.usage` não nulo THEN o mobile SHALL exibir o `MediaCard` com flex 60% e o card Claude com flex 40%, na mesma linha e com a mesma altura.
9. WHEN o card é renderizado THEN SHALL mostrar dois mini-blocos lado a lado, "Hoje" e "Semana". Cada bloco tem um anel (~56dp) com a % no centro e, à direita, o label (`text-neutral-400`) e os tokens abreviados. O ícone do Claude (~16dp, `#d97757`, SVG inline) fica no canto superior direito.
10. WHEN a % não está disponível THEN o anel SHALL ficar só com o trilho (`neutral-700`) e o centro SHALL mostrar "—".
11. WHEN a conexão do perfil não está `online` THEN o card SHALL ficar esmaecido (opacity 0.4) com o último valor recebido.

**Independent Test**: Com o endpoint indisponível, usar o Claude Code no Mac e esperar ≤5 min. O card deve aparecer com os tokens de Hoje/Semana e "—" nas %. Os números devem bater com a soma manual dos JSONL (sem `cache_read`).

---

### P1: Porcentagem do limite semanal e fatia do dia ⭐ MVP

**User Story**: Como usuário de plano Claude, quero ver a % oficial do limite semanal e quanto dela gastei hoje, para saber se vou estourar antes do reset.

**Why P1**: Pedido explícito (porcentagem + tokens). Está separada da story anterior porque depende do spike do endpoint.

**Acceptance Criteria**:

1. WHEN o agente inicia ou se passam 5 min desde a última consulta THEN agente SHALL consultar o endpoint OAuth de uso (`/api/oauth/usage`) com a credencial do Claude Code lida do Keychain do Mac.
2. WHEN o endpoint responde THEN "Semana" SHALL exibir a utilização semanal oficial.
3. WHEN o endpoint fornece `resets_at` THEN a janela da semana para tokens SHALL ser de `resets_at − 7 dias` até agora.
4. WHEN há % semanal THEN "Hoje" SHALL exibir `% semanal × (tokens hoje ÷ tokens semana)`, ou 0% se os tokens da semana forem 0.
5. WHEN as % são exibidas THEN o arco do anel SHALL ser preenchido proporcionalmente em `#d97757`, começando às 12h e no sentido horário.
6. WHEN o endpoint falha (sem credencial, token expirado, sem rede, resposta fora do formato esperado) THEN agente SHALL manter a última % válida até o `resets_at` dela (sem nenhuma, % = `null`) e manter os tokens. Não SHALL derrubar o agente nem interromper as outras mensagens.
7. WHEN o agente reinicia com o token expirado THEN SHALL usar a última % válida salva em disco, até o `resets_at` dela. O arquivo guarda só números (utilização e janela), nunca o token.

**Independent Test**: Com credencial válida, comparar a % de "Semana" no card com o `/usage` do Claude Code. Ela deve ser igual dentro de um ciclo de 5 min. Conferir a % de "Hoje" pela fórmula com os tokens exibidos.

---

### P1: Card some quando o Claude não é usado no Mac ⭐ MVP

**User Story**: Como usuário que nem sempre usa o Claude no Mac, quero que o card desapareça quando não houver uso, para o player voltar à largura total.

**Why P1**: Pedido explícito; define o estado padrão do layout.

**Acceptance Criteria**:

1. WHEN não existem JSONL legíveis E a % não está disponível THEN agente SHALL enviar `claude.usage` = `null`.
2. WHEN os tokens da semana = 0 E a % semanal é 0 ou ausente THEN agente SHALL enviar `claude.usage` = `null`.
3. WHEN os tokens da semana = 0 mas a % semanal > 0 (uso só via claude.ai) THEN o card SHALL aparecer com "—" ou "0" nos tokens e a % oficial.
4. WHEN `claude.usage` é `null` ou ainda não foi recebido THEN o mobile SHALL renderizar só o `MediaCard`, com largura total (layout atual).

**Independent Test**: Num Mac sem `~/.claude/projects` e sem credencial, conectar o app: deve aparecer só o `MediaCard`, em 100% da largura. Com uso na semana, o card deve aparecer.

---

## Edge Cases

- WHEN o número de tokens é `< 1000` THEN SHALL ser exibido inteiro (`850`).
- WHEN o número de tokens é `≥ 1000` THEN SHALL ser abreviado com `k` / `M` / `B` (k minúsculo), 1 casa decimal, sem `.0` e com ponto decimal (`1k`, `10.5k`, `1.2M`).
- WHEN o arredondamento atinge 1000 da unidade THEN SHALL promover a unidade (`999.95k` → `1M`, nunca `1000k`).
- WHEN a % ultrapassa 100 THEN o texto SHALL mostrar o valor real e o anel SHALL ficar 100% preenchido.
- WHEN uma linha JSONL é inválida ou incompleta (arquivo em escrita) THEN agente SHALL ignorá-la sem avançar o offset além da última linha completa.
- WHEN um JSONL é removido ou truncado THEN agente SHALL descartar o offset desse arquivo sem quebrar a leitura dos demais.
- WHEN a meia-noite local ou o `resets_at` passa THEN a próxima leitura SHALL recalcular as janelas.
- WHEN o `MediaCard` está em 60% THEN capa, textos e 3 controles SHALL caber sem sobreposição, com o título truncado com `numberOfLines={1}`.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| CLU-01 | P1: Tokens — leitura incremental dos JSONL a cada 5 min | In Tasks | Done |
| CLU-02 | P1: Tokens — soma sem cache_read + deduplicação | In Tasks | Done |
| CLU-03 | P1: Tokens — janelas Hoje (meia-noite local) / Semana (fallback 7 dias) | In Tasks | Done |
| CLU-04 | P1: Tokens — mensagem `claude.usage` (na mudança + após `auth.ok`) | In Tasks | Done |
| CLU-05 | P1: Tokens — layout 60/40 e card com dois mini-blocos + ícone | In Tasks | Done |
| CLU-06 | P1: Tokens — formato abreviado | In Tasks | Done |
| CLU-07 | P1: Tokens — "—" no valor faltante e esmaecido offline | In Tasks | Done |
| CLU-08 | P1: % — consulta ao endpoint OAuth a cada 5 min, credencial no Keychain | In Tasks | Done |
| CLU-09 | P1: % — janela da semana alinhada a `resets_at` | In Tasks | Done |
| CLU-10 | P1: % — fórmula da fatia do dia | In Tasks | Done |
| CLU-11 | P1: % — anel de progresso (arco laranja, 12h, horário, clamp 100%) | In Tasks | Done |
| CLU-12 | P1: % — falha do endpoint degrada para % `null` | In Tasks | Done |
| CLU-13 | P1: Visibilidade — `null` sem fontes ou sem uso na semana | In Tasks | Done |
| CLU-14 | P1: Visibilidade — `MediaCard` 100% quando `null` | In Tasks | Done |
| CLU-15 | P1: % — última % válida persistida em disco (sobrevive a reinício com token expirado) | In Tasks | Implementing |

**Coverage:** 15 total, 15 mapped to tasks, 0 unmapped

---

## Open Questions (TODO)

- [x] (resolvido em `design.md` → Spike Results) Spike: formato, autenticação, rate limit e campos (`seven_day.utilization`, `resets_at`?) do endpoint `/api/oauth/usage`, e o nome/formato da credencial no Keychain. Primeiro passo do `/design`. Bloqueia CLU-08 a CLU-12.

---

## Success Criteria

- [ ] % de "Semana" bate com o `/usage` do Claude Code (dentro de um ciclo de 5 min)
- [ ] Tokens de Hoje/Semana batem com a soma manual dos JSONL (sem `cache_read`, deduplicados)
- [ ] Sem uso do Claude na semana, a home fica idêntica à atual (`MediaCard` em 100%)
- [ ] Falha do endpoint não derruba o agente: o card continua mostrando os tokens
