import { client } from './client'

export interface MetaStageCount {
  sent: number
  waiting: number
  failed: number
}

export interface MetaRecentLead {
  _id: string
  leadgenId: string
  via: 'webhook' | 'poll' | 'backfill'
  state: 'pending' | 'done' | 'failed'
  result?: 'created' | 'linked' | 'repeat' | 'deleted' | 'ignored' | null
  lead?: {
    _id: string
    name: string
    disposition: string
    campaign?: string | null
    metaAdsetName?: string | null
    metaAdName?: string | null
  } | null
  metaCreatedAt?: string | null
  createdAt: string
  lastError?: string | null
}

export interface MetaBackfill {
  running: boolean
  days: number
  read: number
  linked: number
  repeat: number
  missing: number
  other: number
  error: string | null
  finishedAt: string | null
}

export interface MetaStatus {
  leads: {
    enabled: boolean
    ready: boolean
    lastPollAt: string | null
    lastPollError: string | null
    lastWebhookAt: string | null
    instant: boolean
    instantError: string | null
    adDetailsError: string | null
    activeForms: number | null
    waiting: number
    last7Days: Record<string, number>
  }
  conversions: {
    enabled: boolean
    ready: boolean
    testMode: boolean
    lastSentAt: string | null
    lastError: string | null
    last7Days: Record<string, MetaStageCount>
  }
  recent: MetaRecentLead[]
  backfill: MetaBackfill | null
}

export interface MetaCheck {
  name: string
  ok: boolean
  detail: string
}

export interface MetaMetrics {
  leads: number
  contacted: number
  qualified: number
  meetings: number
  bookings: number
  failed: number
  spend: number
  impressions: number
  clicks: number
}

export interface MetaAdNode extends MetaMetrics {
  key: string
  id: string | null
  name: string
  children: MetaAdNode[]
}

export interface MetaAdsReport {
  from: string
  to: string
  currency: string
  spendError: string | null
  campaigns: MetaAdNode[]
  totals: MetaMetrics
  /** Meta leads typed in by hand, so no ad is known for them. */
  untracked: MetaMetrics
}

export const metaAPI = {
  getStatus: async (): Promise<{ success: boolean; data: MetaStatus }> =>
    (await client.get('/integrations/meta/status')).data,
  check: async (): Promise<{ success: boolean; data: MetaCheck[] }> =>
    (await client.get('/integrations/meta/check')).data,
  getAds: async (from: string, to: string): Promise<{ success: boolean; data: MetaAdsReport }> =>
    (await client.get('/integrations/meta/ads', { params: { from, to } })).data,
  syncNow: async (): Promise<{ success: boolean }> => (await client.post('/integrations/meta/sync')).data,
  backfill: async (days: number): Promise<{ success: boolean; data: MetaBackfill }> =>
    (await client.post('/integrations/meta/backfill', { days })).data,
}
