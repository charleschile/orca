import { useCallback, useMemo } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { useAppViewExternalStore } from '@/store/retained-views/app-state-view'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { readOrder, type ChatOrder } from './chat-order'

const changes = new EventTarget()
const unsaved = new Map<string, string>()

function read(key: string): string | null {
  try {
    return unsaved.get(key) ?? localStorage.getItem(key)
  } catch {
    return unsaved.get(key) ?? null
  }
}

function observeOrder(key: string, notify: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) {
      unsaved.delete(key)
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

// Only IDs and sort preferences live on this device. The host owns titles and transcripts.
export function useChatOrder(host: ExecutionHostId, workspace: string) {
  const t = useTranslate()
  const profile = useAppStoreKey('activeOrcaProfileId')
  const key = `orca:sidebar:chats:${JSON.stringify([profile, host, workspace])}`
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
    },
    [key, t]
  )
  return { order, update, key }
}
