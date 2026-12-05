import AsyncStorage from '@react-native-async-storage/async-storage'
import type { AlarmEvent } from './alarm-history'

const key = (trade: string) => `handshake:alarms:${trade}`

export async function loadAlarmHistory(trade: string): Promise<AlarmEvent[]> {
  const raw = await AsyncStorage.getItem(key(trade))
  if (!raw) return []
  try {
    return JSON.parse(raw) as AlarmEvent[]
  } catch {
    return []
  }
}

export const saveAlarmHistory = (trade: string, history: AlarmEvent[]): Promise<void> =>
  AsyncStorage.setItem(key(trade), JSON.stringify(history))
