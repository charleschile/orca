import { useCallback, useLayoutEffect, useRef } from 'react'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { isImeCompositionKeyDown } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import {
  AGENT_SESSION_CONVERSATION_NAME_MAX_LENGTH,
  normalizeAgentSessionConversationName
} from '../../../../../../shared/agent-session/conversation-naming/agent-session-conversation-name'

export function ChatNameEditor({
  name,
  finish
}: {
  name: string
  finish: (name: string | null) => void
}) {
  const t = useTranslate()
  const input = useRef<HTMLInputElement>(null)
  const finished = useRef(false)
  const commit = useCallback(
    (save: boolean) => {
      if (finished.current) {
        return
      }
      finished.current = true
      const value = save ? normalizeAgentSessionConversationName(input.current?.value) : null
      finish(value === name ? null : value)
    },
    [name, finish]
  )

  useLayoutEffect(() => {
    input.current?.focus({ preventScroll: true })
    input.current?.select()
  }, [])

  // A tab restoring composer focus is not an instruction to commit this edit.
  useLayoutEffect(() => {
    const outside = (event: PointerEvent) => {
      if (event.target !== input.current) {
        commit(true)
      }
    }
    document.addEventListener('pointerdown', outside, true)
    return () => document.removeEventListener('pointerdown', outside, true)
  }, [commit])

  return (
    <Input
      ref={input}
      aria-label={t('sidebar.chats.rename', 'Rename chat')}
      defaultValue={name}
      maxLength={AGENT_SESSION_CONVERSATION_NAME_MAX_LENGTH}
      className="h-7 min-w-0"
      onBlur={() => {
        requestAnimationFrame(() => {
          if (
            !finished.current &&
            document.hasFocus() &&
            !document.querySelector('[aria-modal="true"]')
          ) {
            input.current?.focus({ preventScroll: true })
          }
        })
      }}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (isImeCompositionKeyDown(event)) {
          return
        }
        if (event.key === 'Enter' || event.key === 'Escape') {
          event.preventDefault()
          commit(event.key === 'Enter')
        } else if (event.key === 'Tab') {
          commit(true)
        }
      }}
    />
  )
}
