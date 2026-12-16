import { client } from './client'
import type { LeadFieldConfig } from './settings'
import type { MediaFile } from './media'

export type { MediaFile } from './media'

// 'Interested' is retired but still stored on older leads; see utils/dispositions.ts.
export type Disposition = 'New' | 'Contacted/Open' | 'Interested' | 'Qualified' | 'Visit Done' | 'Meeting Done' | 'Negotiation Done' | 'Booking Done' | 'Agreement Done' | 'Prospect' | 'Future' | 'Failed'

export interface LeadDispositionChange {
  _id?: string
  from: Disposition | string
  to: Disposition | string
  kind: 'change' | 'undo'
  changedAt: string
  changedBy?: string | null
  changedByName?: string | null
  note?: string | null
}

export interface UndoDispositionPreview {
  canUndo: boolean
  from: Disposition | string
  to: Disposition | string | null
  source: 'history' | 'statusNotes' | null
}

export interface LeadStatusNote {
  _id?: string
  status: Disposition | string
  note: string
  createdAt: string
  createdBy?: string | null
  createdByName?: string | null
}

export interface FollowUp {
  _id: string
  lead: string
  leadName: string
  owner: string
  ownerName: string
  scheduledAt: string
  notes?: string | null
  status: 'pending' | 'completed' | 'cancelled'
  completedAt?: string | null
  createdAt: string
  updatedAt: string
}

export interface Lead {
  _id: string
  name: string
  phone: string
  alternatePhone?: string | null
  email?: string | null
  city: string
  source: string
  disposition: Disposition
  meetingType?: 'Client Place' | 'Office Place' | 'VC' | null
  meetingLocation?: string | null
  failedReason?: string | null
  /** Future Lead — month the customer expects to be ready, as 'YYYY-MM' */
  expectedMonth?: string | null
  // Booking Done fields
  bookingPackage?: string | null
  proposedProjectValue?: string | null
  bookingAmountCollected?: string | null
  bookingDate?: string | null
  numberOfFloors?: string | null
  assignedArchitect?: string | null
  // Agreement Done fields
  agreementProjectValue?: string | null
  agreementDate?: string | null
  agreementAmount?: string | null
  totalCollection?: string | null
  owner?: string | null
  ownerName?: string | null
  budget?: string | null
  plotSize?: string | number | null
  plotSizeUnit?: string | null
  plotOwned?: boolean | null
  buildType?: string | null
  plotLocation?: string | null
  structure?: string | null
  campaign?: string | null
  campaignId?: string | null
  lastActivity?: string | null
  lastActivityNote?: string | null
  nextFollowUp?: string | null
  tags: string[]
  notes?: string | null
  statusNotes?: LeadStatusNote[]
  /** Every status change, oldest first. Undo reverts the last entry. */
  dispositionHistory?: LeadDispositionChange[]
  // UTM / attribution tracking fields
  utmSource?: string | null
  utmMedium?: string | null
  utmCampaign?: string | null
  utmTerm?: string | null
  utmContent?: string | null
  googleClickId?: string | null
  /** Lead id on the platform it came from (Meta leadgen id, Google Ads lead id, …) */
  externalId?: string | null
  metaLeadId?: string | null
  metaAdId?: string | null
  metaAdName?: string | null
  metaAdsetId?: string | null
  metaAdsetName?: string | null
  metaFormId?: string | null
  metaFormName?: string | null
  metaPlatform?: string | null
  metaOrganic?: boolean | null
  metaCreatedAt?: string | null
  /** All raw form fields captured from the website submission (label → value) */
  websiteFormData?: Record<string, string> | null
  createdAt: string
  updatedAt: string
}

export interface LeadsResponse {
  success: boolean
  data: Lead[]
  pagination: {
    page: number
    limit: number
    total: number
    pages: number
  }
}

export interface LeadResponse {
  success: boolean
  data: Lead
}

export interface LeadFiltersResponse {
  success: boolean
  data: {
    cities: string[]
    sources: string[]
    dispositions: string[]
    /** Retired statuses some leads still hold (list filter only). */
    legacyDispositions?: string[]
    owners: { id: string; name: string }[]
    leadFields: {
      plotSizeUnits: string[]
      defaultUnit: string
      buildTypes: string[]
      fields: LeadFieldConfig[]
    }
  }
}

export interface PhoneLeadLookupItem {
  exists: boolean
  lead: Pick<Lead, '_id' | 'name' | 'phone' | 'alternatePhone' | 'city' | 'source' | 'disposition'> | null
}

export interface PhoneLeadLookupResponse {
  success: boolean
  data: Record<string, PhoneLeadLookupItem>
}

export interface BulkDeleteLeadsResponse {
  success: boolean
  message: string
  data: {
    deletedIds: string[]
    deletedCount: number
    skippedIds: string[]
    skippedCount: number
  }
}

export interface BulkUpdateLeadsPayload {
  ids: string[]
  source?: string
  disposition?: string
  owner?: string | null
  createdAt?: string
  statusNote?: string
}

export interface BulkUpdateLeadsResponse {
  success: boolean
  message: string
  data: {
    updatedIds: string[]
    updatedCount: number
    skippedIds: string[]
    skippedCount: number
  }
}

export const leadsAPI = {
  getLeads: async (params?: Record<string, string>): Promise<LeadsResponse> => {
    const response = await client.get('/leads', { params })
    return response.data
  },

  getLeadFilters: async (): Promise<LeadFiltersResponse> => {
    const response = await client.get('/leads/filters')
    return response.data
  },

  getLeadById: async (id: string): Promise<LeadResponse> => {
    const response = await client.get(`/leads/${id}`)
    return response.data
  },

  lookupByPhone: async (phones: string[]): Promise<PhoneLeadLookupResponse> => {
    const response = await client.post('/leads/lookup-by-phone', { phones })
    return response.data
  },

  createLead: async (data: Partial<Lead>): Promise<LeadResponse> => {
    const response = await client.post('/leads', data)
    return response.data
  },

  updateLead: async (id: string, data: Partial<Lead>): Promise<LeadResponse> => {
    const response = await client.put(`/leads/${id}`, data)
    return response.data
  },

  deleteLead: async (id: string): Promise<{ success: boolean; message: string }> => {
    const response = await client.delete(`/leads/${id}`)
    return response.data
  },

  bulkDeleteLeads: async (ids: string[]): Promise<BulkDeleteLeadsResponse> => {
    const response = await client.post('/leads/bulk-delete', { ids })
    return response.data
  },

  bulkUpdateLeads: async (data: BulkUpdateLeadsPayload): Promise<BulkUpdateLeadsResponse> => {
    const response = await client.post('/leads/bulk-update', data)
    return response.data
  },

  assignLead: async (id: string, userId: string | null): Promise<LeadResponse> => {
    const response = await client.patch(`/leads/${id}/assign`, { userId })
    return response.data
  },

  getPendingAssignments: async (): Promise<{ success: boolean; data: Array<{ leadId: string; leadName: string; phone: string; city: string; source: string; disposition: string; assignedAt: string }> }> => {
    const response = await client.get('/leads/pending-assignments')
    return response.data
  },

  getFollowUpCounts: async (owner?: string): Promise<{
    success: boolean
    data: {
      all: number
      with: number
      without: number
      overdue: number
      today: number
      tomorrow: number
      thisWeek: number
    }
  }> => {
    const params: Record<string, string> = {}
    if (owner && owner !== 'All') params.owner = owner
    const response = await client.get('/leads/follow-up-counts', { params })
    return response.data
  },

  respondToAssignment: async (id: string, action: 'accept' | 'decline'): Promise<{ success: boolean; data: { leadId: string; action: string } }> => {
    const response = await client.patch(`/leads/${id}/assignment-response`, { action })
    return response.data
  },

  updateDisposition: async (
    id: string,
    disposition: string,
    notes?: string,
    extra?: { expectedMonth?: string | null }
  ): Promise<LeadResponse> => {
    const response = await client.patch(`/leads/${id}/disposition`, { disposition, notes, ...(extra || {}) })
    return response.data
  },

  previewUndoDisposition: async (id: string): Promise<{ success: boolean; data: UndoDispositionPreview }> => {
    const response = await client.get(`/leads/${id}/disposition/undo`)
    return response.data
  },

  undoDisposition: async (id: string, notes?: string): Promise<LeadResponse & { meta?: { from: string; to: string } }> => {
    const response = await client.post(`/leads/${id}/disposition/undo`, { notes: notes || undefined })
    return response.data
  },

  addStatusNote: async (id: string, status: string, note: string): Promise<LeadResponse> => {
    const response = await client.patch(`/leads/${id}/status-notes`, { status, note })
    return response.data
  },

  updateStatusNote: async (id: string, noteId: string, status: string, note: string): Promise<LeadResponse> => {
    const response = await client.patch(`/leads/${id}/status-notes/${noteId}`, { status, note })
    return response.data
  },

  deleteStatusNote: async (id: string, noteId: string): Promise<LeadResponse> => {
    const response = await client.delete(`/leads/${id}/status-notes/${noteId}`)
    return response.data
  },

  exportLeads: async (data: {
    dateRange: string
    fields?: string[]
    format?: string
    owner?: string
    /**
     * For dateRange === 'custom'. ISO date strings (YYYY-MM-DD). Either bound
     * is optional, but at least one must be provided for a custom range.
     */
    dateFrom?: string
    dateTo?: string
    /**
     * Plot ownership filter. 'looking' = leads that don't own a plot yet,
     * 'owned' = leads that already own a plot, 'all'/undefined = no filter.
     */
    plotFilter?: 'all' | 'looking' | 'owned'
    /**
     * When true, narrows the export to Failed leads whose status history
     * includes at least one Virtual Meeting (Visit Done) or Meeting Done. Useful for picking
     * up re-targeting work on warm leads that fell through.
     */
    priorMilestoneOnly?: boolean
  }): Promise<Blob> => {
    const response = await client.post('/leads/export', data, { responseType: 'blob' })
    return response.data
  },

  // Follow-up methods
  getLeadFollowUps: async (id: string): Promise<{ success: boolean; data: FollowUp[] }> => {
    const response = await client.get(`/leads/${id}/follow-ups`)
    return response.data
  },

  createFollowUp: async (id: string, data: { scheduledAt: string; notes?: string }): Promise<{ success: boolean; data: FollowUp }> => {
    const response = await client.post(`/leads/${id}/follow-ups`, data)
    return response.data
  },

  updateFollowUp: async (id: string, followUpId: string, data: { scheduledAt?: string; notes?: string; status?: 'pending' | 'completed' | 'cancelled' }): Promise<{ success: boolean; data: FollowUp }> => {
    const response = await client.patch(`/leads/${id}/follow-ups/${followUpId}`, data)
    return response.data
  },

  deleteFollowUp: async (id: string, followUpId: string): Promise<{ success: boolean; message: string }> => {
    const response = await client.delete(`/leads/${id}/follow-ups/${followUpId}`)
    return response.data
  },

  // ── Per-lead file attachments ──────────────────────────────────────────
  // Each lead has its own file store (documents, plans, agreements, site
  // photos, ...), separate from the shared media library. Files reuse the
  // MediaFile shape so the media preview modal renders them as-is.
  getLeadFiles: async (id: string): Promise<{ success: boolean; data: MediaFile[] }> => {
    const response = await client.get(`/leads/${id}/files`)
    return response.data
  },

  uploadLeadFile: async (
    id: string,
    file: File,
    options?: { description?: string; onProgress?: (percent: number) => void }
  ): Promise<{ success: boolean; data: MediaFile }> => {
    const formData = new FormData()
    formData.append('file', file)
    if (options?.description) {
      formData.append('description', options.description)
    }

    const response = await client.post(`/leads/${id}/files`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (event) => {
        if (options?.onProgress && event.total) {
          options.onProgress(Math.round((event.loaded / event.total) * 100))
        }
      },
    })
    return response.data
  },

  getLeadFileDownloadUrl: async (
    id: string,
    fileId: string
  ): Promise<{ success: boolean; data: { url: string } }> => {
    const response = await client.get(`/leads/${id}/files/${fileId}/download`)
    return response.data
  },

  deleteLeadFile: async (
    id: string,
    fileId: string
  ): Promise<{ success: boolean; message: string }> => {
    const response = await client.delete(`/leads/${id}/files/${fileId}`)
    return response.data
  },
}
