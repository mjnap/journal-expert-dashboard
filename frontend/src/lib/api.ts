import type {
  BacktestCase,
  BacktestStats,
  ChecklistItem,
  DailyReview,
  DailyReviewResponse,
  Filters,
  MonthCalendar,
  Journal,
  OptionCategory,
  OptionItem,
  SettingsBundle,
  Stats,
  Strategy,
  Trade,
  TradeListResponse,
} from '../types'

function toQuery(filters: Partial<Filters> & Record<string, string | number | undefined>) {
  const params = new URLSearchParams()
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value) !== '') {
      params.set(key, String(value))
    }
  })
  const q = params.toString()
  return q ? `?${q}` : ''
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  if (!res.ok) {
    const text = await res.text()
    throw new Error(text || res.statusText)
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

export const api = {
  getStats: (filters: Partial<Filters>) =>
    request<Stats>(`/api/stats${toQuery(filters)}`),
  getTrades: (filters: Partial<Filters> & { journal_status?: string; limit?: number }) =>
    request<TradeListResponse>(`/api/trades${toQuery(filters)}`),
  getTrade: (id: number) => request<Trade>(`/api/trades/${id}`),
  updateJournal: (id: number, body: Partial<Journal> & { status?: string }) =>
    request<Journal>(`/api/trades/${id}/journal`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  getAccounts: () => request<import('../types').Account[]>('/api/accounts'),
  getSymbols: () => request<string[]>('/api/symbols'),
  getChecklist: () => request<ChecklistItem[]>('/api/checklist-items'),
  getSettings: () => request<SettingsBundle>('/api/settings'),
  createOption: (category: OptionCategory, label: string) =>
    request<OptionItem>('/api/options', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category, label }),
    }),
  updateOption: (id: number, body: Partial<Pick<OptionItem, 'label' | 'sort_order' | 'is_active'>>) =>
    request<OptionItem>(`/api/options/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  deleteOption: (id: number) =>
    request(`/api/options/${id}`, { method: 'DELETE' }),
  createChecklistItem: (label: string) =>
    request<ChecklistItem>('/api/checklist-items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label }),
    }),
  updateChecklistItem: (
    id: number,
    body: Partial<Pick<ChecklistItem, 'label' | 'sort_order' | 'is_active'>>,
  ) =>
    request<ChecklistItem>(`/api/checklist-items/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  deleteChecklistItem: (id: number) =>
    request(`/api/checklist-items/${id}`, { method: 'DELETE' }),
  uploadImage: async (tradeId: number, file: File, timeframeNote?: string) => {
    const form = new FormData()
    form.append('file', file)
    if (timeframeNote) form.append('timeframe_note', timeframeNote)
    return request(`/api/trades/${tradeId}/images`, { method: 'POST', body: form })
  },
  deleteImage: (tradeId: number, imageId: number) =>
    request(`/api/trades/${tradeId}/images/${imageId}`, { method: 'DELETE' }),
  exportUrl: (format: 'csv' | 'xlsx', filters: Partial<Filters>) =>
    `/api/export${toQuery({ ...filters, format })}`,
  getDailyReview: (reviewDate: string, accountId: string | number) =>
    request<DailyReviewResponse>(
      `/api/daily-review${toQuery({ review_date: reviewDate, account_id: accountId })}`,
    ),
  getDailyCalendar: (year: number, month: number, accountId: string | number) =>
    request<MonthCalendar>(
      `/api/daily-review/calendar${toQuery({ year, month, account_id: accountId })}`,
    ),
  saveDailyReview: (
    reviewDate: string,
    accountId: string | number,
    body: Partial<DailyReview>,
  ) =>
    request<DailyReviewResponse>(
      `/api/daily-review${toQuery({ review_date: reviewDate, account_id: accountId })}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    ),

  // Backtest
  listStrategies: (status?: string) =>
    request<Strategy[]>(`/api/backtest/strategies${toQuery({ status })}`),
  createStrategy: (body: Partial<Strategy> & { name: string }) =>
    request<Strategy>('/api/backtest/strategies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  getStrategy: (id: number) => request<Strategy>(`/api/backtest/strategies/${id}`),
  updateStrategy: (id: number, body: Partial<Strategy>) =>
    request<Strategy>(`/api/backtest/strategies/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  deleteStrategy: (id: number) =>
    request(`/api/backtest/strategies/${id}`, { method: 'DELETE' }),
  listBacktestCases: (
    strategyId: number,
    filters: Record<string, string | number | undefined> = {},
  ) =>
    request<{ items: BacktestCase[]; total: number }>(
      `/api/backtest/strategies/${strategyId}/cases${toQuery(filters)}`,
    ),
  createBacktestCase: (strategyId: number, body: Partial<BacktestCase>) =>
    request<BacktestCase>(`/api/backtest/strategies/${strategyId}/cases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  getBacktestCase: (id: number) => request<BacktestCase>(`/api/backtest/cases/${id}`),
  updateBacktestCase: (id: number, body: Partial<BacktestCase>) =>
    request<BacktestCase>(`/api/backtest/cases/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  deleteBacktestCase: (id: number) =>
    request(`/api/backtest/cases/${id}`, { method: 'DELETE' }),
  getBacktestStats: (strategyId: number) =>
    request<BacktestStats>(`/api/backtest/strategies/${strategyId}/stats`),
  backtestExportUrl: (strategyId: number, format: 'csv' | 'xlsx' | 'json') =>
    `/api/backtest/strategies/${strategyId}/export?format=${format}`,
  uploadBacktestImage: async (caseId: number, file: File, timeframeNote?: string) => {
    const form = new FormData()
    form.append('file', file)
    if (timeframeNote) form.append('timeframe_note', timeframeNote)
    return request(`/api/backtest/cases/${caseId}/images`, { method: 'POST', body: form })
  },
  deleteBacktestImage: (caseId: number, imageId: number) =>
    request(`/api/backtest/cases/${caseId}/images/${imageId}`, { method: 'DELETE' }),
}
