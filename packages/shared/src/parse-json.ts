import type { z } from 'zod'

export const parseJsonWith =
  <T>(schema: z.ZodType<T>) =>
  (raw: string): T | null => {
    try {
      const result = schema.safeParse(JSON.parse(raw))
      return result.success ? result.data : null
    } catch {
      return null
    }
  }
