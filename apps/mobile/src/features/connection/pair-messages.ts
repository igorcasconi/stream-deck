import type { PairError } from './pair-flow'

export const PAIR_ERROR_MESSAGES: Record<PairError, string> = {
  invalid_qr: 'QR não reconhecido. Escaneie o QR exibido pelo agente no computador.',
  unauthorized: 'Token inválido — re-escaneie o QR atual do agente.',
  unreachable:
    'Não foi possível conectar ao computador. Confira se o celular está no mesmo Wi-Fi e se o agente está rodando.',
  timeout:
    'O computador não respondeu a tempo. Confira se o celular está no mesmo Wi-Fi e se o agente está rodando.',
  protocol_mismatch: 'Versão do agente incompatível com o app. Atualize ambos.',
}
