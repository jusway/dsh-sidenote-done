/**
 * Side-chat completion reminders, shared by the source-session row dot and the
 * conversation-header dot: one derivation over the Host Session list and its
 * completion-unread status records.
 *
 * A side chat is a Session whose durable origin is 'side' and whose parentId
 * is its source Session. Only a normally finished, still unread side chat
 * counts. A side chat is acknowledged when its dot is clicked or when its
 * panel is actually shown in the expanded right sidebar. The local
 * acknowledgement is the same fallback the earlier external plugin used: it
 * keeps a dot from sticking when the Host mark is rejected, while a genuinely
 * newer completion (updatedAt moves forward) lights it again.
 */
import type { Context, SessionListSnapshot } from '../host/contracts.ts'

export interface CompletionRow {
  readonly id: string
  readonly title?: string
  readonly displayTitle?: string
  readonly updatedAt?: number
}

export interface CompletionStatus {
  readonly completionUnread?: boolean
  readonly completionFailed?: boolean
}

/** A normally finished turn that still counts as unread (failed turns stay quiet). */
export function isUnreadCompletion(status: CompletionStatus | undefined): boolean {
  return status?.completionUnread === true && status.completionFailed !== true
}

const EMPTY_ROWS: readonly CompletionRow[] = Object.freeze([])
const childIndexCache = new WeakMap<SessionListSnapshot, Map<string, CompletionRow[]>>()

/** Side-chat Sessions forked from one source Session, in list order. */
export function sideChildren(list: SessionListSnapshot | undefined | null, parentId: string): readonly CompletionRow[] {
  if (list === undefined || list === null || list.byId === undefined) return EMPTY_ROWS
  const byId = list.byId
  let index = childIndexCache.get(list)
  if (index === undefined) {
    index = new Map()
    for (const id in byId) {
      const row = byId[id]
      if (row === undefined || row.origin !== 'side') continue
      if (typeof row.parentId !== 'string' || row.parentId === '') continue
      let bucket = index.get(row.parentId)
      if (bucket === undefined) {
        bucket = []
        index.set(row.parentId, bucket)
      }
      bucket.push({ ...row, id })
    }
    childIndexCache.set(list, index)
  }
  return index.get(parentId) ?? EMPTY_ROWS
}

// ── Local read acknowledgement (fallback for an unavailable/rejected Host mark) ──

/** Kept from the external plugin so existing acknowledgements survive the fork. */
const SEEN_PREFIX = 'dsh-sidenote-done:seen:v1:'
const seenMemory = new Map<string, number>()
let seenVersion = 0
const seenListeners = new Set<() => void>()

/** Subscription pair for useSyncExternalStore: both dots hide together. */
export function subscribeSeen(listener: () => void): () => void {
  seenListeners.add(listener)
  return () => { seenListeners.delete(listener) }
}

export function getSeenVersion(): number {
  return seenVersion
}

export function seenAt(childId: string): number | undefined {
  let stored: number | undefined
  try {
    const raw = localStorage.getItem(SEEN_PREFIX + childId)
    if (raw !== null) {
      const value = Number(raw)
      if (Number.isFinite(value)) stored = value
    }
  } catch { /* storage disabled */ }
  const memory = seenMemory.get(childId)
  if (stored === undefined) return memory
  if (memory === undefined) return stored
  return Math.max(stored, memory)
}

export function markSideChatSeen(childId: string, at: number): void {
  seenMemory.set(childId, at)
  try { localStorage.setItem(SEEN_PREFIX + childId, String(at)) } catch { /* memory still hides it for this page */ }
  seenVersion += 1
  for (const listener of [...seenListeners]) listener()
}

/** Unread, normally completed side chats, newest completion first. */
export function finishedSideChats(
  rows: readonly CompletionRow[],
  statuses: ReadonlyMap<string, CompletionStatus> | undefined,
  archived: ReadonlySet<string>,
): readonly CompletionRow[] {
  const finished: CompletionRow[] = []
  for (const row of rows) {
    if (archived.has(row.id)) continue
    const status = statuses?.get(row.id)
    // Only a normal completion: a failed or cancelled turn stays quiet.
    if (!isUnreadCompletion(status)) continue
    const seen = seenAt(row.id)
    if (seen !== undefined && (row.updatedAt ?? 0) <= seen) continue
    finished.push(row)
  }
  finished.sort((left, right) => (right.updatedAt ?? 0) - (left.updatedAt ?? 0))
  return finished
}

/** Durable title first, list display title second, the local side label last. */
export function sideChatTitle(row: CompletionRow, fallback: string): string {
  const title = typeof row.title === 'string' && row.title !== ''
    ? row.title
    : typeof row.displayTitle === 'string' && row.displayTitle !== '' ? row.displayTitle : fallback
  return title.length > 48 ? title.slice(0, 47) + '…' : title
}

// ── Host reading acknowledgement ─────────────────────────────────────────────

interface StatusWriterFace {
  mark?(sessionId: string, unread: boolean): Promise<void> | void
}

function statusWriter(ctx: Context): StatusWriterFace | undefined {
  try {
    const dedicated = ctx.get('uiSession.sessionStatus') as StatusWriterFace | undefined
    if (dedicated !== undefined && dedicated !== null && typeof dedicated.mark === 'function') return dedicated
  } catch { /* fall through to the legacy face */ }
  try {
    const legacy = (ctx.get('uiSession') as { sessionStatus?: StatusWriterFace } | undefined)?.sessionStatus
    if (legacy !== undefined && legacy !== null && typeof legacy.mark === 'function') return legacy
  } catch { /* neither face is available */ }
  return undefined
}

/** Tell the Host this side chat has been seen (unread = false). */
export function markSideChatRead(ctx: Context, childId: string): void {
  const face = statusWriter(ctx)
  const mark = face?.mark
  if (face === undefined || typeof mark !== 'function') {
    console.warn('[dsh-sidenote] uiSession.sessionStatus is unavailable; the Host reading record was left unchanged.')
    return
  }
  try {
    const pending = mark.call(face, childId, false) as Promise<void> | undefined
    if (pending !== undefined && typeof pending.catch === 'function') {
      pending.catch((cause: unknown) => { console.warn('[dsh-sidenote] marking the side chat read failed:', cause) })
    }
  } catch (cause) {
    console.warn('[dsh-sidenote] marking the side chat read failed:', cause)
  }
}
