import { z } from 'zod'
import { PROTOCOL_VERSION } from './constants'
import { parseJsonWith } from './parse-json'

const nonEmpty = z.string().min(1)

export const osSchema = z.enum(['windows', 'macos'])

export const agentInfoSchema = z.object({
  agentId: nonEmpty,
  hostname: nonEmpty,
  os: osSchema,
  agentVersion: nonEmpty,
})

export const appEntrySchema = z.object({ id: nonEmpty, name: nonEmpty })

export const metricsSchema = z.object({
  cpu: z.number().min(0),
  memUsed: z.number().min(0),
  memTotal: z.number().min(0),
  ts: z.number(),
})

/** `inputMuted: null` = no input device whose volume can be changed. */
export const audioStateSchema = z.object({
  outputMuted: z.boolean(),
  inputMuted: z.boolean().nullable(),
})

export const audioTargetSchema = z.enum(['input', 'output'])

/** Now playing on the computer; `elapsedSec` was the position at `elapsedAt` (epoch ms). */
export const mediaStateSchema = z.object({
  title: nonEmpty,
  artist: z.string().nullable(),
  album: z.string().nullable(),
  appName: nonEmpty,
  durationSec: z.number().min(0).nullable(),
  elapsedSec: z.number().min(0),
  elapsedAt: z.number(),
  playing: z.boolean(),
})

export const artworkSchema = z.object({ mime: nonEmpty, data: nonEmpty })

// `null` = no value from that source (shown as "—")
export const usagePeriodSchema = z.object({
  tokens: z.number().int().min(0).nullable(),
  percent: z.number().min(0).nullable(),
})

export const claudeUsageSchema = z.object({ today: usagePeriodSchema, week: usagePeriodSchema })

export const mediaCommandSchema = z.enum(['toggle', 'next', 'previous'])

export const clientMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('auth'), token: nonEmpty, protocol: z.literal(PROTOCOL_VERSION) }),
  z.object({ type: z.literal('apps.list'), reqId: nonEmpty }),
  z.object({ type: z.literal('app.open'), reqId: nonEmpty, appId: nonEmpty }),
  z.object({ type: z.literal('app.icon'), reqId: nonEmpty, appId: nonEmpty }),
  z.object({
    type: z.literal('audio.mute'),
    reqId: nonEmpty,
    target: audioTargetSchema,
    muted: z.boolean(),
  }),
  z.object({ type: z.literal('media.command'), reqId: nonEmpty, command: mediaCommandSchema }),
])

export const agentMessageSchema = z.union([
  z.object({ type: z.literal('auth.ok'), info: agentInfoSchema }),
  z.object({
    type: z.literal('auth.error'),
    reason: z.enum(['invalid_token', 'protocol_mismatch']),
  }),
  z.object({ type: z.literal('metrics'), data: metricsSchema }),
  z.object({ type: z.literal('apps.list.result'), reqId: nonEmpty, apps: z.array(appEntrySchema) }),
  z.object({ type: z.literal('app.open.result'), reqId: nonEmpty, ok: z.literal(true) }),
  z.object({
    type: z.literal('app.open.result'),
    reqId: nonEmpty,
    ok: z.literal(false),
    error: z.enum(['not_found', 'launch_failed']),
  }),
  z.object({ type: z.literal('app.icon.result'), reqId: nonEmpty, png: z.string().nullable() }),
  z.object({ type: z.literal('audio.state'), state: audioStateSchema }),
  z.object({ type: z.literal('audio.mute.result'), reqId: nonEmpty, state: audioStateSchema }),
  // `artwork` absent = keep the current one (sent only when the track changes); null = none
  z.object({
    type: z.literal('media.state'),
    media: mediaStateSchema.nullable(),
    artwork: artworkSchema.nullable().optional(),
  }),
  z.object({ type: z.literal('media.command.result'), reqId: nonEmpty, ok: z.literal(true) }),
  // null = hide the card (no source available, or no usage this week)
  z.object({ type: z.literal('claude.usage'), usage: claudeUsageSchema.nullable() }),
  z.object({ type: z.literal('error'), reqId: nonEmpty.optional(), message: z.string() }),
])

export type Os = z.infer<typeof osSchema>
export type AgentInfo = z.infer<typeof agentInfoSchema>
export type AppEntry = z.infer<typeof appEntrySchema>
export type Metrics = z.infer<typeof metricsSchema>
export type AudioState = z.infer<typeof audioStateSchema>
export type AudioTarget = z.infer<typeof audioTargetSchema>
export type MediaState = z.infer<typeof mediaStateSchema>
export type Artwork = z.infer<typeof artworkSchema>
export type UsagePeriod = z.infer<typeof usagePeriodSchema>
export type ClaudeUsage = z.infer<typeof claudeUsageSchema>
export type MediaCommand = z.infer<typeof mediaCommandSchema>
export type ClientMessage = z.infer<typeof clientMessageSchema>
export type AgentMessage = z.infer<typeof agentMessageSchema>

export const parseClientMessage = parseJsonWith(clientMessageSchema)
export const parseAgentMessage = parseJsonWith(agentMessageSchema)
