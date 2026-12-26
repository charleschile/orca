import { useRef, useState, type SyntheticEvent } from 'react'
import { ArrowDownWideNarrow, Eye, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { useChatOrder } from './use-chat-order'

const stop = (event: SyntheticEvent) => event.stopPropagation()

async function createChat(workspace: string, host: ExecutionHostId, t: Translate) {
  try {
    const { startThread } = await import('../../threads/start-thread')
    await startThread({ id: workspace, hostId: host }, () => false, 'chat')
  } catch (error) {
    toast.error(
      error instanceof Error
        ? error.message
        : t('sidebar.chats.failed', 'Could not open a new chat.')
    )
  }
}

export function NewWorkspaceChat({
  workspace,
  host,
  disabled,
  reserveDelete
}: {
  workspace: string
  host: ExecutionHostId
  disabled: boolean
  reserveDelete: boolean
}) {
  const t = useTranslate()
  const { order, update } = useChatOrder(host, workspace)
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const label = t('sidebar.chats.new', 'New chat in this workspace')
  async function launch() {
    if (pending.current) {
      return
    }
    pending.current = true
    setBusy(true)
    await createChat(workspace, host, t)
    pending.current = false
    setBusy(false)
  }
  const button = (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost-muted-inset"
          size="icon-xs"
          className={cn('shrink-0', reserveDelete && 'me-6')}
          data-workspace-new-chat={workspace}
          data-workspace-board-preserve-open=""
          disabled={disabled || busy}
          aria-label={label}
          aria-busy={busy}
          onPointerDown={stop}
          onMouseDown={stop}
          onDoubleClick={stop}
          onClick={(event) => {
            event.stopPropagation()
            void launch()
          }}
        >
          <Plus className="size-4" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
  if (!(order.hidden.length || order.manual.length || order.raised.length)) {
    return button
  }
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <span className="inline-flex shrink-0" data-worktree-context-menu-scope="chat-settings">
          {button}
        </span>
      </ContextMenuTrigger>
      <ContextMenuContent onClick={stop} onPointerDown={stop}>
        {order.hidden.length > 0 && (
          <ContextMenuItem onSelect={() => update((current) => ({ ...current, hidden: [] }))}>
            <Eye />
            {t('sidebar.chats.restore', 'Show hidden chats')}
          </ContextMenuItem>
        )}
        {(order.manual.length > 0 || order.raised.length > 0) && (
          <ContextMenuItem
            onSelect={() => update((current) => ({ ...current, manual: [], raised: [] }))}
          >
            <ArrowDownWideNarrow />
            {t('sidebar.chats.recent', 'Sort unpinned chats by last conversation')}
          </ContextMenuItem>
        )}
      </ContextMenuContent>
    </ContextMenu>
  )
}
