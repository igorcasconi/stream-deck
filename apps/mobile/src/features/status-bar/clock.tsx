import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import { formatDate, formatTime, msUntilNextMinute } from './format'

/** Current time, re-rendered exactly on each minute boundary. */
const useMinuteTick = () => {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const arm = () => {
      timer = setTimeout(() => {
        setNow(new Date())
        arm()
      }, msUntilNextMinute(Date.now()))
    }
    arm()
    return () => clearTimeout(timer)
  }, [])
  return now
}

export function Clock() {
  const now = useMinuteTick()
  return (
    <View className="flex-row items-baseline gap-2">
      <Text className="text-2xl font-semibold text-white">{formatTime(now)}</Text>
      <Text className="text-neutral-400">{formatDate(now)}</Text>
    </View>
  )
}
