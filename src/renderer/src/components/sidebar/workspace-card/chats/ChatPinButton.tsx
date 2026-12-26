import { Pin } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'

// Moving between sortable groups remounts the row, including its focused button.
function retainPinFocus(button: HTMLButtonElement) {
  const list = button.closest('[data-workspace-chats]')
  const id = button.closest<HTMLElement>('[data-workspace-chat]')?.dataset.workspaceChat
  if (!list || !id || document.activeElement !== button) {
    return
  }
  requestAnimationFrame(() => {
    if (!button.isConnected && document.activeElement === document.body) {
      list
        .querySelector<HTMLButtonElement>(
          `[data-workspace-chat="${CSS.escape(id)}"] [data-workspace-chat-pin]`
        )
        ?.focus()
    }
  })
}

export function ChatPinIcon({ pinned }: { pinned: boolean }) {
  return (
    <Pin
      aria-hidden
      className={cn(
        'size-3.5',
        pinned
          ? 'fill-current'
          : 'opacity-40 transition-opacity group-hover/chat:opacity-100 group-focus-within/chat:opacity-100'
      )}
    />
  )
}

export function ChatPinButton({
  name,
  pinned,
  onPin,
  onPointerDown
}: {
  name: string
  pinned: boolean
  onPin: () => void
  onPointerDown?: () => void
}) {
  const t = useTranslate()
  const label = pinned ? t('sidebar.chats.unpin', 'Unpin') : t('sidebar.chats.pin', 'Pin')
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost-on-accent-inset"
          size="icon-xs"
          data-workspace-chat-pin=""
          data-workspace-board-preserve-open=""
          aria-label={`${label} ${name}`}
          aria-pressed={pinned}
          onPointerDown={onPointerDown}
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => {
            if (event.detail === 0) {
              retainPinFocus(event.currentTarget)
            }
            onPin()
          }}
        >
          <ChatPinIcon pinned={pinned} />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
