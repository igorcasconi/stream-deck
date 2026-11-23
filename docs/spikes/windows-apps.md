# Spike T6 — Listar e abrir apps no Windows

**Status**: Pendente (executar em máquina Windows)
**Script**: `apps/agent/spikes/win-apps.ps1`

## Objetivo

Validar suposições do design marcadas como incertas:

1. `Get-StartApps` retorna apps Win32 **e** UWP/Store com `AppID` estável.
2. `explorer.exe shell:AppsFolder\<AppID>` abre ambos os tipos.
3. Exit code do `explorer.exe` em caso de sucesso (design assume `1`).

## Como executar

```powershell
cd apps\agent\spikes
powershell -NoProfile -ExecutionPolicy Bypass -File win-apps.ps1
```

Escolher no `spike-output\classified.txt`: 3 apps Win32 (ex.: Notepad, Chrome, VS Code) e 2 UWP (ex.: Calculadora, Configurações). Depois:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File win-apps.ps1 -Launch "<AppID1>","<AppID2>","<AppID3>","<AppID4>","<AppID5>"
```

Copiar `spike-output\get-startapps.json` para `apps/agent/test/fixtures/win-startapps.json` (fixture do T13).

## Resultados

| Item                                    | Windows 10 | Windows 11 |
| --------------------------------------- | ---------- | ---------- |
| Build                                   |            |            |
| Total apps / tempo `Get-StartApps`      |            |            |
| Contagem uwp / win32-path / win32-aumid |            |            |
| Apps instalados ausentes da lista       |            |            |
| Win32 abriram via AppsFolder?           |            |            |
| UWP abriram via AppsFolder?             |            |            |
| Exit code do explorer em sucesso        |            |            |

## Decisão

- [ ] `Get-StartApps` suficiente
- [ ] Fallback `.lnk` necessário (motivo: …)
