import type { WorkspaceChat } from '@/runtime/native-chat/status/workspace-chat-index'

export type ChatRow = WorkspaceChat & { tabId?: string }
export type ChatOrder = {
  pinned: string[]
  manual: string[]
  hidden: string[]
  raised: [string, number][]
}

export const defaultOrder: ChatOrder = { pinned: [], manual: [], hidden: [], raised: [] }

export function readOrder(json: string | null): ChatOrder {
  if (!json) {
    return defaultOrder
  }
  try {
    const value = JSON.parse(json)
    const ids = (list: unknown) =>
      Array.isArray(list)
        ? Array.from(new Set(list.filter((id): id is string => typeof id === 'string')))
        : []
    return {
      pinned: ids(value.pinned),
      manual: ids(value.manual),
      hidden: ids(value.hidden),
      raised: Array.isArray(value.raised)
        ? value.raised.filter(
            (entry: unknown) =>
              Array.isArray(entry) && typeof entry[0] === 'string' && Number.isFinite(entry[1])
          )
        : []
    }
  } catch {
    return defaultOrder
  }
}

export function orderChats(rows: readonly ChatRow[], order: ChatOrder) {
  const remaining = new Map(rows.map((row) => [row.id, row]))
  const take = (ids: string[]) =>
    ids.flatMap((id) => {
      const row = remaining.get(id)
      if (!row) {
        return []
      }
      remaining.delete(id)
      return [row]
    })
  const hidden = take(order.hidden)
  const pinned = take(order.pinned)
  const placed = take(order.manual)
  const raised = new Map(order.raised)
  const rank = (row: ChatRow) =>
    Math.max(order.manual.length ? row.createdAt : row.activityAt, raised.get(row.id) ?? 0)
  const newRows = Array.from(remaining.values()).sort(
    (a, b) => rank(b) - rank(a) || b.createdAt - a.createdAt || a.id.localeCompare(b.id)
  )
  return { pinned, regular: [...newRows, ...placed], hidden }
}

export function togglePin(
  order: ChatOrder,
  id: string,
  now: number,
  regular: readonly ChatRow[] = []
): ChatOrder {
  const manual = order.manual.filter((key) => key !== id)
  const raised = order.raised.filter(([key]) => key !== id)
  if (!order.pinned.includes(id)) {
    return { ...order, pinned: [id, ...order.pinned], manual, raised }
  }
  // Unpin is a new placement, even when the other view cannot see the full manual list.
  const latest = regular.reduce((at, item) => Math.max(at, item.activityAt), now - 1)
  raised.push([id, raised.reduce((at, [, time]) => Math.max(at, time), latest) + 1])
  return { ...order, pinned: order.pinned.filter((key) => key !== id), manual, raised }
}

export function forgetChat(order: ChatOrder, id: string): ChatOrder {
  return {
    pinned: order.pinned.filter((key) => key !== id),
    manual: order.manual.filter((key) => key !== id),
    hidden: order.hidden.filter((key) => key !== id),
    raised: order.raised.filter(([key]) => key !== id)
  }
}
