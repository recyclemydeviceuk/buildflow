import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'
import {
  extendLeadNavContext,
  readLeadNavContext,
  type LeadNavContext,
  type LeadNavState,
} from '../../utils/leadNavigation'

interface LeadPrevNextNavProps {
  leadId: string
  /** List path the Back button returns to — carried along so it keeps working. */
  from: string
}

// ‹ Prev · 3 of 120 · Next › — steps through the Leads list the lead was
// opened from without leaving the detail page. Renders nothing when the lead
// wasn't opened from a list (see utils/leadNavigation.ts).
export default function LeadPrevNextNav({ leadId, from }: LeadPrevNextNavProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const navContextId = (location.state as LeadNavState | null)?.navContextId
  const [context, setContext] = useState<LeadNavContext | null>(() => readLeadNavContext(navContextId))
  const [busy, setBusy] = useState<'prev' | 'next' | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    setContext(readLeadNavContext(navContextId))
  }, [navContextId, leadId])

  const index = context ? context.entries.findIndex((entry) => entry.id === leadId) : -1
  if (!context || index === -1) return null

  const prevEntry = context.entries[index - 1] ?? null
  const nextEntry = context.entries[index + 1] ?? null
  const canGoPrev = Boolean(prevEntry) || context.firstPage > 1
  const canGoNext = Boolean(nextEntry) || context.lastPage < context.totalPages
  const position = (context.firstPage - 1) * context.limit + index + 1

  const go = async (direction: 'prev' | 'next') => {
    if (busy) return
    let current = context
    let target = direction === 'next' ? nextEntry : prevEntry

    if (!target) {
      // Ran off the loaded part of the list — fetch the neighbouring page.
      setBusy(direction)
      try {
        const result = await extendLeadNavContext(current, direction)
        current = result.context
        if (!mountedRef.current) return
        setContext(current)
        const currentIndex = current.entries.findIndex((entry) => entry.id === leadId)
        target = current.entries[direction === 'next' ? currentIndex + 1 : currentIndex - 1] ?? null
      } catch (error) {
        console.error('Failed to load more leads for navigation:', error)
      } finally {
        if (mountedRef.current) setBusy(null)
      }
    }

    // Don't yank the user somewhere if they already left this page.
    if (!target || !mountedRef.current) return
    // replace: stepping through leads shouldn't pile up history entries — the
    // browser Back button still returns straight to the list.
    navigate(`/leads/${target.id}`, {
      replace: true,
      state: { from, navContextId: current.contextId } satisfies LeadNavState,
    })
  }

  const buttonClass =
    'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-bold text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white transition-colors'

  return (
    <div className="flex items-center gap-1.5 shrink-0" aria-label="Lead navigation">
      <button
        type="button"
        onClick={() => void go('prev')}
        disabled={!canGoPrev || busy !== null}
        title={prevEntry ? `Previous lead: ${prevEntry.name}` : canGoPrev ? 'Previous lead' : 'This is the first lead in the list'}
        aria-label="Previous lead"
        className={buttonClass}
      >
        {busy === 'prev' ? <Loader2 size={13} className="animate-spin" /> : <ChevronLeft size={13} />}
        Prev
      </button>
      <span className="px-1 text-[11px] font-semibold text-[#64748B] tabular-nums whitespace-nowrap">
        {context.total > 0 ? `${position} of ${context.total}` : position}
      </span>
      <button
        type="button"
        onClick={() => void go('next')}
        disabled={!canGoNext || busy !== null}
        title={nextEntry ? `Next lead: ${nextEntry.name}` : canGoNext ? 'Next lead' : 'This is the last lead in the list'}
        aria-label="Next lead"
        className={buttonClass}
      >
        Next
        {busy === 'next' ? <Loader2 size={13} className="animate-spin" /> : <ChevronRight size={13} />}
      </button>
    </div>
  )
}
