import { useEffect, useRef, useState } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { ArchiveRestore, EyeOff, Pencil, Pin, PinOff, Trash2 } from 'lucide-react'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { ChatPinButton } from './ChatPinButton'
import { ChatNameEditor } from './ChatNameEditor'
import type { ChatRow } from './chat-order'

type ChatRowActions = {
  open: () => void
  rename: (name: string) => void
  pin: () => void
  hide: () => void
  remove: () => void
}

export function WorkspaceChatRow({
  row,
  pinned,
  selected,
  actions
}: {
  row: ChatRow
  pinned: boolean
  selected: boolean
  actions: ChatRowActions
}) {
  const t = useTranslate()
  const name = row.name || t('sidebar.chats.untitled', 'New chat')
  const pinLabel = pinned ? t('sidebar.chats.unpin', 'Unpin') : t('sidebar.chats.pin', 'Pin')
  const [editing, setEditing] = useState<string | null>(null)
  const click = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const cancelClick = () => clearTimeout(click.current)
  useEffect(() => cancelClick, [])
  const edit = () => {
    cancelClick()
    setEditing(name)
  }
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: row.id,
    disabled: editing !== null,
    transition: { duration: 180, easing: 'ease-out' }
  })

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'relative flex h-8 min-w-0 items-center rounded-md motion-reduce:!transition-none',
        isDragging && 'opacity-0'
      )}
      style={{ transform: transform ? `translateY(${transform.y}px)` : undefined, transition }}
      data-workspace-chat={row.id}
      data-pinned={pinned}
      data-closed={!row.tabId}
      data-dragging={isDragging || undefined}
    >
      {editing !== null ? (
        <ChatNameEditor
          name={editing}
          finish={(value) => {
            setEditing(null)
            if (value) {
              actions.rename(value)
            }
          }}
        />
      ) : (
        <ContextMenu>
          <ContextMenuTrigger asChild>
            <div
              className={cn(
                'group/chat flex h-full w-full min-w-0 items-center rounded-md pe-1',
                selected ? 'bg-worktree-sidebar-accent' : 'hover:bg-worktree-sidebar-accent'
              )}
            >
              <button
                {...attributes}
                {...listeners}
                type="button"
                title={name}
                aria-label={name}
                aria-current={selected || undefined}
                data-current={selected || undefined}
                draggable={false}
                className={cn(
                  'flex h-full min-w-0 flex-1 touch-none items-center rounded-md ps-2 pe-1 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-worktree-sidebar-ring',
                  isDragging ? 'cursor-grabbing text-popover-foreground' : 'cursor-pointer',
                  selected
                    ? 'font-medium text-worktree-sidebar-accent-foreground'
                    : row.tabId
                      ? 'text-foreground/85'
                      : 'text-muted-foreground'
                )}
                onMouseDown={(event) => {
                  if (event.button === 0) {
                    // Do not let the draggable workspace card claim this gesture.
                    event.preventDefault()
                    cancelClick()
                  }
                }}
                onClick={(event) => {
                  cancelClick()
                  if (!event.detail) {
                    actions.open()
                  } else if (event.detail === 1) {
                    click.current = setTimeout(actions.open, 280)
                  }
                }}
                onDoubleClick={edit}
                onContextMenu={cancelClick}
                onKeyDown={(event) => {
                  if (event.key === 'F2') {
                    event.preventDefault()
                    edit()
                  } else {
                    listeners?.onKeyDown?.(event)
                  }
                }}
              >
                <span className="truncate">{name}</span>
              </button>
              <ChatPinButton
                name={name}
                pinned={pinned}
                onPointerDown={cancelClick}
                onPin={actions.pin}
              />
            </div>
          </ContextMenuTrigger>
          <ContextMenuContent onCloseAutoFocus={(event) => event.preventDefault()}>
            {!row.tabId && (
              <ContextMenuItem onSelect={actions.open}>
                <ArchiveRestore />
                {t('sidebar.chats.reopen', 'Reopen chat')}
              </ContextMenuItem>
            )}
            <ContextMenuItem onSelect={actions.pin}>
              {pinned ? <PinOff /> : <Pin />}
              {pinLabel}
            </ContextMenuItem>
            <ContextMenuItem onSelect={edit}>
              <Pencil />
              {t('sidebar.chats.rename', 'Rename chat')}
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem onSelect={actions.hide}>
              <EyeOff />
              {t('sidebar.chats.hide', 'Hide')}
            </ContextMenuItem>
            <ContextMenuItem variant="destructive" onSelect={actions.remove}>
              <Trash2 />
              {t('chats.delete.action', 'Delete')}
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
      )}
    </div>
  )
}
