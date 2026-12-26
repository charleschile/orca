import { useMemo } from 'react'
import { useShallow } from '@/store/shallow'
import type { useChatOrderLookup } from '../workspace-card/chats/use-chat-order'
import { threadChat, type SidebarThread } from './thread-record'

const empty: readonly SidebarThread[] = []

type Orders = ReturnType<typeof useChatOrderLookup>
type RankedThread = { thread: SidebarThread; position: number; timestamp: number }

function compare(a: RankedThread, b: RankedThread) {
  return a.position - b.position || b.timestamp - a.timestamp
}

function sorted(threads: readonly SidebarThread[], orders: Orders) {
  return threads
    .map((thread): RankedThread => {
      const chat = threadChat(thread)
      const order = chat && orders(chat.host, chat.workspace, chat.id)
      return {
        thread,
        position: order?.position ?? Number.MAX_SAFE_INTEGER,
        timestamp: Math.max(thread.latestTimestamp, order?.raisedAt ?? 0)
      }
    })
    .sort(compare)
}

function rank(closed: readonly RankedThread[], row: RankedThread) {
  let low = 0
  let high = closed.length
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    if (compare(closed[mid], row) < 0) {
      low = mid + 1
    } else {
      high = mid
    }
  }
  return low
}

// Keep virtualizer keys and measurements stable when a ping changes content but not order.
export function useThreadOrder(
  orders: Orders,
  openRows: readonly SidebarThread[],
  savedRows = empty
) {
  const live = useMemo(() => sorted(openRows, orders), [openRows, orders])
  const closed = useMemo(() => sorted(savedRows, orders), [savedRows, orders])
  const current = useMemo(() => new Map(live.map(({ thread }) => [thread.paneKey, thread])), [live])
  const keys = useShallow((rows: typeof live) => rows.map(({ thread }) => thread.paneKey))(live)
  const ranks = useShallow((rows: typeof live) => rows.map((row) => rank(closed, row)))(live)
  const rows = useMemo(() => {
    const ordered: (SidebarThread | string)[] = []
    let cursor = 0
    for (const [index, key] of keys.entries()) {
      while (cursor < ranks[index]) {
        ordered.push(closed[cursor++].thread)
      }
      ordered.push(key)
    }
    while (cursor < closed.length) {
      ordered.push(closed[cursor++].thread)
    }
    return ordered
  }, [closed, keys, ranks])
  return { rows, current }
}
