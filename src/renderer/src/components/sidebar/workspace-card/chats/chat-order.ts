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
    order.manual.length ? row.createdAt : Math.max(row.activityAt, raised.get(row.id) ?? 0)
  const newRows = Array.from(remaining.values()).sort(
    (a, b) => rank(b) - rank(a) || b.createdAt - a.createdAt || a.id.localeCompare(b.id)
  )
  return { pinned, regular: [...newRows, ...placed], hidden }
}

export function togglePin(
  order: ChatOrder,
  row: ChatRow,
  regular: ChatRow[],
  now: number
): ChatOrder {
  const pinned = order.pinned.includes(row.id)
  let manual = order.manual.filter((id) => id !== row.id)
  const raised = order.raised.filter(([id]) => id !== row.id)
  if (!pinned) {
    return { ...order, pinned: [row.id, ...order.pinned], manual, raised }
  }
  // A manual list already has a head. In activity order, unpin counts as a new placement.
  if (manual.length) {
    manual = [row.id, ...regular.map((item) => item.id)]
  } else {
    const latest = regular.reduce((at, item) => Math.max(at, item.activityAt), now - 1)
    raised.push([row.id, raised.reduce((at, [, time]) => Math.max(at, time), latest) + 1])
  }
  return { ...order, pinned: order.pinned.filter((id) => id !== row.id), manual, raised }
}

export function forgetChat(order: ChatOrder, id: string): ChatOrder {
  return {
    pinned: order.pinned.filter((key) => key !== id),
    manual: order.manual.filter((key) => key !== id),
    hidden: order.hidden.filter((key) => key !== id),
    raised: order.raised.filter(([key]) => key !== id)
  }
}
