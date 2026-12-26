import type { AgentSessionStatusEvent } from '../../../../../shared/agent-session/agent-session-wire'

export type WorkspaceChat = {
  id: string
  name: string | null
  createdAt: number
  activityAt: number
}

const empty: readonly WorkspaceChat[] = []
type Bucket = { rows: Map<string, WorkspaceChat>; snapshot?: readonly WorkspaceChat[] }

// One index per host. A status tick only invalidates its own workspace, even with years of history.
export class WorkspaceChatIndex {
  private readonly owners = new Map<string, string>()
  private readonly workspaces = new Map<string, Bucket>()

  read = (workspace: string): readonly WorkspaceChat[] => {
    const bucket = this.workspaces.get(workspace)
    if (!bucket) {
      return empty
    }
    return (bucket.snapshot ??= Array.from(bucket.rows.values()))
  }

  private remove(id: string): void {
    const owner = this.owners.get(id)
    if (!owner) {
      return
    }
    this.owners.delete(id)
    const bucket = this.workspaces.get(owner)
    if (bucket) {
      bucket.rows.delete(id)
      bucket.snapshot = undefined
      if (!bucket.rows.size) {
        this.workspaces.delete(owner)
      }
    }
  }

  private put(
    id: string,
    workspace: string,
    name: string | null,
    created?: number,
    activity?: number
  ): void {
    if (typeof id !== 'string' || !id || typeof workspace !== 'string' || !workspace) {
      return
    }
    if (this.owners.has(id) && this.owners.get(id) !== workspace) {
      this.remove(id)
    }
    let bucket = this.workspaces.get(workspace)
    if (!bucket) {
      this.workspaces.set(workspace, (bucket = { rows: new Map() }))
    }
    const previous = bucket.rows.get(id)
    const createdAt = created && Number.isFinite(created) ? created : (previous?.createdAt ?? 0)
    const activityAt = Math.max(
      createdAt,
      previous?.activityAt ?? 0,
      activity && Number.isFinite(activity) ? activity : 0
    )
    if (
      previous?.name === name &&
      previous.createdAt === createdAt &&
      previous.activityAt === activityAt
    ) {
      return
    }
    this.owners.set(id, workspace)
    bucket.rows.set(id, { id, name, createdAt, activityAt })
    bucket.snapshot = undefined
  }

  apply(event: AgentSessionStatusEvent, nameOf: (id: string) => string | null): void {
    if (event.type === 'removed' && Array.isArray(event.sessionIds)) {
      for (const id of event.sessionIds) {
        this.remove(id)
      }
    }
    const notes =
      event.type === 'snapshot'
        ? event.conversationNames
        : event.type === 'removed'
          ? event.closed
          : undefined
    if (Array.isArray(notes)) {
      for (const note of notes) {
        const id = note?.sessionId
        const workspace = note?.sidebar?.workspaceId ?? this.owners.get(id)
        if (workspace) {
          this.put(id, workspace, nameOf(id), note.sidebar?.createdAt, note.sidebar?.lastTurnAt)
        }
      }
    }
    const live =
      event.type === 'snapshot' ? event.sessions : event.type === 'status' ? [event.session] : []
    for (const session of live) {
      const { sessionId, workspaceId, status, updatedAt } = session
      this.put(sessionId, workspaceId, nameOf(sessionId), undefined, status ? updatedAt : undefined)
    }
  }
}
