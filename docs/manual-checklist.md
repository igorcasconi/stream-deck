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

- [ ] App abre na tab Início; header (status, perfis, banner) visível nas duas tabs
- [ ] Tab bar: pílula centralizada no rodapé, só ícones, ativa destacada; trocar de tab mantém perfil e conexão
- [ ] Tab Apps: deck igual ao anterior (adicionar, rótulo, remover, organizar, paginar); última linha não fica sob a barra
- [ ] Novo perfil pareado nasce em 4×2; perfil antigo mantém a grade salva
- [ ] Gráficos CPU/RAM: curva cresce pela direita a cada ~2s e preenche 60s; agente parado → esmaecido
- [ ] Mute som pelo app → Mac muta; mutar no Mac → botão vermelho em ≤ 2s
- [ ] Mute microfone pelo app → volume de entrada 0; desmutar restaura o nível anterior
- [ ] Card de mídia: Spotify e YouTube no Chrome mostram capa, título, artista · app e progresso avançando
- [ ] Anterior / tocar-pausar / próxima controlam o player do Mac
- [ ] Nada tocando → "Nada tocando", controles apagados; agente parado → controles e mutes desabilitados

## Resultado

| Plataforma | Resultado | Observações                           |
| ---------- | --------- | ------------------------------------- |
| macOS      | OK        | P1 validado, exceto troca entre 2 PCs |
| Windows    |           | (pendente — Windows testado depois)   |
