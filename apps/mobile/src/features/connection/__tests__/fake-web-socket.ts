import type { AgentInfo, AgentMessage } from '@stream-deck/shared'

export class FakeWebSocket {
  static instances: FakeWebSocket[] = []

  static reset() {
    FakeWebSocket.instances = []
  }

  static get last(): FakeWebSocket {
    const socket = FakeWebSocket.instances.at(-1)
    if (!socket) throw new Error('no socket created')
    return socket
  }

  readonly sent: Record<string, unknown>[] = []
  closed = false
  onopen: ((event: Event) => void) | null = null
  onmessage: ((event: MessageEvent) => void) | null = null
  onclose: ((event: CloseEvent) => void) | null = null
  onerror: ((event: Event) => void) | null = null

  constructor(readonly url: string) {
    FakeWebSocket.instances.push(this)
  }

  send(data: string) {
    this.sent.push(JSON.parse(data))
  }

  close() {
    this.closed = true
  }

  open() {
    this.onopen?.({} as Event)
  }

  receive(msg: AgentMessage) {
    this.onmessage?.({ data: JSON.stringify(msg) } as MessageEvent)
  }

  serverClose(code = 1006) {
    this.closed = true
    this.onclose?.({ code } as CloseEvent)
  }

  /** open + auth.ok */
  accept(info: AgentInfo = agentInfo) {
    this.open()
    this.receive({ type: 'auth.ok', info })
  }
}

export const agentInfo: AgentInfo = {
  agentId: 'agent-1',
  hostname: 'desk-pc',
  os: 'windows',
  agentVersion: '0.1.0',
}
