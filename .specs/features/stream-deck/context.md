# Stream Deck Android — Interview Decisions

**Date:** 2026-11-23
**Scope:** Stream deck em React Native para Android 10+ que controla Windows e macOS via agente companion na rede local, com perfis por computador, botões de abertura de apps, telemetria CPU/RAM, data/hora e clima local.
**Source:** informal discussion

---

## Decisions

### Arquitetura geral

- 2 componentes: app Android (UI do deck) + agente companion no PC (executa comandos, coleta métricas).
- Monorepo: `apps/mobile`, `apps/agent`, `packages/shared` (tipos do protocolo compartilhados).
- Android 10 (API 29) = versão **mínima**, não restrição.
- Comunicação app ↔ agente **somente rede local**. Clima usa internet do celular (fora do canal app ↔ agente).
- **Rationale:** celular não tem como abrir apps nem ler métricas do PC sem processo rodando no PC.

### Agente (PC)

- Node.js + TypeScript.
- Roda em background, sem UI. CLI: `start` e `install` (registra autostart: launchd no macOS, HKCU Run no Windows — revisado no design; sobe no login do usuário).
- Primeira execução exibe QR code no terminal.
- Guarda apenas `agentId` estável + token. Sem estado de layout.
- Métricas via lib `systeminformation` (Win + Mac).
- Lista apps instalados: macOS `/Applications` (`.app`); Windows atalhos do Menu Iniciar. Extrai ícones.
- Só abre apps da própria lista (sem comando shell livre). Valida existência antes de abrir.
- Comportamento "abrir ou focar": macOS via `open -a`; Windows detecta processo existente e foca janela, senão abre.
- **Rationale:** mesma linguagem do app, tipos compartilhados; segurança por allowlist.

### Conexão e pareamento

- Modo único: **QR code** (payload: `agentId`, host, porta, token).
- Protocolo: **WebSocket** único, JSON tipado (`packages/shared`), token no handshake, sem TLS (LAN).
- Agente faz push de métricas; app envia comandos na mesma conexão.
- Reconexão automática com backoff; status online/offline visível.
- IP mudou: re-escanear QR reconhece mesmo `agentId` e atualiza só host/porta, preservando perfil e botões. Perfil offline mostra ação "Re-escanear QR".
- README sugere reserva DHCP no roteador.
- **Rationale:** user escolheu apenas QR (IP manual e mDNS descartados).

### Perfis e botões

- Um perfil por computador; um perfil ativo por vez; seletor no topo.
- Botão criado escolhendo app da lista vinda do agente (picker com busca + ícones reais).
- Botão = ícone do app + label opcional.
- Grade com linhas×colunas configurável por perfil (padrão 5×3 paisagem), múltiplas páginas com swipe, long-press para editar/remover, arrastar para reordenar.
- Feedback ao tocar: vibração + estado ok/erro no botão.
- Persistência **local no celular** (MMKV). Trocar de celular = reconfigurar.

### Telemetria, data/hora, clima

- CPU % total + RAM usada/total (GB e %), push a cada 2s, só do PC do perfil ativo, em barra de status no topo.
- Sem GPU/temperatura (temperatura no macOS pouco confiável via Node).
- Data/hora: relógio do celular.
- Clima: Open-Meteo (sem chave de API). Localização por GPS com fallback para cidade digitada (geocoding Open-Meteo). Atualiza a cada 30 min. Exibe temp. atual + ícone de condição + mín/máx do dia.

### Stack do app e UX

- Expo (dev build/prebuild, não Expo Go), padrão do projeto `surf-session`: expo-router, Zustand, NativeWind, expo-camera (QR), expo-keep-awake, expo-location, react-native-mmkv.
- Build APK via EAS ou gradle local.
- Paisagem travada, tela sempre ligada (app em primeiro plano), modo imersivo (esconde barras Android), tema escuro fixo.

---

## Agent's Discretion

- Formato de data/hora (assumido pt-BR, 24h).
- Porta padrão do agente e formato exato do payload do QR.
- Estratégia de backoff de reconexão.
- Empacotamento do agente (Node instalado vs binário único) — decidir no design.
- Mecanismo de foco de janela no Windows.

---

## Deferred Ideas

- Pareamento por IP manual + código e descoberta mDNS — surgiu em Conexão.
- TLS self-signed com pinning — surgiu em Protocolo.
- App de bandeja (tray) para o agente — surgiu em Execução do agente.
- Caminho manual/comando custom em botões — surgiu em Perfis.
- Layout salvo no agente / sync entre celulares; export/import JSON — surgiu em Persistência.
- Sparkline, CPU por núcleo, disco, rede, GPU, temperatura — surgiu em Telemetria.
- Kiosk real / screen pinning (device owner) — surgiu em UX.
- Agente como binário único (Node SEA / bun compile) — surgiu no design; MVP exige Node instalado.
- iOS, acesso remoto fora da LAN, macros, controle de mídia, atalhos de teclado, integrações (OBS etc.) — surgiu em Escopo.

---

## Open Questions

- Windows: Menu Iniciar não cobre apps UWP/Store de forma uniforme — verificar cobertura na fase de design.
- Ícones: extração de `.icns` (macOS) e ícones de `.lnk`/`.exe` (Windows) em Node — validar libs na pesquisa do design.
