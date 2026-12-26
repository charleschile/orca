import { useCallback, useMemo } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { useAppViewExternalStore } from '@/store/retained-views/app-state-view'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { readOrder, type ChatOrder } from './chat-order'

const changes = new EventTarget()
const unsaved = new Map<string, string>()
const prefix = 'orca:sidebar:chats:'

function orderKey(profile: string | null, host: ExecutionHostId, workspace: string) {
  return prefix + JSON.stringify([profile, host, workspace])
}

function read(key: string): string | null {
  try {
    return unsaved.get(key) ?? localStorage.getItem(key)
  } catch {
    return unsaved.get(key) ?? null
  }
}

function observeOrder(key: string, notify: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null) {
      unsaved.clear()
      notify()
    } else if (event.key === key || (key === prefix && event.key.startsWith(prefix))) {
      unsaved.delete(event.key)
      notify()
    }
  }
  changes.addEventListener(key, notify)
  window.addEventListener('storage', onStorage)
  return () => {
    changes.removeEventListener(key, notify)
    window.removeEventListener('storage', onStorage)
  }
}

// The combined Threads list spans workspaces. Read each preference once between edits.
function orderLookup(profile: string | null) {
  const cache = new Map<string, { pinned: Map<string, number>; raised: Map<string, number> }>()
  return (host: ExecutionHostId, workspace: string, id: string) => {
    const key = orderKey(profile, host, workspace)
    let order = cache.get(key)
    if (!order) {
      const { pinned, raised } = readOrder(read(key))
      order = { pinned: new Map(pinned.map((id, index) => [id, index])), raised: new Map(raised) }
      cache.set(key, order)
    }
    return { position: order.pinned.get(id), raisedAt: order.raised.get(id) }
  }
}

function lookupStore(profile: string | null) {
  let snapshot = orderLookup(profile)
  return {
    subscribe: (notify: () => void) =>
      observeOrder(prefix, () => {
        snapshot = orderLookup(profile)
        notify()
      }),
    getSnapshot: () => snapshot
  }
}

export function useChatOrderLookup() {
  const profile = useAppStoreKey('activeOrcaProfileId')
  const store = useMemo(() => lookupStore(profile), [profile])
  return useAppViewExternalStore(store.subscribe, store.getSnapshot)
}

// Only IDs and sort preferences live on this device. The host owns titles and transcripts.
export function useChatOrder(host: ExecutionHostId, workspace: string) {
  const t = useTranslate()
  const profile = useAppStoreKey('activeOrcaProfileId')
  const key = orderKey(profile, host, workspace)
  const subscribe = useCallback((notify: () => void) => observeOrder(key, notify), [key])
  const value = useAppViewExternalStore(subscribe, () => read(key))
  const order = useMemo(() => readOrder(value), [value])
  const update = useCallback(
    (change: (current: ChatOrder) => ChatOrder) => {
      const next = JSON.stringify(change(readOrder(read(key))))
      try {
        localStorage.setItem(key, next)
        unsaved.delete(key)
      } catch {
        unsaved.set(key, next)
        toast.error(t('sidebar.chats.saveFailed', 'Could not save the chat order on this device.'))
      }
      changes.dispatchEvent(new Event(key))
      changes.dispatchEvent(new Event(prefix))
    },
    [key, t]
  )
  return { order, update, key }
}
