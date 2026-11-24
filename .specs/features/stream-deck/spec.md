# Stream Deck Android Specification

## Problem Statement

Abrir apps no Windows/macOS e acompanhar o uso do PC exige alternar janelas e atalhos. Um celular Android parado na mesa pode servir de painel físico dedicado (stream deck), mas não tem como agir no PC sem um processo rodando nele.

## Proposed Solution

Dois componentes na mesma rede local:

- **App Android (Expo)** — painel em paisagem, tela sempre ligada, com um perfil por computador. Cada perfil tem uma grade de botões; tocar um botão abre o app correspondente no PC. Barra de status mostra CPU/RAM do PC ativo, data/hora e clima.
- **Agente companion (Node/TS)** — roda em background no Windows/macOS, exibe QR de pareamento, lista apps instalados, abre apps sob comando e envia métricas por WebSocket.

Fluxo: rodar agente no PC → escanear QR no celular → perfil criado → adicionar botões escolhendo apps da lista do agente → tocar para abrir.

## Goals

- [ ] Abrir app no PC com 1 toque, latência percebida < 1s na LAN.
- [ ] Parear novo PC em < 1 min (rodar agente + escanear QR).
- [ ] CPU/RAM do PC ativo atualizados a cada 2s.
- [ ] Funcionar em Android 10+ (API 29+), Windows 10+ e macOS.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Pareamento por IP manual / descoberta mDNS | Decisão da entrevista: só QR |
| TLS na conexão app ↔ agente | Só LAN; complexidade de pinning |
| Acesso fora da rede local | Escopo é LAN |
| iOS | Escopo é Android |
| App de bandeja (tray) no agente | Agente sem UI no MVP |
| Comandos shell livres / caminho manual em botões | Segurança: allowlist de apps |
| Layout salvo no agente, sync entre celulares, export/import JSON | Persistência só local |
| GPU, temperatura, CPU por núcleo, disco, rede, sparkline | Telemetria mínima |
| Kiosk real / screen pinning (device owner) | Exige config manual do aparelho |
| Macros, controle de mídia, atalhos de teclado, integrações (OBS etc.) | Fora do escopo anchor |

---

## User Stories

### P1: Parear PC via QR code ⭐ MVP

**User Story**: Como usuário, quero escanear um QR exibido pelo agente para conectar o celular ao PC sem digitar nada.

**Why P1**: Sem pareamento nada funciona.

**Acceptance Criteria**:

1. WHEN agente executa `start` THEN agente SHALL escutar WebSocket na LAN e exibir no terminal QR com `agentId`, host (IP LAN), porta e token.
2. WHEN agente inicia pela primeira vez THEN agente SHALL gerar e persistir `agentId` e token; execuções seguintes SHALL reutilizar os mesmos valores.
3. WHEN usuário escaneia QR válido no app THEN app SHALL conectar, validar token no handshake e criar perfil com nome = hostname do PC e SO (Windows/macOS).
4. WHEN handshake usa token inválido THEN agente SHALL recusar conexão e app SHALL exibir erro "Token inválido — re-escaneie o QR".
5. WHEN QR não é do agente (payload inválido) THEN app SHALL exibir erro e não criar perfil.
6. WHEN usuário nega permissão de câmera THEN app SHALL explicar necessidade e oferecer abrir configurações.

**Independent Test**: Rodar agente, escanear QR, ver perfil criado com status "online".

---

### P1: Perfis por computador ⭐ MVP

**User Story**: Como usuário com mais de um PC, quero um perfil por computador e alternar entre eles.

**Why P1**: Requisito explícito (Windows + Mac).

**Acceptance Criteria**:

1. WHEN existe mais de um perfil THEN app SHALL exibir seletor no topo; um perfil ativo por vez.
2. WHEN usuário troca perfil THEN app SHALL mostrar a grade e as métricas daquele PC.
3. WHEN usuário renomeia ou exclui perfil THEN app SHALL persistir a mudança localmente (MMKV); excluir SHALL pedir confirmação.
4. WHEN app reinicia THEN app SHALL restaurar perfis, botões e último perfil ativo.
5. WHEN não há perfis THEN app SHALL exibir estado vazio com ação "Parear PC".

**Independent Test**: Parear 2 agentes, alternar perfis, reiniciar app e conferir estado restaurado.

---

### P1: Botões que abrem apps ⭐ MVP

**User Story**: Como usuário, quero criar botões escolhendo apps instalados no PC e abri-los com um toque.

**Why P1**: Função central do deck.

**Acceptance Criteria**:

1. WHEN usuário toca slot vazio da grade THEN app SHALL abrir picker com apps listados pelo agente, com busca por nome.
2. WHEN agente lista apps THEN agente SHALL incluir `.app` de `/Applications` (macOS) e atalhos do Menu Iniciar (Windows), cada um com id estável e nome.
3. WHEN usuário seleciona app THEN app SHALL criar botão com ícone genérico + nome (label editável).
4. WHEN usuário toca botão THEN app SHALL enviar comando com id do app; agente SHALL abrir somente apps presentes na própria lista.
5. WHEN agente recebe id inexistente/removido THEN agente SHALL responder erro e app SHALL marcar botão com estado de erro.
6. WHEN comando conclui THEN app SHALL vibrar e mostrar estado ok/erro no botão.
7. WHEN app já está aberto no macOS THEN agente SHALL trazê-lo para frente (`open -a`).
8. WHEN usuário faz long-press no botão THEN app SHALL oferecer editar label e remover.
9. WHEN perfil está offline THEN botões SHALL aparecer desabilitados.
10. Grade no P1: tamanho fixo 5×3, uma página.

**Independent Test**: Criar botão para um app, tocar, app abre no PC; remover app do PC e tocar → estado de erro.

---

### P1: Barra de status CPU/RAM + data/hora ⭐ MVP

**User Story**: Como usuário, quero ver uso de CPU e RAM do PC e data/hora no painel.

**Why P1**: Requisito explícito.

**Acceptance Criteria**:

1. WHILE conectado THEN agente SHALL enviar a cada 2s: CPU % total, RAM usada e total (bytes).
2. WHEN métricas chegam THEN app SHALL exibir CPU %, RAM em GB e % na barra do topo, apenas do perfil ativo.
3. WHEN perfil está offline THEN barra SHALL exibir "—" e indicador offline.
4. App SHALL exibir data e hora do relógio do celular, pt-BR, 24h, atualizando a cada minuto.

**Independent Test**: Gerar carga no PC e ver CPU subir no app em ≤ 4s.

---

### P1: Conexão resiliente e re-scan ⭐ MVP

**User Story**: Como usuário, quero que o app reconecte sozinho e que mudar de IP não me faça perder botões.

**Why P1**: Painel dedicado precisa funcionar sem intervenção.

**Acceptance Criteria**:

1. WHEN conexão cai THEN app SHALL tentar reconectar com backoff exponencial (teto definido no design) e exibir status "reconectando".
2. WHEN app volta ao primeiro plano THEN app SHALL reconectar imediatamente ao perfil ativo.
3. WHEN perfil está offline THEN app SHALL exibir ação "Re-escanear QR".
4. WHEN QR escaneado tem `agentId` de perfil existente THEN app SHALL atualizar host/porta/token desse perfil, preservando botões, sem criar perfil novo.
5. README SHALL recomendar reserva DHCP no roteador.

**Independent Test**: Parar e reiniciar agente → app reconecta. Mudar porta do agente, re-escanear → mesmo perfil, botões intactos.

---

### P1: Experiência de deck dedicado ⭐ MVP

**User Story**: Como usuário, quero o celular funcionando como painel fixo na mesa.

**Why P1**: Uso pretendido do aparelho.

**Acceptance Criteria**:

1. App SHALL travar orientação em paisagem.
2. WHILE app em primeiro plano THEN tela SHALL permanecer ligada.
3. App SHALL usar modo imersivo (esconder status bar e barra de navegação do Android).
4. App SHALL usar tema escuro fixo.
5. App SHALL rodar em Android 10 (API 29) ou superior.

**Independent Test**: Abrir app em Android 10, deixar 10 min parado → tela ligada, paisagem, sem barras do sistema.

---

### P2: Clima local

**User Story**: Como usuário, quero ver o clima da minha localidade no painel.

**Why P2**: Requisito explícito, mas independente do PC; não bloqueia o fluxo principal.

**Acceptance Criteria**:

1. WHEN permissão de localização concedida THEN app SHALL buscar clima na Open-Meteo pelas coordenadas do GPS.
2. WHEN permissão negada THEN app SHALL permitir digitar cidade (geocoding Open-Meteo) e usar a cidade salva.
3. App SHALL exibir temperatura atual, ícone da condição e mín/máx do dia.
4. App SHALL atualizar clima a cada 30 min e ao voltar ao primeiro plano se dados > 30 min.
5. WHEN sem internet ou API falha THEN app SHALL manter último valor com indicação de horário da última atualização.

**Independent Test**: Negar GPS, digitar cidade, ver temperatura e mín/máx.

---

### P2: Grade configurável, páginas e reordenação

**User Story**: Como usuário com muitos apps, quero ajustar a grade, ter várias páginas e reordenar botões.

**Why P2**: Melhora organização; MVP funciona com grade fixa.

**Acceptance Criteria**:

1. WHEN usuário edita perfil THEN app SHALL permitir definir linhas×colunas (padrão 5×3).
2. WHEN reduzir grade deixaria botões fora THEN app SHALL movê-los para página seguinte, sem perder botões.
3. App SHALL suportar múltiplas páginas por perfil com swipe horizontal e indicador de página.
4. WHEN usuário arrasta botão THEN app SHALL reordenar (inclusive entre páginas) e persistir.

**Independent Test**: Mudar grade para 3×2 com 10 botões → botões distribuídos em páginas; arrastar botão e reiniciar app → posição mantida.

---

### P2: Autostart do agente

**User Story**: Como usuário, quero que o agente suba sozinho ao ligar o PC.

**Why P2**: Conveniência; MVP roda com `start` manual.

**Acceptance Criteria**:

1. WHEN usuário executa `install` no macOS THEN agente SHALL registrar LaunchAgent do usuário que inicia no login.
2. WHEN usuário executa `install` no Windows THEN agente SHALL registrar entrada em `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` que inicia no logon, sem exigir admin.
3. WHEN usuário executa `uninstall` THEN agente SHALL remover o registro de autostart.
4. Agente em background SHALL manter `agentId`/token estáveis (sem re-pareamento).
5. WHEN agente já roda em background THEN comando `pair` SHALL exibir o QR novamente.

**Independent Test**: `install`, reiniciar PC, app conecta sem ação manual.

---

### P2: Abrir ou focar no Windows

**User Story**: Como usuário Windows, quero que tocar um app já aberto traga a janela para frente em vez de abrir outra instância.

**Why P2**: macOS já resolve nativamente; Windows exige lógica extra.

**Acceptance Criteria**:

1. WHEN app já tem processo rodando no Windows THEN agente SHALL focar a janela principal existente.
2. WHEN não há processo rodando THEN agente SHALL abrir o app.
3. WHEN não é possível focar THEN agente SHALL abrir o app normalmente (fallback).

**Independent Test**: Abrir Notepad, tocar botão → mesma janela focada, sem segunda instância.

---

### P3: Ícones reais dos apps

**User Story**: Como usuário, quero ver o ícone real de cada app nos botões.

**Why P3**: Estético; nome + ícone genérico bastam.

**Acceptance Criteria**:

1. WHEN agente lista apps THEN agente SHALL fornecer ícone PNG (extraído de `.icns` no macOS, `.lnk`/`.exe` no Windows) sob demanda.
2. App SHALL cachear ícones localmente por perfil + id do app.
3. WHEN extração falha THEN app SHALL usar ícone genérico.

**Independent Test**: Picker e botões mostram ícones reais; app sem ícone mostra genérico.

---

## Edge Cases

- WHEN dois celulares pareiam com o mesmo agente THEN agente SHALL aceitar ambos (mesmo token).
- WHEN agente reinicia com porta ocupada THEN agente SHALL exibir erro claro com a porta e sair com código ≠ 0.
- WHEN PC tem várias interfaces de rede THEN agente SHALL colocar no QR o IP da interface LAN principal (IPv4 privado) — critério exato no design.
- WHEN lista de apps é grande (>300) THEN picker SHALL permanecer fluido (lista virtualizada + busca).
- WHEN comando de abrir não responde em 5s THEN app SHALL marcar botão com erro de timeout.
- WHEN usuário toca o mesmo botão repetidamente THEN app SHALL ignorar toques enquanto comando anterior estiver pendente.
- WHEN celular sai da Wi-Fi THEN todos os perfis SHALL ficar offline e reconectar ao voltar.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| PAIR-01..06 | P1: Parear via QR | In Tasks | Implementing |
| PROF-01..05 | P1: Perfis por computador | In Tasks | Implementing |
| LAUNCH-01..10 | P1: Botões que abrem apps | In Tasks | Implementing |
| TEL-01..04 | P1: CPU/RAM + data/hora | In Tasks | Implementing |
| CONN-01..05 | P1: Conexão resiliente | In Tasks | Implementing |
| UX-01..05 | P1: Deck dedicado | In Tasks | Implementing |
| WTHR-01..05 | P2: Clima | In Tasks | Implementing |
| GRID-01..04 | P2: Grade/páginas | In Tasks | Implementing |
| AUTO-01..05 | P2: Autostart | In Tasks | In Tasks |
| FOCUS-01..03 | P2: Abrir ou focar Windows | In Tasks | In Tasks |
| ICON-01..03 | P3: Ícones reais | In Tasks | Implementing |

IDs numerados na ordem dos critérios de cada story (ex.: `LAUNCH-04` = 4º critério de "Botões que abrem apps").

**Coverage:** 55 total, 55 mapped to tasks, 0 unmapped

---

## Open TODOs (do /interview)

- TODO: cobertura de apps UWP/Microsoft Store via Menu Iniciar no Windows — validar no design.
- TODO: libs Node para extração de ícones (`.icns`, `.lnk`/`.exe`) — validar no design (P3).
- TODO: empacotamento do agente (Node instalado vs binário único) — decidir no design.

---

## Success Criteria

- [ ] Parear Windows e macOS via QR, ambos como perfis no mesmo celular.
- [ ] Tocar botão abre o app no PC correto em < 1s na LAN.
- [ ] CPU/RAM atualizam a cada 2s; offline exibido em ≤ 5s após agente parar.
- [ ] App roda em aparelho Android 10 em paisagem, imersivo, tela ligada por 1h sem intervenção.
- [ ] Reiniciar agente ou trocar IP + re-scan não perde botões.
