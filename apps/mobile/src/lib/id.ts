let counter = 0

// Local-only unique id; Hermes/Jest lack a guaranteed crypto.randomUUID and no crypto dep is installed.
export const createId = (): string => {
  counter += 1
  const random = Math.random().toString(36).slice(2, 10)
  return `${Date.now().toString(36)}-${counter.toString(36)}-${random}`
}
