import { useEffect, useState } from 'react'
import { X, Download, Calendar, CheckSquare, Loader2, FileSpreadsheet, Sparkles } from 'lucide-react'
import { leadsAPI } from '../../api/leads'

interface ExportLeadsModalProps {
  initialOwner?: string
  /**
   * When true, opens the modal pre-configured for the prior-milestone
   * preset (Failed leads that previously hit Virtual Meeting or Meeting Done).
   * The Failed Leads page passes this so reps don't have to discover the
   * toggle.
   */
  initialPriorMilestoneOnly?: boolean
  onClose: () => void
  owners: { id: string; name: string }[]
}

const DATE_RANGES = [
  { value: 'today', label: 'Today', description: 'Leads created today' },
  { value: 'week', label: 'This Week', description: 'Leads from Monday to today' },
  { value: 'month', label: 'This Month', description: 'Leads from start of month' },
  { value: 'lifetime', label: 'Lifetime', description: 'All leads ever created' },
  { value: 'custom', label: 'Custom Range', description: 'Pick your own from / to dates' },
]

const PLOT_FILTERS = [
  { value: 'all', label: 'All leads' },
  { value: 'looking', label: 'Looking for a plot' },
  { value: 'owned', label: 'Already owns a plot' },
] as const

type PlotFilter = (typeof PLOT_FILTERS)[number]['value']

const EXPORTABLE_FIELDS = [
  { key: 'name', label: 'Name', default: true },
  { key: 'phone', label: 'Phone', default: true },
  { key: 'alternatePhone', label: 'Alternate Phone', default: false },
  { key: 'email', label: 'Email', default: true },
  { key: 'city', label: 'City', default: true },
  { key: 'source', label: 'Source', default: true },
  { key: 'disposition', label: 'Disposition', default: true },
  { key: 'ownerName', label: 'Owner', default: true },
  { key: 'budget', label: 'Budget', default: false },
  { key: 'plotSize', label: 'Plot Size', default: false },
  { key: 'plotSizeUnit', label: 'Plot Size Unit', default: false },
  { key: 'plotOwned', label: 'Plot Owned', default: false },
  { key: 'buildType', label: 'Build Type', default: false },
  { key: 'campaign', label: 'Campaign', default: false },
  { key: 'metaAdsetName', label: 'Ad Set', default: false },
  { key: 'metaAdName', label: 'Ad', default: false },
  { key: 'meetingType', label: 'Meeting Type', default: false },
  { key: 'meetingLocation', label: 'Meeting Location', default: false },
  { key: 'failedReason', label: 'Failed Reason', default: false },
  { key: 'notes', label: 'Notes', default: false },
  { key: 'lastActivity', label: 'Last Activity', default: false },
  { key: 'lastActivityNote', label: 'Last Activity Note', default: false },
  { key: 'nextFollowUp', label: 'Next Follow Up', default: false },
  { key: 'createdAt', label: 'Created At', default: true },
  { key: 'updatedAt', label: 'Updated At', default: false },
  // Prior-milestone columns. Hidden from the default field grid because
  // they're only meaningful with the toggle on; the toggle force-enables
  // them automatically.
  { key: 'priorMilestones', label: 'Prior Milestones', default: false, milestoneOnly: true },
  // visitDone* keys = the 'Visit Done' status, shown as "Virtual Meeting".
  { key: 'visitDoneAt', label: 'Virtual Meeting At', default: false, milestoneOnly: true },
  { key: 'visitDoneNote', label: 'Virtual Meeting Note', default: false, milestoneOnly: true },
  { key: 'meetingDoneAt', label: 'Meeting Done At', default: false, milestoneOnly: true },
  { key: 'meetingDoneNote', label: 'Meeting Done Note', default: false, milestoneOnly: true },
  { key: 'failedAt', label: 'Failed At', default: false, milestoneOnly: true },
  { key: 'failedNote', label: 'Failed Note', default: false, milestoneOnly: true },
]

// Columns auto-included when the prior-milestone toggle is on. The user can
// still de-select any of these in the field grid afterwards.
const MILESTONE_PRESET_FIELDS = [
  'name',
  'phone',
  'alternatePhone',
  'email',
  'city',
  'source',
  'ownerName',
  'priorMilestones',
  'visitDoneAt',
  'visitDoneNote',
  'meetingDoneAt',
  'meetingDoneNote',
  'failedReason',
  'failedAt',
  'failedNote',
  'updatedAt',
]

const FALLBACK_EXPORT_ERROR = 'Failed to export leads. Please try again.'

/**
 * Pull a human-readable message off a failed export request. Blob responses
 * have to be read back to text before the JSON error body is visible.
 */
async function readErrorMessage(err: any): Promise<string> {
  const data = err?.response?.data
  try {
    if (data instanceof Blob) {
      const text = await data.text()
      return JSON.parse(text)?.message || FALLBACK_EXPORT_ERROR
    }
    if (typeof data === 'string') return JSON.parse(data)?.message || FALLBACK_EXPORT_ERROR
    if (data?.message) return data.message
  } catch {
    // Non-JSON body — fall through to the generic message.
  }
  return FALLBACK_EXPORT_ERROR
}

export default function ExportLeadsModal({
  initialOwner = 'All',
  initialPriorMilestoneOnly = false,
  onClose,
  owners,
}: ExportLeadsModalProps) {
  const [dateRange, setDateRange] = useState(initialPriorMilestoneOnly ? 'lifetime' : 'today')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [plotFilter, setPlotFilter] = useState<PlotFilter>('all')
  const [owner, setOwner] = useState(initialOwner)
  const [priorMilestoneOnly, setPriorMilestoneOnly] = useState<boolean>(initialPriorMilestoneOnly)
  const [selectedFields, setSelectedFields] = useState<string[]>(
    initialPriorMilestoneOnly
      ? MILESTONE_PRESET_FIELDS
      : EXPORTABLE_FIELDS.filter((f) => f.default && !f.milestoneOnly).map((f) => f.key)
  )
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState('')

  // When the toggle flips on, force-enable the milestone columns (the user
  // can still un-tick any of them in the grid afterwards). When it flips off,
  // strip the milestone-only columns so the CSV doesn't end up with empty
  // columns the user didn't ask for.
  useEffect(() => {
    if (priorMilestoneOnly) {
      setSelectedFields((current) => {
        const merged = new Set(current)
        for (const k of MILESTONE_PRESET_FIELDS) merged.add(k)
        return Array.from(merged)
      })
    } else {
      setSelectedFields((current) =>
        current.filter((k) => !EXPORTABLE_FIELDS.find((f) => f.key === k)?.milestoneOnly)
      )
    }
  }, [priorMilestoneOnly])

  const toggleField = (key: string) => {
    setSelectedFields(current =>
      current.includes(key) ? current.filter(k => k !== key) : [...current, key]
    )
  }

  const selectAllFields = () => {
    // When the milestone toggle is OFF, hide milestone-only columns from
    // "Select all" — they would just be empty for ordinary exports.
    setSelectedFields(
      EXPORTABLE_FIELDS.filter((f) => priorMilestoneOnly || !f.milestoneOnly).map((f) => f.key)
    )
  }

  const deselectAllFields = () => {
    setSelectedFields([])
  }

  const handleExport = async () => {
    if (selectedFields.length === 0) {
      setError('Please select at least one field to export')
      return
    }

    if (dateRange === 'custom') {
      if (!customFrom && !customTo) {
        setError('Please pick a from or to date for the custom range')
        return
      }
      if (customFrom && customTo && customFrom > customTo) {
        setError('The "from" date must be on or before the "to" date')
        return
      }
    }

    // Send the selection in the canonical field order (and de-duplicated), so
    // the CSV columns come out in a predictable order rather than the order
    // the manager happened to tick the boxes in.
    const orderedFields = EXPORTABLE_FIELDS.filter((f) => selectedFields.includes(f.key)).map(
      (f) => f.key
    )

    try {
      setExporting(true)
      setError('')

      const blob = await leadsAPI.exportLeads({
        dateRange,
        fields: orderedFields,
        format: 'csv',
        owner: owner !== 'All' ? owner : undefined,
        dateFrom: dateRange === 'custom' && customFrom ? customFrom : undefined,
        dateTo: dateRange === 'custom' && customTo ? customTo : undefined,
        plotFilter: plotFilter !== 'all' ? plotFilter : undefined,
        priorMilestoneOnly: priorMilestoneOnly || undefined,
      })

      // Create download link
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      const filenamePrefix = priorMilestoneOnly ? 'failed_with_milestones' : 'leads'
      link.download = `${filenamePrefix}_${dateRange}_${new Date().toISOString().split('T')[0]}.csv`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)

      onClose()
    } catch (err) {
      // The request is made with responseType: 'blob', so an error body comes
      // back as a Blob rather than parsed JSON. Read it so the manager sees
      // the actual reason (e.g. an invalid field or date range) instead of a
      // generic failure.
      setError(await readErrorMessage(err))
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] flex items-center justify-center">
              <FileSpreadsheet size={18} className="text-[#1D4ED8]" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">Export Leads</h2>
              <p className="text-xs text-[#64748B]">Download leads as CSV file</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-[#F1F5F9] rounded-lg transition-colors"
          >
            <X size={18} className="text-[#64748B]" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto max-h-[calc(90vh-180px)]">
          {/* Prior-milestone preset toggle. Lives at the top so the user
              sees it before tweaking date / fields — flipping it on changes
              both the filter and the suggested column set. */}
          <div className="mb-6">
            <button
              type="button"
              onClick={() => setPriorMilestoneOnly((v) => !v)}
              className={`w-full text-left rounded-xl border p-3.5 transition-all ${
                priorMilestoneOnly
                  ? 'border-[#7C3AED] bg-gradient-to-br from-[#F5F3FF] to-[#FDF4FF] shadow-[0_0_0_3px_rgba(124,58,237,0.08)]'
                  : 'border-[#E2E8F0] hover:bg-[#F8FAFC]'
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`shrink-0 mt-0.5 w-9 h-9 rounded-lg flex items-center justify-center ${
                    priorMilestoneOnly ? 'bg-[#7C3AED] text-white' : 'bg-[#F1F5F9] text-[#64748B]'
                  }`}
                >
                  <Sparkles size={16} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className={`text-sm font-bold ${priorMilestoneOnly ? 'text-[#5B21B6]' : 'text-[#0F172A]'}`}>
                      Failed leads that previously hit Virtual Meeting or Meeting Done
                    </p>
                    {priorMilestoneOnly && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#7C3AED] text-white text-[10px] font-extrabold tracking-wider uppercase">
                        On
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                    Re-targeting preset. Filters to leads currently marked
                    Failed whose status history shows at least one Virtual
                    Meeting or Meeting Done — and adds milestone columns (with the
                    notes attached at each stage and the failure reason).
                  </p>
                </div>
                <div
                  className={`shrink-0 w-10 h-6 rounded-full p-0.5 transition-colors ${
                    priorMilestoneOnly ? 'bg-[#7C3AED]' : 'bg-[#CBD5E1]'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      priorMilestoneOnly ? 'translate-x-4' : ''
                    }`}
                  />
                </div>
              </div>
            </button>
          </div>

          {/* Date Range Selection */}
          <div className="mb-6">
            <div className="flex items-center gap-2 mb-3">
              <Calendar size={16} className="text-[#1D4ED8]" />
              <h3 className="text-sm font-semibold text-[#0F172A]">Date Range</h3>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {DATE_RANGES.map((range) => (
                <button
                  key={range.value}
                  onClick={() => setDateRange(range.value)}
                  className={`p-3 rounded-lg border text-left transition-all ${
                    dateRange === range.value
                      ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                      : 'border-[#E2E8F0] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <p className={`text-sm font-medium ${dateRange === range.value ? 'text-[#1D4ED8]' : 'text-[#0F172A]'}`}>
                    {range.label}
                  </p>
                  <p className="text-xs text-[#64748B] mt-0.5">{range.description}</p>
                </button>
              ))}
            </div>

            {dateRange === 'custom' && (
              <div className="grid grid-cols-2 gap-3 mt-3">
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">From</label>
                  <input
                    type="date"
                    value={customFrom}
                    max={customTo || undefined}
                    onChange={(event) => setCustomFrom(event.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">To</label>
                  <input
                    type="date"
                    value={customTo}
                    min={customFrom || undefined}
                    onChange={(event) => setCustomTo(event.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                  />
                </div>
                <p className="col-span-2 text-xs text-[#64748B]">
                  Leave either field empty for an open-ended range. Both dates are inclusive.
                </p>
              </div>
            )}
          </div>

          {/* Plot Ownership Filter */}
          <div className="mb-6">
            <div className="flex items-center gap-2 mb-3">
              <CheckSquare size={16} className="text-[#1D4ED8]" />
              <h3 className="text-sm font-semibold text-[#0F172A]">Plot Ownership</h3>
            </div>
            <select
              value={plotFilter}
              onChange={(event) => setPlotFilter(event.target.value as PlotFilter)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-white text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            >
              {PLOT_FILTERS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <p className="text-xs text-[#64748B] mt-1.5">
              Narrow the export to leads who are still looking for a plot, or who already own one.
            </p>
          </div>

          <div className="mb-6">
            <div className="flex items-center gap-2 mb-3">
              <FileSpreadsheet size={16} className="text-[#1D4ED8]" />
              <h3 className="text-sm font-semibold text-[#0F172A]">Representative Filter</h3>
            </div>
            <select
              value={owner}
              onChange={(event) => setOwner(event.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-white text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            >
              {owners.map((ownerOption) => (
                <option key={ownerOption.id} value={ownerOption.id}>
                  {ownerOption.name}
                </option>
              ))}
            </select>
            <p className="text-xs text-[#64748B] mt-1.5">
              Export all leads or only the leads assigned to a specific representative.
            </p>
          </div>

          {/* Fields Selection */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <CheckSquare size={16} className="text-[#1D4ED8]" />
                <h3 className="text-sm font-semibold text-[#0F172A]">Fields to Export</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={selectAllFields}
                  className="text-xs font-medium text-[#1D4ED8] hover:text-blue-700"
                >
                  Select All
                </button>
                <span className="text-[#CBD5E1]">|</span>
                <button
                  onClick={deselectAllFields}
                  className="text-xs font-medium text-[#64748B] hover:text-[#475569]"
                >
                  Deselect All
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {EXPORTABLE_FIELDS.filter((f) => priorMilestoneOnly || !f.milestoneOnly).map((field) => (
                <button
                  key={field.key}
                  onClick={() => toggleField(field.key)}
                  className={`flex items-center gap-2 p-2.5 rounded-lg border text-left transition-all ${
                    selectedFields.includes(field.key)
                      ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                      : 'border-[#E2E8F0] hover:bg-[#F8FAFC]'
                  }`}
                >
                  {selectedFields.includes(field.key) ? (
                    <div className="w-4 h-4 rounded bg-[#1D4ED8] flex items-center justify-center">
                      <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                        <path d="M2 5L4 7L8 3" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </div>
                  ) : (
                    <div className="w-4 h-4 rounded border border-[#CBD5E1]" />
                  )}
                  <span className={`text-sm ${selectedFields.includes(field.key) ? 'text-[#0F172A] font-medium' : 'text-[#475569]'}`}>
                    {field.label}
                  </span>
                </button>
              ))}
            </div>

            {selectedFields.length === 0 && (
              <p className="text-xs text-[#DC2626] mt-2">Please select at least one field</p>
            )}
          </div>

          {error && (
            <div className="mt-4 p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-lg">
              <p className="text-sm text-[#DC2626]">{error}</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-[#E2E8F0] flex items-center justify-between">
          <p className="text-xs text-[#64748B]">
            {selectedFields.length} field{selectedFields.length !== 1 ? 's' : ''} selected
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#475569] hover:bg-[#F1F5F9] rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleExport}
              disabled={exporting || selectedFields.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#1D4ED8] text-white text-sm font-semibold rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {exporting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Exporting...
                </>
              ) : (
                <>
                  <Download size={16} />
                  Export CSV
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
