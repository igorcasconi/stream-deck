# Checklist manual — MVP (P1)

Executar em aparelho Android 10+ real com o agente no PC. Marcar `[x]` e anotar data/aparelho.

**Ambiente**: aparelho: Android físico (serial a78a80700606) · PC: macOS 26.5.1 · Windows: pendente · Data: 2026-11-24

## Pareamento (PAIR)

- [x] `node apps/agent/dist/agent.js start` mostra QR legível e `Agent listening on <IP>:<porta>`
- [x] Escanear QR cria perfil com nome = hostname do PC; status online (métricas aparecem)
- [x] Reiniciar o agente reutiliza o mesmo QR (mesmo `agentId`/token/porta)
- [x] QR qualquer (não do agente) → erro, nenhum perfil criado
- [x] Negar permissão de câmera → explicação + "Abrir configurações"

## Perfis (PROF)

- [x] Sem perfis → estado vazio com "Parear PC"
- [ ] Dois PCs pareados → seletor no topo; trocar mostra grade e métricas do PC escolhido (pendente: Windows)
- [x] Renomear perfil persiste; excluir pede confirmação
- [x] Fechar e reabrir o app → perfis, botões e perfil ativo restaurados

## Botões (LAUNCH)

- [x] Slot vazio → lista de apps do PC com busca (acentos/maiúsculas ignorados)
- [x] Selecionar app cria botão com ícone genérico + nome
- [x] Tocar botão abre o app no PC em < 1s; vibra e mostra estado ok
- [x] App já aberto (macOS) → vem para frente
- [x] Botão de app removido do PC → estado de erro
- [x] Long-press → editar rótulo / remover
- [x] Agente parado → botões desabilitados

## Status (TEL)

- [x] CPU/RAM atualizam a cada ~2s; carga no PC aparece em ≤ 4s
- [x] Agente parado → "—" + indicador offline em ≤ 5s
- [x] Data/hora pt-BR, 24h, vira no minuto

## Conexão (CONN)

- [x] Parar e reiniciar agente → app reconecta sozinho
- [x] Offline → banner com "Re-escanear QR"
- [x] Mudar porta (`start --port N`) e re-escanear → mesmo perfil, botões intactos
- [x] App em segundo plano e de volta → reconecta na hora

## Deck dedicado (UX)

- [x] Paisagem travada, tema escuro
- [x] Sem status bar / barra de navegação (também após voltar do background e após diálogo de permissão)
- [x] Tela ligada 1h parada, sem intervenção

## Home tabs

- [x] App abre na tab Início; header (status, perfis, banner) visível nas duas tabs
- [x] Tab bar: pílula centralizada no rodapé, só ícones, ativa destacada; trocar de tab mantém perfil e conexão
- [x] Tab Apps: deck igual ao anterior (adicionar, rótulo, remover, organizar, paginar); última linha não fica sob a barra
- [x] Novo perfil pareado nasce em 4×2; perfil antigo mantém a grade salva
- [x] Gráficos CPU/RAM: curva cresce pela direita a cada ~2s e preenche 60s; agente parado → esmaecido
- [x] Mute som pelo app → Mac muta; mutar no Mac → botão vermelho em ≤ 2s
- [x] Mute microfone pelo app → volume de entrada 0; desmutar restaura o nível anterior
- [x] Card de mídia: Spotify e YouTube no Chrome mostram capa, título, artista · app e progresso avançando
- [x] Anterior / tocar-pausar / próxima controlam o player do Mac
- [x] Nada tocando → "Nada tocando", controles apagados; agente parado → controles e mutes desabilitados

## Claude usage

Conferência dos tokens: `python3 -I docs/spikes/claude-usage-sum.py [<início da janela ISO>]`. Ela soma como o agente: dedupe, sem `cache_read`.

- [x] Home com uso do Claude na semana → `MediaCard` 60% + card Claude 40%, mesma altura; capa, título e 3 controles cabem
- [x] "Semana" % = `/usage` do Claude Code (dentro de 5 min)
- [x] "Hoje" % ≈ % semanal × tokens hoje ÷ tokens semana
- [x] Tokens Hoje/Semana batem com o script (± o que foi usado desde a última leitura do agente, ≤ 5 min)
- [x] Wi-Fi do celular desligado → card esmaecido com os últimos valores
- [x] Token do Claude Code expirado (≥ 1h sem usar) → % mantida até o reset semanal. Coberto por teste (`weekly-source`/`weekly-store`) e visto o `claude-weekly.json` gravado; o reinício com o token já expirado não foi reproduzido no aparelho.
- [x] Mac sem uso na semana (ou `~/.claude/projects` vazio e sem login) → só `MediaCard`, em 100%. Coberto por teste (`computeUsage`, home); não reproduzível com uso real nesta semana.
- [x] Agente via autostart (LaunchAgent) → a % aparece (Keychain acessível sob launchd, sem diálogo travado)
- [x] Log do agente não contém token: `grep -c sk-ant ~/Library/Logs/stream-deck-agent.log` = 0

## Resultado

| Plataforma | Resultado | Observações                                                    |
| ---------- | --------- | -------------------------------------------------------------- |
| macOS      | OK        | P1 validado, exceto troca entre 2 PCs; Claude usage OK (15/12) |
| Windows    |           | (pendente — Windows testado depois)                            |
