# Home Tabs — Interview Decisions

**Date:** 2026-11-24
**Scope:** App mobile ganha duas tabs — Início (gráficos CPU/RAM, card da mídia tocando no Mac, mute de microfone e saída de som) e Apps (deck atual, perfis novos em 4×2) — com tab bar flutuante estilo vidro. Só Mac.
**Source:** informal discussion (base: `.specs/features/stream-deck/`)

---

## Decisions

### Fonte da mídia (agente)

- Agente lê "o que está tocando" via adapter MediaRemote (ex.: projeto open source `mediaremote-adapter`), cobrindo qualquer fonte (Spotify, Music, navegador, podcasts).
- Comandos de controle (anterior, play/pause, próxima) também pelo adapter.
- **Rationale:** macOS 15.4+ bloqueou acesso direto ao MediaRemote; AppleScript cobriria só Spotify/Music. Usuário quer o áudio do sistema inteiro.
- **Risco:** API privada da Apple — update do macOS pode quebrar. Validar funcionamento no macOS 26.5 como primeiro passo do design (spike).

### Card de mídia (mobile)

- Conteúdo: capa (~80px) à esquerda, título, artista, app de origem.
- Controles: anterior, play/pause, próxima.
- Barra de progresso read-only, interpolada localmente a partir de `position` + timestamp enviados pelo agente (sem tick por segundo na rede).
- Agente faz push de evento só em mudança (faixa, play/pause) — mesmo padrão das métricas.
- Sem mídia: estado vazio "Nada tocando", botões desabilitados.
- Capa em base64 (~20–50 KB) enviada só quando a faixa muda.

### Mute de microfone e saída (agente + mobile)

- Toggle com estado real.
- Saída: mute nativo do macOS (`set volume output muted`).
- Microfone: macOS não tem mute de entrada → mutar zera input volume; agente guarda nível anterior e restaura ao desmutar.
- Agente envia estado ao conectar e quando muda (inclusive mute feito no próprio Mac), via polling ~2 s.
- Visual: dois botões grandes com ícone (mic / alto-falante); mutado = destaque vermelho, ícone riscado. Offline = desabilitados.

### Gráficos CPU / RAM (mobile)

- Dois cards lado a lado: valor atual em destaque ("23%", "12,4 / 16 GB") + gráfico de área com últimos 60 s.
- Histórico em memória no celular (buffer circular, 1 amostra por `metrics` recebido); recomeça ao reabrir app. Sem mudança de protocolo.
- `react-native-svg` com `Path` próprio — sem lib de gráfico.
- Cores: CPU azul, RAM verde. Eixo Y fixo 0–100%.
- Offline: gráfico congela com opacidade reduzida.

### Grade de apps

- `GRID` padrão muda de 3×5 para `{ rows: 2, cols: 4 }` — só para perfis novos.
- Perfis existentes não são migrados.
- Grid editor permanece, limites mantidos (`GRID_LIMITS` 5×8).
- **Rationale:** usuário prefere flexibilidade; diverge da recomendação de grade fixa + migração. Usuário ajusta perfis antigos pelo editor (reflow existente preserva botões).

### Navegação / Tabs

- Header global acima das duas tabs: status bar atual (relógio, clima, métricas compactas), profile switcher (com "+ Parear", "Configurar") e connection banner.
- **Rationale:** perfil = computador; perfil ativo define origem de métricas, mídia e mute — precisa estar visível nas duas tabs.
- Tab Início (rota inicial): gráficos lado a lado no topo; abaixo, card de mídia à esquerda e botões de mute à direita (paisagem).
- Tab Apps: botão "Organizar" + deck pager.
- expo-router `Tabs` (`src/app/(tabs)/_layout.tsx` com `index` e `apps`) + tab bar custom. `pair`, `settings`, `profile/[id]` continuam no Stack acima das tabs.

### Tab bar (visual)

- Pílula flutuante centralizada no rodapé, ~12px da borda, `borderRadius` total, largura só o suficiente pros dois ícones.
- Blur real via `expo-blur` (BlurView com blurMethod Android — confirmar API do SDK 58 no design).
- Fundo branco ~8% sobre blur + borda 1px branca ~15% (reflexo de vidro).
- Só ícones (Ionicons via `@expo/vector-icons`): casa = Início, grade = Apps. ~24px, padding ~20px horizontal / ~12px vertical por item.
- Ativa: ícone branco sobre pílula interna clara. Inativa: ícone cinza.
- Tab bar flutua sobre o conteúdo; telas ganham padding inferior para não esconder o deck.

---

## Agent's Discretion

- Formato exato das novas mensagens do protocolo (`media.*`, `audio.*`) em `packages/shared`.
- Intervalo exato do polling de mute (~2 s) e detecção de mudança de mídia (evento do adapter vs polling).
- Tamanhos/espaçamentos finos do layout da tab Início e da tab bar.
- Como empacotar/distribuir o adapter MediaRemote junto do agente.

---

## Deferred Ideas

- Suporte Windows para mídia, mute (e ícones, já deferido) — surgiu no escopo.
- Seek arrastando a barra de progresso — surgiu no card de mídia.
- Slider de volume de saída — surgiu no mute.
- Grade fixa 4×2 com migração automática dos perfis — alternativa rejeitada na grade.

---

## Open Questions

- Adapter MediaRemote funciona no macOS 26.5 e expõe capa, posição e comandos? — bloqueado em spike no design.
- API do `expo-blur` no Android no SDK 58 (`blurMethod`/experimental) — bloqueado em consulta à doc versionada.
