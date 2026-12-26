import { useCallback, useMemo } from 'react'
import { useAppViewExternalStore } from '@/store/retained-views/app-state-view'
import { useAppStoreEntry, useAppStoreFieldsWhen } from '@/store/use-app-store-keys'
import { selectFrontTab } from '@/store/slices/tabs/active-tab-selection'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import {
  getStructuredAgentSessionStatusFeed,
  type StructuredAgentSessionStatusFeedOwner
} from '@/runtime/native-chat/status/structured-agent-session-status-feed'
import { useWorktreeStructuredChatTabNames } from '@/runtime/native-chat/naming/structured-chat-name-observation'
import type { StructuredChatTabNames } from '@/runtime/native-chat/naming/structured-chat-tab-name'
import type { WorkspaceChat } from '@/runtime/native-chat/status/workspace-chat-index'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { Worktree } from '../../../../../../shared/worktree/types'
import { orderChats, type ChatRow } from './chat-order'
import { useChatOrder } from './use-chat-order'

const empty: readonly WorkspaceChat[] = []

function observeChats(feed: StructuredAgentSessionStatusFeedOwner | null, notify: () => void) {
  if (!feed) {
    return () => {}
  }
  const unsubscribe = feed.subscribe(notify)
  const deactivate = feed.activate()
  return () => {
    unsubscribe()
    deactivate()
  }
}

function mergeOpenTabs(
  saved: readonly WorkspaceChat[],
  names: StructuredChatTabNames,
  host: ExecutionHostId
) {
  const known = new Map<string, ChatRow>(saved.map((chat) => [chat.id, chat]))
  for (const [tab, { owner, savedName }] of names) {
    if (owner && owner !== host) {
      continue
    }
    const id = tab.entityId
    const previous = known.get(id)
    // A reopened tab's creation time belongs to the tab, not to the conversation.
    const createdAt = previous?.createdAt || tab.createdAt
    known.set(id, {
      id,
      name: savedName ?? previous?.name ?? null,
      createdAt,
      activityAt: previous?.activityAt || createdAt,
      tabId: tab.id
    })
  }
  return Array.from(known.values())
}

export function useWorkspaceChats(worktree: Worktree, host: ExecutionHostId, active: boolean) {
  const workspace = worktree.id
  const { key, order, update } = useChatOrder(host, workspace)
  const target = structuredAgentSessionTargetForHost(host)
  const feed = target && getStructuredAgentSessionStatusFeed(target)
  const subscribe = useCallback((notify: () => void) => observeChats(feed, notify), [feed])
  const saved = useAppViewExternalStore(
    subscribe,
    () => feed?.getWorkspaceChats(workspace) ?? empty
  )
  const tabs = useAppStoreEntry('unifiedTabsByWorktree', workspace)
  const names = useWorktreeStructuredChatTabNames(worktree, tabs, !!tabs?.length)
  const selected = useAppStoreFieldsWhen(
    active,
    [
      'activeView',
      'activeWorkspaceKey',
      'activeWorktreeId',
      'activeGroupIdByWorktree',
      'groupsByWorktree',
      'unifiedTabsByWorktree'
    ],
    (state) => selectFrontTab(state)?.id,
    undefined
  )
  const groups = useMemo(
    () => orderChats(mergeOpenTabs(saved, names, host), order),
    [saved, names, host, order]
  )
  return { ...groups, selected, key, order, update }
}
