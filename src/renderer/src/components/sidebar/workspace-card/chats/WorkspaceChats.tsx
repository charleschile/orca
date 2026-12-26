import { useState, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type Modifier
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy
} from '@dnd-kit/sortable'
import { toast } from 'sonner'
import { usePrefersReducedMotion } from '@/hooks/theme/usePrefersReducedMotion'
import { useTranslate } from '@/i18n/use-translate'
import { useDeleteOrcaChat } from '@/lib/agent-session/chat-deletion/orca-chat-delete'
import { useWorktreeAgentActivation } from '@/lib/agent-session/open/use-worktree-agent-activation'
import { openAiVaultSessionLazily } from '@/lib/agent-session/open/open-ai-vault-session-lazily'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { appStoreActions } from '@/store/actions'
import { chatPaneKey } from '../../../../../../shared/agent-session/view/structured-agent-session-projection'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { Worktree } from '../../../../../../shared/worktree/types'
import { forgetChat, togglePin, type ChatRow } from './chat-order'
import { useWorkspaceChats } from './use-workspace-chats'
import { ChatPinIcon } from './ChatPinButton'
import { WorkspaceChatRow } from './WorkspaceChatRow'

const vertical: Modifier[] = [({ transform }) => ({ ...transform, x: 0 })]
const withinList: CollisionDetection = (args) => {
  const point = args.pointerCoordinates
  if (point) {
    const bounds = args.droppableContainers
      .find(({ id }) => id === args.active.id)
      ?.node.current?.closest('[data-workspace-chats]')
      ?.getBoundingClientRect()
    if (
      bounds &&
      (point.y < bounds.top ||
        point.y > bounds.bottom ||
        point.x < bounds.left ||
        point.x > bounds.right)
    ) {
      return []
    }
  }
  return closestCenter(args)
}
const stop = (event: SyntheticEvent) => event.stopPropagation()

export function WorkspaceChats({
  worktree,
  host,
  active
}: {
  worktree: Worktree
  host: ExecutionHostId
  active: boolean
}) {
  const chats = useWorkspaceChats(worktree, host, active)
  return chats.pinned.length || chats.regular.length ? (
    <ChatList key={chats.key} workspace={worktree.id} host={host} chats={chats} />
  ) : null
}

function ChatList({
  workspace,
  host,
  chats
}: {
  workspace: string
  host: ExecutionHostId
  chats: ReturnType<typeof useWorkspaceChats>
}) {
  const t = useTranslate()
  const activate = useWorktreeAgentActivation(workspace, host)
  const deleteChat = useDeleteOrcaChat()
  const { update, selected } = chats
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] }
    })
  )
  const reduceMotion = usePrefersReducedMotion()
  const [drag, setDrag] = useState<{
    pinned: ChatRow[]
    regular: ChatRow[]
    row: ChatRow
    isPinned: boolean
  } | null>(null)
  const { pinned, regular } = drag ?? chats
  function drop({ active, over }: DragEndEvent) {
    setDrag(null)
    if (!over || over.id === active.id) {
      return
    }
    const isPinned = pinned.some((item) => item.id === active.id)
    const group = isPinned ? pinned : regular
    const from = group.findIndex((item) => item.id === active.id)
    const to = group.findIndex((item) => item.id === over.id)
    if (from === -1 || to === -1) {
      return
    }
    const ids = arrayMove(group, from, to).map((item) => item.id)
    update((order) =>
      isPinned ? { ...order, pinned: ids } : { ...order, manual: ids, raised: [] }
    )
  }

  function open(row: ChatRow) {
    if (row.tabId) {
      activate(row.tabId, chatPaneKey(row.id))
    } else {
      void openAiVaultSessionLazily({
        executionHostId: host,
        structuredSession: { sessionId: row.id, workspaceId: workspace }
      })
    }
  }

  function rename(row: ChatRow, name: string) {
    if (row.tabId) {
      appStoreActions.setTabCustomTitle(row.tabId, name)
      return
    }
    const target = structuredAgentSessionTargetForHost(host)
    const failed = () =>
      toast.error(t('components.tab.bar.chatRename.failed', "Couldn't rename this chat"))
    if (target) {
      void callRuntimeRpc(target, 'agentSession.rename', { sessionId: row.id, name }).catch(failed)
    } else {
      failed()
    }
  }

  function hide(id: string) {
    update((order) => ({ ...order, hidden: [...order.hidden, id] }))
    toast(t('sidebar.chats.hidden', 'Chat hidden from this workspace'), {
      action: {
        label: t('sidebar.chats.undo', 'Undo'),
        onClick: () =>
          update((order) => ({ ...order, hidden: order.hidden.filter((key) => key !== id) }))
      }
    })
  }

  async function remove(id: string) {
    if (await deleteChat({ hostId: host, sessionId: id })) {
      update((order) => forgetChat(order, id))
    }
  }

  function group(rows: ChatRow[], isPinned: boolean) {
    return rows.length ? (
      <SortableContext items={rows} strategy={verticalListSortingStrategy}>
        {rows.map((row) => (
          <WorkspaceChatRow
            key={row.id}
            row={row}
            pinned={isPinned}
            selected={!!row.tabId && row.tabId === selected}
            actions={{
              open: () => open(row),
              rename: (name) => rename(row, name),
              pin: () => update((order) => togglePin(order, row.id, Date.now(), regular)),
              hide: () => hide(row.id),
              remove: () => void remove(row.id)
            }}
          />
        ))}
      </SortableContext>
    ) : null
  }

  return (
    <div
      className="flex min-w-0 flex-col gap-0.5 ps-1"
      data-worktree-context-menu-scope="chat"
      data-workspace-chats={workspace}
      onPointerDown={stop}
      onMouseDown={stop}
      onClick={stop}
      onDoubleClick={stop}
      onDragStart={(event) => {
        event.stopPropagation()
        event.preventDefault()
      }}
    >
      <DndContext
        sensors={sensors}
        modifiers={vertical}
        collisionDetection={withinList}
        onDragStart={({ active }) => {
          const pin = pinned.find((item) => item.id === active.id)
          const row = pin ?? regular.find((item) => item.id === active.id)
          if (row) {
            setDrag({ pinned, regular, row, isPinned: !!pin })
          }
        }}
        onDragCancel={() => setDrag(null)}
        onDragEnd={drop}
      >
        {group(pinned, true)}
        {group(regular, false)}
        {createPortal(
          <DragOverlay
            className="pointer-events-none"
            dropAnimation={reduceMotion ? null : { duration: 180, easing: 'ease-out' }}
          >
            {drag && (
              <div
                aria-hidden
                className="flex h-full items-center gap-1 rounded-md bg-popover ps-2 pe-1 text-sm font-medium text-popover-foreground shadow-floating ring-1 ring-border"
              >
                <span className="flex-1 truncate">
                  {drag.row.name || t('sidebar.chats.untitled', 'New chat')}
                </span>
                <span className="inline-flex size-6 shrink-0 items-center justify-center">
                  <ChatPinIcon pinned={drag.isPinned} />
                </span>
              </div>
            )}
          </DragOverlay>,
          document.body
        )}
      </DndContext>
    </div>
  )
}
