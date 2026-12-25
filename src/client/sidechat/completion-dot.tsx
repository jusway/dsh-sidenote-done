/**
 * The two completion-unread dots: the source Session row's trailing seat and
 * the conversation header utilities, in that order. Both read the same
 * finished-side-chat derivation and share one acknowledgement, so they light
 * and clear together. A dot click acknowledges the newest unread chat; in
 * addition, SideChatPanel acknowledges each chat as soon as its panel is
 * actually displayed (expanded sidebar or floating), without a click.
 */
import { useMemo, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import type { Context } from '../host/contracts.ts'
import { sessionStatusSource } from '../host/chat.ts'
import { useLocaleTick } from '../locale-tick.ts'
import { t } from '../locales.ts'
import {
  finishedSideChats,
  getSeenVersion,
  markSideChatRead,
  markSideChatSeen,
  sideChatTitle,
  sideChildren,
  subscribeSeen,
  type CompletionRow,
  type CompletionStatus,
} from './completion.ts'
import { clearCompletionReveals, openFinishedSideChat } from './completion-reveal.ts'
import css from './completion-dot.module.css'

const EMPTY_ARCHIVED: readonly string[] = Object.freeze([])
const EMPTY_STATUSES: ReadonlyMap<string, CompletionStatus> = new Map()
const NOOP_SUBSCRIBE = (_listener: () => void): (() => void) => () => {}
const GET_EMPTY_STATUSES = (): ReadonlyMap<string, CompletionStatus> => EMPTY_STATUSES
const GET_EMPTY_ARCHIVED = (): readonly string[] => EMPTY_ARCHIVED

/** One hook set for both dots: live Session list, completion status, archive filter, local seen. */
function useCompletionData(ctx: Context, sessionId: string): { finished: readonly CompletionRow[], archived: ReadonlySet<string> } {
  const list = useSyncExternalStore(
    (notify) => ctx.sessions.list.subscribe(notify),
    () => ctx.sessions.list.getSnapshot(),
  )
  const statusSource = sessionStatusSource(ctx)
  const statuses = useSyncExternalStore<ReadonlyMap<string, CompletionStatus>>(
    statusSource === undefined ? NOOP_SUBSCRIBE : (notify) => statusSource.subscribe(notify),
    statusSource === undefined ? GET_EMPTY_STATUSES : () => statusSource.getSnapshot() as ReadonlyMap<string, CompletionStatus>,
  )
  const workspaceList = ctx.workspaces.list
  const archivedList = useSyncExternalStore<readonly string[]>(
    workspaceList === undefined ? NOOP_SUBSCRIBE : (notify) => workspaceList.subscribe(notify),
    workspaceList === undefined ? GET_EMPTY_ARCHIVED : () => workspaceList.getSnapshot().archivedSessionIds,
  )
  useSyncExternalStore(subscribeSeen, getSeenVersion)
  const rows = useMemo(() => sideChildren(list, sessionId), [list, sessionId])
  const archived = useMemo(() => new Set(archivedList), [archivedList])
  const finished = useMemo(() => finishedSideChats(rows, statuses, archived), [rows, statuses, archived])
  return { finished, archived }
}

function dotLabel(finished: readonly CompletionRow[]): string {
  const first = finished[0]!
  const title = sideChatTitle(first, t('tabBaseTitle'))
  return finished.length === 1 ? t('doneDotOne', { title }) : t('doneDotMany', { count: finished.length, title })
}

type DotSurface = 'trailing' | 'action' | 'header'

const SURFACE_CLASS: Record<DotSurface, string | undefined> = { trailing: css.row, action: css.action, header: css.header }

function CompletionDot({ ctx, sessionId, surface }: { ctx: Context; sessionId: string; surface: DotSurface }): ReactNode {
  useLocaleTick()
  const { finished, archived } = useCompletionData(ctx, sessionId)
  if (archived.has(sessionId) || finished.length === 0) return null
  const first = finished[0]!
  const label = dotLabel(finished)
  return (
    <button
      type="button"
      className={`${css.dot} ${SURFACE_CLASS[surface]}`}
      data-sidenote-done={surface}
      title={label}
      aria-label={label}
      onClick={(event) => {
        event.preventDefault()
        event.stopPropagation()
        markSideChatSeen(first.id, first.updatedAt ?? 0)
        markSideChatRead(ctx, first.id)
        openFinishedSideChat(ctx, sessionId, first.id)
      }}
    >
      <span className={css.core} aria-hidden="true" />
    </button>
  )
}

/**
 * Register the three open seats:
 * - trailing: the resting row-end dot; the host hides it while the row is hovered;
 * - action: the same dot in the row's hover action strip, so it stays clickable
 *   when the resting strip gives way to the row actions (DSH hides trailing
 *   icons on hover);
 * - header: the last utility beside the right-sidebar toggle.
 */
export function registerCompletionDots(ctx: Context): void {
  ctx.effect(() => () => { clearCompletionReveals() }, 'dsh-sidenote: completion dot reveals')
  const seats = [
    { name: 'sidebar.session.row.trailing', id: 'dsh-sidenote-done', order: 20, surface: 'trailing' },
    { name: 'sidebar.workspaces.session.row.action', id: 'dsh-sidenote-done-action', order: 50, surface: 'action' },
    { name: 'conversation.session.header.utilities', id: 'dsh-sidenote-done-header', order: 1000, surface: 'header' },
  ] as const
  for (const seat of seats) {
    try {
      ctx.slots.inject(seat.name, () => ctx.slots.register({
        name: seat.name,
        id: seat.id,
        order: seat.order,
        registrant: 'dsh-sidenote',
      }, (props: { sessionId?: string }) => props.sessionId === undefined
        ? null
        : <CompletionDot ctx={ctx} sessionId={props.sessionId} surface={seat.surface} />))
    } catch (error) {
      console.warn(`[dsh-sidenote] 完成绿点注册失败（${seat.name}）:`, error)
    }
  }
}
