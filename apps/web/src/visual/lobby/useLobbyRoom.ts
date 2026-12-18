import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { createRoomClientAdapter } from './roomClientAdapter'
import type {
  CreateRoomClientAdapterOptions,
  RoomClientAdapter,
  RoomClientSnapshot,
} from './types'

export interface UseLobbyRoomResult {
  readonly adapter: RoomClientAdapter
  readonly snapshot: RoomClientSnapshot
}

export function useLobbyRoom(
  options?: CreateRoomClientAdapterOptions,
): UseLobbyRoomResult {
  const adapter = useMemo(
    () => createRoomClientAdapter(options),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  useEffect(() => {
    return () => {
      adapter.dispose()
    }
  }, [adapter])

  const snapshot = useSyncExternalStore(
    listener => adapter.subscribe(listener),
    () => adapter.getSnapshot(),
    () => adapter.getSnapshot(),
  )

  return {
    adapter,
    snapshot,
  }
}
