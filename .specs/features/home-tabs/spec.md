# Home Tabs Specification

**Context**: `.specs/features/home-tabs/context.md`

## Problem Statement

Hoje o app tem uma tela só: deck de atalhos com métricas compactas na barra de status. Não há visão rica do estado do Mac (histórico de CPU/RAM), nem controle da mídia tocando, nem mute rápido de microfone/som — ações frequentes em chamadas e ao ouvir música. A grade padrão 3×5 deixa botões pequenos na paisagem do celular.

## Proposed Solution

O app passa a ter duas tabs sob um header global (status bar, seletor de perfis, banner de conexão):

- **Início** (tab inicial): gráficos de área de CPU e RAM (últimos 60 s), card da mídia tocando no Mac (capa, título, artista, app, controles, progresso) e dois toggles de mute (microfone e saída de som) que refletem o estado real.
- **Apps**: deck atual ("Organizar" + pager). Perfis novos nascem com grade 4×2.

Navegação por tab bar flutuante em pílula centralizada no rodapé, com blur real (estilo vidro), só ícones. O agente Mac ganha suporte a mídia (via adapter MediaRemote) e a mute de entrada/saída.

## Goals

- [x] Alternar entre Início e Apps com um toque, sem perder o perfil ativo nem a conexão
- [x] Ver tendência de CPU/RAM dos últimos 60 s do Mac ativo
- [x] Controlar a mídia tocando no Mac (anterior, play/pause, próxima) em qualquer app de origem
- [x] Mutar/desmutar microfone e saída do Mac com um toque, com estado sempre fiel ao Mac

## Out of Scope

| Feature | Reason |
| --- | --- |
| Windows: mídia e mute | Mac first; Windows deferido (context.md) |
| Seek arrastando a barra de progresso | Deferido — progresso é read-only |
| Slider de volume de saída | Deferido — só toggle de mute |
| Grade fixa 4×2 / migração de perfis existentes | Rejeitado — 4×2 só padrão de perfis novos |
| Persistir histórico de métricas | Buffer só em memória; recomeça ao reabrir |
| Mudar limites do grid editor | Mantidos em 5×8 |

---

## User Stories

### P1: Tabs Início / Apps com header global ⭐ MVP

**User Story**: Como usuário, quero alternar entre uma tela inicial e a tela de apps por uma tab bar compacta, para ter painel e atalhos separados sem perder o contexto do computador ativo.

**Why P1**: Estrutura que hospeda todas as outras stories.

**Acceptance Criteria**:

1. WHEN o app abre com perfil ativo THEN sistema SHALL exibir a tab Início.
2. WHEN usuário toca o ícone de grade THEN sistema SHALL exibir a tab Apps com "Organizar" e o deck pager atuais, sem regressão de comportamento (adicionar, editar label, remover, mover, paginar).
3. WHEN qualquer tab está visível THEN sistema SHALL exibir acima dela o header global: status bar (relógio, clima, métricas compactas), profile switcher (incluindo "+ Parear" e "Configurar") e connection banner.
4. WHEN usuário troca de perfil em qualquer tab THEN sistema SHALL refletir o novo perfil nas duas tabs.
5. WHEN usuário abre `pair`, `settings` ou `profile/[id]` THEN sistema SHALL apresentá-las sobre as tabs (Stack) e voltar à tab anterior ao sair.
6. WHEN não há perfil THEN sistema SHALL exibir o EmptyState atual (sem tabs).

**Independent Test**: Abrir app → Início visível; tocar Apps → deck funciona como antes; trocar perfil numa tab e conferir na outra.

---

### P1: Tab bar flutuante em vidro ⭐ MVP

**User Story**: Como usuário, quero uma tab bar pequena, centralizada e translúcida, para navegar sem ocupar a área do deck.

**Why P1**: Pedido explícito; define a área útil das telas.

**Acceptance Criteria**:

1. WHEN tabs são exibidas THEN sistema SHALL renderizar uma pílula centralizada horizontalmente no rodapé, com `borderRadius` total, largura ajustada aos dois ícones e afastada ~12px da borda inferior.
2. WHEN renderizada THEN a pílula SHALL usar blur real (`expo-blur`) com fundo branco ~8% e borda 1px branca ~15%.
3. WHEN renderizada THEN SHALL mostrar só ícones (casa = Início, grade = Apps), ~24px, padding ~20px horizontal / ~12px vertical por item, cada item com `accessibilityRole="tab"`, label acessível e estado `selected`.
4. WHEN uma tab está ativa THEN seu ícone SHALL ser branco sobre pílula interna clara; inativa SHALL ser cinza.
5. WHEN o conteúdo rola/pagina por trás THEN o último elemento SHALL permanecer alcançável (padding inferior ≥ altura da pílula + margem).

**Independent Test**: Visual no dispositivo; teste de componente verifica ícones, `selected` e navegação ao tocar.

---

### P1: Gráficos de CPU e RAM ⭐ MVP

**User Story**: Como usuário, quero ver gráficos de CPU e RAM dos últimos 60 s na tela inicial, para acompanhar a carga do Mac.

**Why P1**: Usa dados já existentes (sem protocolo novo); primeira entrega de valor da tab Início.

**Acceptance Criteria**:

1. WHEN chega uma mensagem `metrics` do perfil ativo THEN sistema SHALL adicionar uma amostra ao histórico em memória daquele perfil, mantendo apenas as amostras dos últimos 60 s (30 amostras a 2 s).
2. WHEN tab Início visível THEN sistema SHALL exibir dois cards lado a lado: CPU (valor atual "N%") e RAM (valor atual "usado / total GB"), cada um com gráfico de área (`react-native-svg`), eixo Y fixo 0–100%, CPU azul, RAM verde.
3. WHEN histórico tem menos de 2 amostras THEN gráfico SHALL renderizar vazio sem erro, mantendo o valor atual se houver.
4. WHEN conexão do perfil não está `online` THEN cards SHALL manter o último gráfico com opacidade reduzida.
5. WHEN usuário troca de perfil THEN gráficos SHALL exibir o histórico do novo perfil (vazio se nunca recebeu).
6. WHEN app é reaberto THEN histórico SHALL começar vazio.

**Independent Test**: Unit do buffer (janela 60 s, corte); teste de componente com amostras gera Path; dispositivo mostra curva se movendo.

---

### P2: Mute de microfone e saída de som

**User Story**: Como usuário, quero mutar microfone e som do Mac por botões na tela inicial, vendo sempre o estado real, para agir rápido em chamadas.

**Why P2**: Exige protocolo + agente novos, mas sem dependência de terceiros.

**Acceptance Criteria**:

1. WHEN cliente autentica THEN agente SHALL enviar o estado atual de áudio (`outputMuted`, `inputMuted`).
2. WHEN estado de mute muda por qualquer origem (app ou próprio Mac) THEN agente SHALL enviar o novo estado em até ~2 s (polling).
3. WHEN usuário toca o botão de saída THEN agente SHALL alternar o mute nativo de saída do macOS e o app SHALL refletir o estado confirmado pelo agente.
4. WHEN usuário muta o microfone THEN agente SHALL guardar o volume de entrada atual e defini-lo como 0; WHEN desmuta THEN SHALL restaurar o volume guardado (ou um padrão se não houver).
5. WHEN mutado THEN botão SHALL exibir destaque vermelho e ícone riscado; desmutado, estilo neutro.
6. WHEN perfil não está `online` THEN botões SHALL ficar desabilitados.
7. WHEN comando de mute falha no agente THEN agente SHALL responder erro e o app SHALL manter o último estado conhecido.

**Independent Test**: Tocar botões → Mac muta/desmuta; mutar pelo Mac → botão atualiza em ≤ ~2 s.

---

### P2: Card da mídia tocando

**User Story**: Como usuário, quero ver e controlar o que está tocando no Mac (qualquer app), para trocar de faixa sem ir ao computador.

**Why P2**: Maior risco técnico (API privada via adapter) — fica isolado para não bloquear o MVP.

**Acceptance Criteria**:

1. WHEN cliente autentica THEN agente SHALL enviar o estado atual de mídia (ou "nada tocando").
2. WHEN faixa ou estado play/pause muda THEN agente SHALL enviar evento de mídia com título, artista, app de origem, duração, posição, timestamp da posição e `playing`; capa (PNG/JPEG base64) SHALL ser enviada só quando a faixa muda.
3. WHEN há mídia THEN card SHALL exibir capa (~80px, fallback genérico sem capa), título, artista, app de origem e barra de progresso read-only interpolada localmente a partir de posição + timestamp enquanto `playing`.
4. WHEN usuário toca anterior / play-pause / próxima THEN agente SHALL executar o comando via adapter MediaRemote.
5. WHEN não há mídia THEN card SHALL exibir "Nada tocando" com controles desabilitados.
6. WHEN perfil não está `online` THEN controles SHALL ficar desabilitados.
7. WHEN o adapter não está disponível ou falha THEN agente SHALL tratar como "nada tocando", registrar em log e continuar funcionando (métricas, apps, mute inalterados).

**Independent Test**: Tocar música no Spotify e vídeo no navegador → card mostra cada um; controles funcionam; progresso avança sem tráfego por segundo.

---

### P3: Grade 4×2 como padrão de perfis novos

**User Story**: Como usuário, quero que novos perfis já tenham 4 colunas × 2 linhas, para botões maiores por padrão.

**Why P3**: Mudança de constante; perfis atuais seguem ajustáveis pelo editor.

**Acceptance Criteria**:

1. WHEN um perfil é criado (pareamento) THEN sistema SHALL usar grade `{ rows: 2, cols: 4 }`.
2. WHEN perfis já existem THEN sistema SHALL manter a grade salva de cada um, sem migração.
3. WHEN usuário usa o grid editor THEN limites SHALL continuar 1–5 linhas / 1–8 colunas.

**Independent Test**: Unit do store: novo perfil tem 2×4; perfil persistido 3×5 continua 3×5.

---

## Edge Cases

- WHEN mensagem de mídia/áudio chega para perfil não ativo THEN sistema SHALL guardar por perfil sem afetar a tela.
- WHEN capa é muito grande THEN agente SHALL reduzir para ≤ ~256px antes de enviar, mantendo a mensagem ≤ ~100 KB.
- WHEN dispositivo de entrada não suporta volume (ex.: sem microfone) THEN agente SHALL reportar `inputMuted` como indisponível e o app SHALL desabilitar o botão.
- WHEN usuário reconecta THEN app SHALL receber estado completo de áudio e mídia novamente (sem depender de estado antigo).
- WHEN app vai para background e volta THEN progresso SHALL ser recalculado a partir do timestamp (sem acumular erro).
- WHEN rotação/tamanho de tela muda THEN tab bar SHALL continuar centralizada.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| TABS-01 | P1: Tabs — Início como tab inicial | Execute | Verified |
| TABS-02 | P1: Tabs — Apps sem regressão do deck | Execute | Verified |
| TABS-03 | P1: Tabs — header global nas duas tabs | Execute | Verified |
| TABS-04 | P1: Tabs — rotas Stack sobre tabs / EmptyState | Execute | Verified |
| BAR-01 | P1: Tab bar — pílula centralizada com blur | Execute | Verified |
| BAR-02 | P1: Tab bar — ícones, estado ativo, acessibilidade | Execute | Verified |
| BAR-03 | P1: Tab bar — padding inferior das telas | Execute | Verified |
| CHART-01 | P1: Gráficos — buffer 60 s por perfil | Execute | Verified |
| CHART-02 | P1: Gráficos — cards CPU/RAM com área SVG | Execute | Verified |
| CHART-03 | P1: Gráficos — offline / troca de perfil / vazio | Execute | Verified |
| MUTE-01 | P2: Mute — protocolo de estado + push ao conectar/mudar | Execute | Verified |
| MUTE-02 | P2: Mute — saída nativa | Execute | Verified |
| MUTE-03 | P2: Mute — microfone via volume 0 + restaurar | Execute | Verified |
| MUTE-04 | P2: Mute — botões, visual, desabilitado offline/erro | Execute | Verified |
| MEDIA-01 | P2: Mídia — adapter MediaRemote no agente (spike macOS 26.5) | Execute | Verified |
| MEDIA-02 | P2: Mídia — protocolo de estado e comandos | Execute | Verified |
| MEDIA-03 | P2: Mídia — card (capa, textos, progresso interpolado) | Execute | Verified |
| MEDIA-04 | P2: Mídia — controles e estados vazio/offline/falha | Execute | Verified |
| GRID-01 | P3: Grade 4×2 padrão de perfis novos | Execute | Verified |

**Coverage:** 19 total, 19 mapped to tasks, 0 unmapped

---

## Open Questions (TODO)

- [x] Adapter MediaRemote funciona no macOS 26.5 e expõe capa, posição e comandos? — spike no início do design (MEDIA-01). ✅ Sim: `media-control` 0.9.0 (spike 2026-11-24).
- [x] API do `expo-blur` no Android no SDK 58 (blurMethod) — consultar doc versionada no design (BAR-01). ✅ `BlurTargetView` + `dimezisBlurViewSdk31Plus`.

---

## Success Criteria

- [x] App abre na tab Início; deck funciona igual na tab Apps (testes existentes do deck passam)
- [x] Gráficos de CPU/RAM se movem com dados reais no dispositivo
- [x] Mute de microfone e saída funciona pelos dois lados (app ↔ Mac) com atraso ≤ ~2 s
- [x] Card mostra e controla mídia do Spotify e do navegador no macOS 26.5
- [x] Novo perfil pareado nasce em 4×2
- [x] Gates verdes: testes agent/mobile/shared, typecheck, lint, expo-doctor
