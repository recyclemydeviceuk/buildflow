import { Fragment, useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, ChevronRight, Loader2, RefreshCw, XCircle } from 'lucide-react'
import {
  metaAPI,
  type MetaAdNode,
  type MetaAdsReport,
  type MetaCheck,
  type MetaMetrics,
  type MetaRecentLead,
  type MetaStatus,
} from '../api/meta'
import { dispositionLabel } from '../utils/dispositions'

const RANGES = [
  { label: '7 days', days: 7 },
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
]

const LEVELS = ['Campaign', 'Ad set', 'Ad']

const RESULT_LABELS: Record<string, { text: string; color: string }> = {
  created: { text: 'Added', color: '#15803D' },
  linked: { text: 'Matched to existing lead', color: '#1D4ED8' },
  repeat: { text: 'Already an older lead', color: '#B45309' },
  deleted: { text: 'Skipped: deleted before', color: '#64748B' },
  ignored: { text: 'Skipped: no phone number', color: '#64748B' },
}

const indiaDay = (offsetDays: number) =>
  new Date(Date.now() + 5.5 * 3_600_000 - offsetDays * 86_400_000).toISOString().slice(0, 10)

const when = (value?: string | null) =>
  value
    ? new Date(value).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Asia/Kolkata',
      })
    : 'Never'

const errorText = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback

const money = (value: number, currency: string) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(value)

const per = (spend: number, count: number, currency: string) => (spend > 0 && count > 0 ? money(spend / count, currency) : '–')

function MetricCells({ row, currency, bold }: { row: MetaMetrics; currency: string; bold?: boolean }) {
  const cell = `px-3 py-2 text-right text-xs tabular-nums whitespace-nowrap ${bold ? 'font-bold text-[#0F172A]' : 'text-[#334155]'}`
  return (
    <>
      <td className={`${cell} font-bold`}>{row.leads}</td>
      <td className={cell}>{row.contacted}</td>
      <td className={cell}>
        {row.qualified}
        {row.leads > 0 && <span className="text-[#64748B] font-medium"> ({Math.round((row.qualified / row.leads) * 100)}%)</span>}
      </td>
      <td className={cell}>{row.meetings}</td>
      <td className={cell}>{row.bookings}</td>
      <td className={cell}>{row.failed}</td>
      <td className={cell}>{row.spend > 0 ? money(row.spend, currency) : '–'}</td>
      <td className={cell}>{per(row.spend, row.leads, currency)}</td>
      <td className={cell}>{per(row.spend, row.qualified, currency)}</td>
    </>
  )
}

function AdRows({
  nodes,
  level,
  path,
  open,
  toggle,
  currency,
}: {
  nodes: MetaAdNode[]
  level: number
  path: string
  open: Set<string>
  toggle: (key: string) => void
  currency: string
}) {
  return (
    <>
      {nodes.map((node) => {
        const key = `${path}/${node.key}`
        const expandable = node.children.length > 0
        const isOpen = open.has(key)
        return (
          <Fragment key={key}>
            <tr className={`border-t border-[#F1F5F9] ${level === 0 ? 'bg-white' : 'bg-[#F8FAFC]'}`}>
              <td className="px-3 py-2 min-w-[260px]" style={{ paddingLeft: 12 + level * 22 }}>
                <button
                  type="button"
                  disabled={!expandable}
                  aria-expanded={expandable ? isOpen : undefined}
                  onClick={() => toggle(key)}
                  className="flex items-start gap-1.5 text-left disabled:cursor-default"
                >
                  <ChevronRight
                    size={14}
                    className={`mt-0.5 shrink-0 text-[#64748B] transition-transform ${isOpen ? 'rotate-90' : ''} ${expandable ? '' : 'invisible'}`}
                  />
                  <span>
                    <span className={`block text-xs text-[#0F172A] ${level === 0 ? 'font-bold' : 'font-semibold'}`}>{node.name}</span>
                    <span className="block text-[11px] text-[#64748B]">
                      {LEVELS[level]}
                      {node.id ? ` · ${node.id}` : ''}
                    </span>
                  </span>
                </button>
              </td>
              <MetricCells row={node} currency={currency} />
            </tr>
            {isOpen && (
              <AdRows nodes={node.children} level={level + 1} path={key} open={open} toggle={toggle} currency={currency} />
            )}
          </Fragment>
        )
      })}
    </>
  )
}

function Panel({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="bg-white rounded-lg border border-[#E2E8F0] shadow-sm overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#F1F5F9]">
        <h2 className="text-sm font-bold text-[#0F172A]">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

function Line({ ok, children }: { ok: boolean | null; children: React.ReactNode }) {
  const Icon = ok === null ? AlertTriangle : ok ? CheckCircle2 : XCircle
  const color = ok === null ? '#B45309' : ok ? '#15803D' : '#B91C1C'
  return (
    <li className="flex items-start gap-2 text-xs text-[#334155]">
      <Icon size={14} className="mt-0.5 shrink-0" style={{ color }} />
      <span className="min-w-0 break-words">{children}</span>
    </li>
  )
}

const buttonClass =
  'inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#CBD5E1] bg-white text-xs font-bold text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-60 disabled:cursor-not-allowed'

function RecentLead({ item }: { item: MetaRecentLead }) {
  const result = item.result ? RESULT_LABELS[item.result] : null
  const ad = [item.lead?.campaign, item.lead?.metaAdsetName, item.lead?.metaAdName].filter(Boolean).join(' › ')
  return (
    <tr className="border-t border-[#F1F5F9] align-top">
      <td className="px-4 py-2 text-xs text-[#334155] whitespace-nowrap">{when(item.metaCreatedAt || item.createdAt)}</td>
      <td className="px-4 py-2 text-xs">
        {item.lead ? (
          <Link to={`/leads/${item.lead._id}`} className="font-bold text-[#1D4ED8] hover:underline">
            {item.lead.name}
          </Link>
        ) : (
          <span className="text-[#64748B]">No lead</span>
        )}
        {ad && <span className="block text-[11px] text-[#64748B]">{ad}</span>}
      </td>
      <td className="px-4 py-2 text-xs text-[#334155]">{item.lead ? dispositionLabel(item.lead.disposition) : '–'}</td>
      <td className="px-4 py-2 text-xs font-semibold" style={{ color: result?.color || '#B45309' }}>
        {result?.text || (item.state === 'failed' ? 'Could not be read' : 'Waiting')}
        {!result && item.lastError && <span className="block font-normal text-[11px] text-[#64748B]">{item.lastError}</span>}
      </td>
    </tr>
  )
}

export default function MetaAds() {
  const [days, setDays] = useState(30)
  const [report, setReport] = useState<MetaAdsReport | null>(null)
  const [reportError, setReportError] = useState('')
  const [loadingReport, setLoadingReport] = useState(true)
  const [status, setStatus] = useState<MetaStatus | null>(null)
  const [statusError, setStatusError] = useState('')
  const [checks, setChecks] = useState<MetaCheck[] | null>(null)
  const [busy, setBusy] = useState<'check' | 'sync' | 'backfill' | null>(null)
  const [message, setMessage] = useState('')
  const [open, setOpen] = useState<Set<string>>(new Set())

  const loadStatus = useCallback(async () => {
    try {
      setStatus((await metaAPI.getStatus()).data)
      setStatusError('')
    } catch (err) {
      setStatusError(errorText(err, 'Could not load the Meta connection status.'))
    }
  }, [])

  const loadReport = useCallback(async (range: number, isCurrent: () => boolean = () => true) => {
    setLoadingReport(true)
    try {
      const res = await metaAPI.getAds(indiaDay(range - 1), indiaDay(0))
      if (!isCurrent()) return
      setReport(res.data)
      setReportError('')
    } catch (err) {
      if (isCurrent()) setReportError(errorText(err, 'Could not load ad performance.'))
    } finally {
      if (isCurrent()) setLoadingReport(false)
    }
  }, [])

  useEffect(() => {
    let current = true
    void loadReport(days, () => current)
    return () => {
      current = false
    }
  }, [days, loadReport])

  useEffect(() => {
    void loadStatus()
    const timer = window.setInterval(() => void loadStatus(), 30_000)
    return () => window.clearInterval(timer)
  }, [loadStatus])

  const backfilling = Boolean(status?.backfill?.running)
  useEffect(() => {
    if (!backfilling) return
    const timer = window.setInterval(() => void loadStatus(), 3_000)
    return () => window.clearInterval(timer)
  }, [backfilling, loadStatus])

  const run = async (kind: 'check' | 'sync' | 'backfill') => {
    setBusy(kind)
    setMessage('')
    try {
      if (kind === 'check') setChecks((await metaAPI.check()).data)
      if (kind === 'sync') {
        await metaAPI.syncNow()
        setMessage('Synced with Meta.')
        await loadReport(days)
      }
      if (kind === 'backfill') await metaAPI.backfill(90)
      await loadStatus()
    } catch (err) {
      setMessage(errorText(err, 'That did not work. Please try again.'))
    } finally {
      setBusy(null)
    }
  }

  const toggle = (key: string) =>
    setOpen((previous) => {
      const next = new Set(previous)
      if (!next.delete(key)) next.add(key)
      return next
    })

  const feed = status?.leads
  const conversions = status?.conversions
  const backfill = status?.backfill

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <div className="bg-white border-b border-[#E2E8F0] px-6 py-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-extrabold text-[#0F172A]">Meta Ads</h1>
          <p className="text-xs text-[#64748B] mt-0.5">Which campaigns, ad sets and ads bring leads that go somewhere.</p>
        </div>
        <button type="button" className={buttonClass} disabled={busy !== null || !feed?.ready} onClick={() => void run('sync')}>
          {busy === 'sync' ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
          Sync now
        </button>
      </div>

      <div className="p-5 flex flex-col gap-4">
        {message && (
          <p role="status" className="text-xs font-semibold text-[#334155] bg-white border border-[#E2E8F0] rounded-lg px-4 py-2.5">
            {message}
          </p>
        )}

        <Panel
          title="Performance by ad"
          action={
            <div className="flex gap-1" role="group" aria-label="Date range">
              {RANGES.map((range) => (
                <button
                  key={range.days}
                  type="button"
                  aria-pressed={days === range.days}
                  onClick={() => setDays(range.days)}
                  className={`h-7 px-2.5 rounded-md text-xs font-bold ${
                    days === range.days ? 'bg-[#1D4ED8] text-white' : 'text-[#475569] hover:bg-[#F1F5F9]'
                  }`}
                >
                  {range.label}
                </button>
              ))}
            </div>
          }
        >
          {reportError ? (
            <p className="px-4 py-8 text-sm text-[#B91C1C]">{reportError}</p>
          ) : !report ? (
            <p className="px-4 py-8 text-sm text-[#64748B] flex items-center gap-2">
              <Loader2 size={14} className="animate-spin" /> Loading ad performance…
            </p>
          ) : (
            <div className={`overflow-x-auto ${loadingReport ? 'opacity-60' : ''}`}>
              <table className="w-full min-w-[980px]">
                <thead>
                  <tr className="bg-[#F8FAFC] text-[11px] font-bold text-[#475569]">
                    <th className="px-3 py-2 text-left">Campaign, ad set, ad</th>
                    {['Leads', 'Contacted', 'Qualified', 'Meetings', 'Bookings', 'Failed', 'Spend', 'Per lead', 'Per qualified'].map(
                      (heading) => (
                        <th key={heading} className="px-3 py-2 text-right whitespace-nowrap">
                          {heading}
                        </th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody>
                  <AdRows nodes={report.campaigns} level={0} path="" open={open} toggle={toggle} currency={report.currency} />
                  {report.untracked.leads > 0 && (
                    <tr className="border-t border-[#F1F5F9]">
                      <td className="px-3 py-2 pl-8 text-xs text-[#475569]">
                        No ad recorded
                        <span className="block text-[11px] text-[#64748B]">Meta leads typed in by hand</span>
                      </td>
                      <MetricCells row={report.untracked} currency={report.currency} />
                    </tr>
                  )}
                  <tr className="border-t-2 border-[#E2E8F0] bg-[#F8FAFC]">
                    <td className="px-3 py-2 pl-8 text-xs font-bold text-[#0F172A]">Total</td>
                    <MetricCells row={report.totals} currency={report.currency} bold />
                  </tr>
                </tbody>
              </table>
              {report.spendError && (
                <p className="px-4 py-2.5 border-t border-[#F1F5F9] text-xs text-[#B45309]">Spend is missing. {report.spendError}</p>
              )}
            </div>
          )}
        </Panel>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <Panel
            title="Connection"
            action={
              <button type="button" className={buttonClass} disabled={busy !== null} onClick={() => void run('check')}>
                {busy === 'check' && <Loader2 size={13} className="animate-spin" />}
                Check connection
              </button>
            }
          >
            <div className="p-4">
              {statusError ? (
                <p className="text-xs text-[#B91C1C]">{statusError}</p>
              ) : !feed || !conversions ? (
                <p className="text-xs text-[#64748B]">Loading…</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {checks ? (
                    checks.map((item, index) => (
                      <Line key={`${item.name}-${index}`} ok={item.ok}>
                        <b>{item.name}:</b> {item.detail}
                      </Line>
                    ))
                  ) : (
                    <>
                      <Line ok={feed.ready && !feed.lastPollError}>
                        <b>Leads from Meta:</b>{' '}
                        {!feed.ready
                          ? 'Not set up yet'
                          : feed.lastPollError || `Last checked ${when(feed.lastPollAt)}, ${feed.activeForms ?? 0} active forms`}
                      </Line>
                      {feed.ready && (
                        <Line ok={feed.instant ? true : null}>
                          <b>Instant delivery:</b>{' '}
                          {feed.instant ? `On. Last lead pushed ${when(feed.lastWebhookAt)}` : 'Off. The CRM checks Meta every 5 seconds instead'}
                        </Line>
                      )}
                      {feed.adDetailsError && (
                        <Line ok={null}>
                          <b>Ad names:</b> {feed.adDetailsError}
                        </Line>
                      )}
                      <Line ok={conversions.ready && !conversions.lastError}>
                        <b>Statuses to Meta:</b>{' '}
                        {!conversions.ready ? 'Not set up yet' : conversions.lastError || `Last sent ${when(conversions.lastSentAt)}`}
                      </Line>
                      {conversions.testMode && <Line ok={null}>Statuses are going to Meta's Test events only</Line>}
                    </>
                  )}
                </ul>
              )}
            </div>
          </Panel>

          <Panel title="Statuses sent to Meta, last 7 days">
            {!conversions || Object.keys(conversions.last7Days).length === 0 ? (
              <p className="p-4 text-xs text-[#64748B]">Nothing sent yet.</p>
            ) : (
              <table className="w-full">
                <thead>
                  <tr className="bg-[#F8FAFC] text-[11px] font-bold text-[#475569]">
                    <th className="px-4 py-2 text-left">Status</th>
                    <th className="px-4 py-2 text-right">Accepted</th>
                    <th className="px-4 py-2 text-right">Waiting</th>
                    <th className="px-4 py-2 text-right">Not sent</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(conversions.last7Days)
                    .sort(([, a], [, b]) => b.sent + b.waiting - (a.sent + a.waiting))
                    .map(([stage, count]) => (
                      <tr key={stage} className="border-t border-[#F1F5F9] text-xs text-[#334155] tabular-nums">
                        <td className="px-4 py-2 font-semibold text-[#0F172A]">{stage}</td>
                        <td className="px-4 py-2 text-right">{count.sent}</td>
                        <td className="px-4 py-2 text-right">{count.waiting}</td>
                        <td className="px-4 py-2 text-right">{count.failed}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}
          </Panel>
        </div>

        <Panel
          title="Latest leads from Meta"
          action={
            <button
              type="button"
              className={buttonClass}
              disabled={busy !== null || backfilling || !feed?.ready}
              onClick={() => void run('backfill')}
            >
              {(busy === 'backfill' || backfilling) && <Loader2 size={13} className="animate-spin" />}
              Add ad details to older leads
            </button>
          }
        >
          {backfill && (
            <p className="px-4 py-2.5 border-b border-[#F1F5F9] text-xs text-[#334155]">
              {backfill.running ? 'Reading the last 90 days from Meta: ' : 'Last 90 days read: '}
              {backfill.read} Meta leads, {backfill.linked} matched to CRM leads, {backfill.repeat} from people who were already leads,{' '}
              <b>{backfill.missing} not in the CRM</b>.
              {backfill.error && <span className="text-[#B91C1C]"> {backfill.error}</span>}
            </p>
          )}
          {!status?.recent.length ? (
            <p className="p-4 text-xs text-[#64748B]">No leads received from Meta yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px]">
                <thead>
                  <tr className="bg-[#F8FAFC] text-[11px] font-bold text-[#475569] text-left">
                    <th className="px-4 py-2">Submitted</th>
                    <th className="px-4 py-2">Lead</th>
                    <th className="px-4 py-2">Status</th>
                    <th className="px-4 py-2">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {status.recent.map((item) => (
                    <RecentLead key={item._id} item={item} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </div>
  )
}
