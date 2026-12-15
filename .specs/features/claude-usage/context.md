# Claude Usage — Interview Decisions

**Date:** 2026-12-15
**Scope:** Na tela Início, a linha do player vira 60% `MediaCard` + 40% card de uso do Claude, mostrando tokens gastos no dia e na semana (porcentagem + número abreviado). Dados vêm do agente no Mac.
**Source:** informal discussion (base: `.specs/features/home-tabs/`)

---

## Decisions

### Fonte dos dados (agente)

- Híbrida:
  - **Tokens:** JSONL locais do Claude Code (`~/.claude/projects/**/*.jsonl`), campo `message.usage`.
  - **Porcentagem:** endpoint OAuth de uso (`/api/oauth/usage`, o mesmo do `/usage` do Claude Code). Retorna utilização semanal + `resets_at`. Credencial OAuth lida do Keychain do Mac.
- **Risco:** endpoint não documentado. Formato, autenticação e rate limit precisam ser verificados num spike, como primeiro passo do design.
- **Rationale:** limites do plano não são públicos, então a % não sai de dados locais. O endpoint provavelmente não dá contagem de tokens. Só o híbrido entrega os dois números.

### Dados parciais e visibilidade do card

- Uma fonte falha e a outra responde → card visível, "—" no valor faltante. Sem %: anel vazio + "—" no centro.
- Card **escondido** (agente envia `claude.usage` = `null`) quando:
  - nenhuma fonte disponível (sem JSONL **e** sem credencial/endpoint falhou), **ou**
  - sem uso na semana: tokens da semana = 0 **e** % semanal = 0 ou ausente.
- Uso só via claude.ai web (% > 0, tokens locais = 0) → card visível, tokens "—".
- Card escondido → `MediaCard` volta a 100% da linha (layout atual).
- **Rationale:** usuário quer o card fora da tela quando o Claude não é usado no computador. Dados parciais ainda valem mostrar.

### Significado da porcentagem

- **Semana:** % oficial do limite semanal (endpoint).
- **Hoje:** fatia do limite semanal gasta hoje, estimada:
  `% hoje = % semanal × (tokens hoje ÷ tokens semana)`.
  Sem % semanal → "—". Tokens semana = 0 → 0%.
- **Rationale:** plano não tem limite diário. Assim as duas linhas ficam na mesma base. Estimativa aceita: peso por modelo (Opus × Sonnet) gera desvio.

### Janelas de tempo

- **Semana:** `resets_at − 7 dias` até agora, a mesma janela da % oficial (obrigatório para a fórmula do dia). Sem endpoint → últimos 7 dias corridos.
- **Dia:** meia-noite local do Mac até agora.

### Quais tokens contam

- `input_tokens + output_tokens + cache_creation_input_tokens`. **Exclui** `cache_read_input_tokens`.
- A mesma soma vale para o número exibido e para a fórmula da % do dia.
- Deduplicar entradas por `message.id` + `requestId` (o streaming grava entradas repetidas).
- **Rationale:** cache read domina o total (90%+) e infla os números para centenas de milhões sem refletir trabalho novo.

### Formato abreviado

- `< 1000` → número cheio (`850`).
- `k` / `M` / `B` (k minúsculo), 1 casa decimal, sem `.0`: `1k`, `10.5k`, `1.2M`.
- Arredondamento normal, com promoção de unidade: `999.95k` → `1M` (nunca `1000k`).
- Separador decimal: ponto, mesmo com o app em pt-BR.

### Layout (mobile)

- Linha do player: `MediaCard` com flex 60%, card Claude com 40%. Mesma altura (~104dp).
- Card: estilo dos cards existentes (`rounded-2xl bg-neutral-900 p-3`).
- Dois mini-blocos lado a lado, **Hoje** | **Semana**:
  - Anel de progresso ~56dp com a % no centro (bold branco). Trilho `neutral-700`, arco `#d97757`, começa às 12h, sentido horário.
  - À direita do anel: label (`text-neutral-400`) e tokens abreviados.
- Ícone do Claude (asterisco) ~16dp em `#d97757` no canto superior direito do card, como path SVG inline (`react-native-svg`, já é dependência).

```
┌──────────────────────────────────────┐
│ ╭────╮ Hoje      ╭────╮ Semana     ✳ │
│ │ 12%│ 340k      │ 45%│ 1.2M         │
│ ╰────╯           ╰────╯              │
└──────────────────────────────────────┘
```

### Atualização e protocolo

- Agente relê os JSONL a cada **5 min**, de forma incremental (offset por arquivo, só linhas novas).
- Agente consulta o endpoint a cada **5 min**.
- Nova mensagem agente → mobile `claude.usage`: enviada só quando o valor muda e no `auth.ok` (mesmo padrão de `media.state`). `null` = card escondido.
- Mobile offline → card esmaecido (opacity 0.4) com o último valor, como os `MetricCard`.
- **Rationale:** usuário escolheu cadência econômica. Endpoint não documentado não deve ser martelado.

---

### Persistência da % (decidido na validação, 2026-12-15)

- **Problema visto no aparelho:** o token do Keychain expira, e o Claude no app desktop não o renova (quem renova é o `claude` do terminal). Um agente reiniciado com o token expirado fica sem % até o próximo uso do CLI.
- **Decisão:** salvar a última % válida (utilização, `resets_at`, início da janela) em disco, na pasta de config do agente, e usá-la até o `resets_at`. Nunca salvar o token.
- **Rejeitado:** o agente renovar o token por conta própria, porque o refresh token é de uso único e isso desloga o Claude Code.

---

## Agent's Discretion

- Shape exato do payload `claude.usage` (campos nullable por fonte, `resetsAt` etc.), desde que suporte "—" por valor e `null` para esconder.
- Detalhes da leitura incremental (rotação/remoção de arquivos, JSONL de subagentes).
- Espessura do anel, tamanhos de fonte e gaps finais, dentro do layout acima.
- Ajustes no `MediaCard` (capa, controles) para caber em 60% sem quebrar.

---

## Deferred Ideas

- Histórico/gráfico de uso ao longo do tempo.
- Custo em $.
- Limite da sessão de 5h (terceira linha) — surgiu ao definir a % do dia.
- Suporte Windows.

---

## Open Questions

- Formato, autenticação e rate limit reais do endpoint `/api/oauth/usage` e localização exata da credencial no Keychain → bloqueado no spike do design.
