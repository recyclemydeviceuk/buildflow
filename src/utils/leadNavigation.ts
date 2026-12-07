import { leadsAPI } from '../api/leads'

// Previous / Next navigation between lead detail pages.
//
// When a lead is opened from a Leads list (My Leads, Failed, Future),
// LeadList saves the ordered leads the user was looking at — plus the query
// that produced them — as a "navigation context" in sessionStorage. The detail
// page then walks that list with its ‹ › arrows. When the user runs off either
// end of what was loaded, the next / previous page is fetched with the exact
// same filters, so the arrows keep going through the whole filtered list.
//
// The context id also travels in router state, so the arrows only show when
// the lead really was opened from the list (not from the dashboard, a
// follow-up, a reminder…), and survive a hard refresh (history.state persists).

export type LeadNavEntry = { id: string; name: string }

export type LeadNavContext = {
  contextId: string
  /** List path the lead was opened from, e.g. /leads or /leads/failed. */
  source: string
  /** Leads in the order the list showed them (pages firstPage..lastPage). */
  entries: LeadNavEntry[]
  /** Query params of the list request, without `page`. */
  params: Record<string, string>
  limit: number
  firstPage: number
  lastPage: number
  totalPages: number
  total: number
  ts: number
}

export type LeadNavState = { from?: string; navContextId?: string }

const STORAGE_KEY = 'buildflow:lead-nav-context'
const CONTEXT_TTL_MS = 12 * 60 * 60 * 1000 // a working day; stale contexts are dropped

export const createLeadNavContext = (
  input: Omit<LeadNavContext, 'contextId' | 'ts'>
): LeadNavContext => {
  const { page: _page, ...params } = input.params
  return {
    ...input,
    params,
    contextId: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    ts: Date.now(),
  }
}

export const saveLeadNavContext = (context: LeadNavContext) => {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ...context, ts: Date.now() }))
  } catch {
    // Quota exceeded etc. — the arrows simply won't show; nothing else breaks.
  }
}

export const readLeadNavContext = (contextId: string | undefined | null): LeadNavContext | null => {
  if (!contextId) return null
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as LeadNavContext
    if (!parsed || parsed.contextId !== contextId || !Array.isArray(parsed.entries)) return null
    if (typeof parsed.ts !== 'number' || Date.now() - parsed.ts > CONTEXT_TTL_MS) return null
    return parsed
  } catch {
    return null
  }
}

/**
 * Loads the page after `lastPage` (direction 'next') or before `firstPage`
 * (direction 'prev') with the list's own filters and merges it into the
 * context. Leads already in the context are skipped, so a list that shifted
 * slightly in the meantime (e.g. a lead was edited and re-sorted) never
 * produces duplicates. Keeps paging past pages that add nothing new.
 * Returns the updated context and how many new entries were added.
 */
export const extendLeadNavContext = async (
  context: LeadNavContext,
  direction: 'next' | 'prev'
): Promise<{ context: LeadNavContext; added: number }> => {
  let next = context
  const MAX_PAGES_PER_STEP = 5

  for (let attempt = 0; attempt < MAX_PAGES_PER_STEP; attempt += 1) {
    const page = direction === 'next' ? next.lastPage + 1 : next.firstPage - 1
    if (page < 1 || page > next.totalPages) break

    const response = await leadsAPI.getLeads({ ...next.params, page: String(page), limit: String(next.limit) })
    if (!response.success) break

    const known = new Set(next.entries.map((entry) => entry.id))
    const fresh = response.data
      .filter((lead) => !known.has(lead._id))
      .map((lead) => ({ id: lead._id, name: lead.name }))

    next = {
      ...next,
      entries: direction === 'next' ? [...next.entries, ...fresh] : [...fresh, ...next.entries],
      firstPage: direction === 'prev' ? page : next.firstPage,
      lastPage: direction === 'next' ? page : next.lastPage,
      totalPages: Math.max(response.pagination.pages, direction === 'next' ? page : next.lastPage),
      total: response.pagination.total,
    }

    if (fresh.length > 0) {
      saveLeadNavContext(next)
      return { context: next, added: fresh.length }
    }
  }

  saveLeadNavContext(next)
  return { context: next, added: 0 }
}
