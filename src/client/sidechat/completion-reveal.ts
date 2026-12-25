/**
 * Bring one finished side chat on screen when either completion dot is clicked.
 *
 * Opening a tab writes into the on-screen Session's saved layout, so a click
 * from another Session's row must first switch the main view and wait until
 * both the Conversation view and the right sidebar report the source Session.
 * `reopenSideChat` already knows how to focus an open tab for the child or
 * reopen the original child; this module only waits for the switch, retries the
 * navigation gap, and makes sure the column is expanded on the target.
 */
import type { Context, SidebarRightService } from '../host/contracts.ts'
import { currentSessionIdOf, renderedConversationSessionId } from '../host/currentSession.ts'
import { openSession } from '../host/navigation.ts'
import { focusNativeTab, sidebarRightOf } from '../host/sidebar.ts'
import { sideChatOpening } from './native.ts'
import { reopenSideChat, sideChatTabsOf } from './open.ts'

const RETRY_MS = 150
const RETRY_LIMIT = 20
const EXPAND_GAP_MS = 600

const pendingTimers = new Set<ReturnType<typeof setTimeout>>()

/** Cancel retries still waiting for a click that was answered by a reload. */
export function clearCompletionReveals(): void {
  for (const timer of pendingTimers) clearTimeout(timer)
  pendingTimers.clear()
}

/** Session the main view shows, from the list's ownership snapshot then the view marker. */
function mainViewSessionIdOf(ctx: Context): string {
  try {
    const snapshot = ctx.sessions.list.getSnapshot()
    if (snapshot.byId !== undefined) {
      for (const id in snapshot.byId) {
        const row = snapshot.byId[id]
        if (row !== undefined && row.retainedBy !== undefined && (row.retainedBy.mainView ?? 0) > 0) return id
      }
    }
  } catch { /* fall back to the rendered marker */ }
  return currentSessionIdOf(ctx)
}

/**
 * A sidebar write is safe only once navigation has reached the source Session:
 * the Conversation view names it, the list's main-view ownership names it, and
 * (when the host exposes it) the sidebar's mounted Session names it too.
 */
export function sessionSettled(ctx: Context, parentSessionId: string, sidebar: SidebarRightService): boolean {
  if (currentSessionIdOf(ctx) !== parentSessionId) return false
  if (mainViewSessionIdOf(ctx) !== parentSessionId) return false
  const shown = renderedConversationSessionId()
  if (shown !== '' && shown !== parentSessionId) return false
  const mounted = sidebar.mounted
  if (mounted !== undefined && typeof mounted.getSnapshot === 'function') {
    return mounted.getSnapshot() === parentSessionId
  }
  return true
}

/** The open tab already bound to one child, including an opening still mounting. */
function tabForChild(ctx: Context, parentSessionId: string, childId: string) {
  for (const tab of sideChatTabsOf(ctx, parentSessionId)) {
    if (tab.meta?.childId === childId || sideChatOpening(parentSessionId, tab.id)?.childId === childId) return tab
  }
  return undefined
}

export function openFinishedSideChat(ctx: Context, parentSessionId: string, childId: string): void {
  if (currentSessionIdOf(ctx) !== parentSessionId) {
    try { openSession(ctx, parentSessionId) } catch (cause) { console.warn('[dsh-sidenote] switching to the source session failed:', cause) }
  }
  let finished = false
  let opened = false
  let lastExpandAt = 0

  const schedule = (left: number): void => {
    if (finished) return
    const timer = setTimeout(() => {
      pendingTimers.delete(timer)
      step(left)
    }, RETRY_MS)
    pendingTimers.add(timer)
  }
  /** One attempt failed; retry while budget remains, then report the last reason once. */
  const miss = (left: number, message: string, cause?: unknown): void => {
    if (left > 0) { schedule(left - 1); return }
    finished = true
    if (cause !== undefined) console.warn('[dsh-sidenote] ' + message, cause)
    else console.warn('[dsh-sidenote] ' + message)
  }

  const expand = (sidebar: SidebarRightService): void => {
    try {
      if (sidebar.isExpanded() !== false) return
      const now = Date.now()
      if (now - lastExpandAt < EXPAND_GAP_MS) return
      lastExpandAt = now
      sidebar.toggleExpanded()
    } catch { /* the next attempt tries again */ }
  }

  const step = (left: number): void => {
    if (finished) return
    try {
      const sidebar = sidebarRightOf(ctx)
      if (sidebar === undefined) {
        miss(left, 'the right sidebar service is unavailable; the finished side chat was not shown.')
        return
      }
      if (!sessionSettled(ctx, parentSessionId, sidebar)) {
        miss(left, 'the view never settled on the source session; the finished side chat was not shown.')
        return
      }
      expand(sidebar)
      const target = tabForChild(ctx, parentSessionId, childId)
      if (target === undefined) {
        if (!opened) {
          let openedNow = false
          try { openedNow = reopenSideChat(ctx, parentSessionId, childId) } catch (cause) { miss(left, 'opening the finished side chat failed:', cause); return }
          if (!openedNow) {
            miss(left, 'the finished side chat could not be opened.')
            return
          }
          opened = true
        }
        miss(left, 'the side-chat tab opened but did not become ready in time.')
        return
      }
      let focused = false
      try { focused = sidebar.active?.()?.id === target.id } catch { focused = false }
      if (!focused) focusNativeTab(ctx, target.id)
      expand(sidebar)
      let nowFocused = false
      try { nowFocused = sidebar.active?.()?.id === target.id } catch { nowFocused = false }
      let expanded = true
      try { expanded = sidebar.isExpanded() !== false } catch { expanded = true }
      if (nowFocused && expanded) { finished = true; return }
      miss(left, 'the side-chat tab is open but did not focus in time.')
    } catch (cause) {
      miss(left, 'showing the finished side chat failed:', cause)
    }
  }

  step(RETRY_LIMIT)
}
