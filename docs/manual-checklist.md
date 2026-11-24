# Checklist manual — MVP (P1)

Executar em aparelho Android 10+ real com o agente no PC. Marcar `[x]` e anotar data/aparelho.

**Ambiente**: aparelho: ______ · Android: ______ · PC: macOS ______ / Windows ______ · Data: ______

## Pareamento (PAIR)

- [ ] `node apps/agent/dist/agent.js start` mostra QR legível e `Agent listening on <IP>:<porta>`
- [ ] Escanear QR cria perfil com nome = hostname do PC; status online (métricas aparecem)
- [ ] Reiniciar o agente reutiliza o mesmo QR (mesmo `agentId`/token/porta)
- [ ] QR qualquer (não do agente) → erro, nenhum perfil criado
- [ ] Negar permissão de câmera → explicação + "Abrir configurações"

## Perfis (PROF)

- [ ] Sem perfis → estado vazio com "Parear PC"
- [ ] Dois PCs pareados → seletor no topo; trocar mostra grade e métricas do PC escolhido
- [ ] Renomear perfil persiste; excluir pede confirmação
- [ ] Fechar e reabrir o app → perfis, botões e perfil ativo restaurados

## Botões (LAUNCH)

- [ ] Slot vazio → lista de apps do PC com busca (acentos/maiúsculas ignorados)
- [ ] Selecionar app cria botão com ícone genérico + nome
- [ ] Tocar botão abre o app no PC em < 1s; vibra e mostra estado ok
- [ ] App já aberto (macOS) → vem para frente
- [ ] Botão de app removido do PC → estado de erro
- [ ] Long-press → editar rótulo / remover
- [ ] Agente parado → botões desabilitados

## Status (TEL)

- [ ] CPU/RAM atualizam a cada ~2s; carga no PC aparece em ≤ 4s
- [ ] Agente parado → "—" + indicador offline em ≤ 5s
- [ ] Data/hora pt-BR, 24h, vira no minuto

## Conexão (CONN)

- [ ] Parar e reiniciar agente → app reconecta sozinho
- [ ] Offline → banner com "Re-escanear QR"
- [ ] Mudar porta (`start --port N`) e re-escanear → mesmo perfil, botões intactos
- [ ] App em segundo plano e de volta → reconecta na hora

## Deck dedicado (UX)

- [ ] Paisagem travada, tema escuro
- [ ] Sem status bar / barra de navegação (também após voltar do background e após diálogo de permissão)
- [ ] Tela ligada 1h parada, sem intervenção

## Resultado

| Plataforma | Resultado | Observações                         |
| ---------- | --------- | ----------------------------------- |
| macOS      |           |                                     |
| Windows    |           | (pendente — Windows testado depois) |
