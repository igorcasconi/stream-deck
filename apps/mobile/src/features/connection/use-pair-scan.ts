import { useRef, useState } from 'react'
import type { ProfileId } from '@/features/profiles/store'
import type { PairError, PairResult } from './pair-flow'
import { pairFromQr } from './pair-flow'

export type PairScanState =
  { status: 'scanning' } | { status: 'pairing' } | { status: 'error'; error: PairError }

export interface PairScanOptions {
  onPaired: (profileId: ProfileId) => void
  pair?: (raw: string) => Promise<PairResult>
}

/**
 * Locks on the first scanned code: further scans are ignored while pairing, after success, and
 * after an error until `retry()` (avoids re-probing the same QR on every camera frame).
 */
export const usePairScan = ({ onPaired, pair = pairFromQr }: PairScanOptions) => {
  const [state, setState] = useState<PairScanState>({ status: 'scanning' })
  const locked = useRef(false)

  const onScan = async (raw: string) => {
    if (locked.current) return
    locked.current = true
    setState({ status: 'pairing' })
    const result = await pair(raw)
    if (result.ok) return onPaired(result.profileId)
    setState({ status: 'error', error: result.error })
  }

  const retry = () => {
    locked.current = false
    setState({ status: 'scanning' })
  }

  return { state, onScan, retry }
}
