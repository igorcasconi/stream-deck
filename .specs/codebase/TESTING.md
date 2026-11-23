# Testing

**Defined:** 2026-11-23 (greenfield, via /taskify)

## Frameworks

| Package | Runner | Libs |
| --- | --- | --- |
| `packages/shared` | Vitest | — |
| `apps/agent` | Vitest | `ws` (cliente real nos testes de integração) |
| `apps/mobile` | jest-expo | `@testing-library/react-native` |

Sem E2E automatizado. Validação final no aparelho Android 10 por checklist manual (`docs/manual-checklist.md`).

## Test Coverage Matrix

| Code Layer | Required Test Type | Notes |
| --- | --- | --- |
| Config / scaffold (package.json, tsconfig, app.json, lint) | none | Gate: typecheck + lint passam |
| Spikes / docs | none | Saída = documento com resultados |
| `shared` schemas, codecs, utils | unit | Casos válidos + inválidos |
| Agent módulos puros (identity, network, metrics, catalog) | unit | `fs`, `os`, `systeminformation`, `execFile` mockados |
| Agent `platform/*` (list, launch, focus, icon, autostart) | unit | `execFile`/`fs`/koffi mockados; validar args exatos (sem shell) |
| Agent servidor WS / router / CLI | integration | Servidor real em porta efêmera + cliente `ws` |
| Mobile stores, services, ConnectionManager | unit | MMKV mock, WebSocket fake, `fetch` mockado |
| Mobile componentes / telas | component | RNTL render + interação; módulos nativos (camera, location, haptics) mockados |

## Parallel Safety

- Unit e component: parallel-safe.
- Integration do agente: parallel-safe (porta `0` efêmera, diretório de config temporário).

## Gate Commands

| Gate | Command |
| --- | --- |
| quick | `npm run typecheck && npm test -w <workspace>` |
| full | `npm run typecheck && npm run lint && npm test` (raiz) |
| build | full + `npm run build -w apps/agent` + `npx expo-doctor` (em `apps/mobile`) |
