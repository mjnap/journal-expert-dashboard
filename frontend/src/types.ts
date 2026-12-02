export interface Account {
  id: number
  account_number: string
  account_name: string
  broker: string
}

export interface TradeImage {
  id: number
  filename: string
  original_name: string
  timeframe_note: string | null
  url: string | null
  created_at: string
}

export interface Journal {
  id: number
  trade_id: number
  status: 'draft' | 'completed' | string
  risk_free: boolean | null
  expected_reward: number | null
  final_expected_reward: number | null
  entry_reasons: string[]
  entry_notes: string | null
  exit_reasons: string[]
  exit_notes: string | null
  emotion_before: string | null
  energy_level: number | null
  setup_confidence: number | null
  entry_motivation: string | null
  emotion_after: string | null
  plan_execution_quality: number | null
  behavioral_mistakes: string[]
  lessons_learned: string | null
  notes: string | null
  checklist_item_ids: number[]
  updated_at?: string | null
}

export interface Trade {
  id: number
  position_id: string
  symbol: string
  direction: string
  entry_time_ny: string
  exit_time_ny: string
  result: string
  volume: number
  net_profit: number
  commission: number
  swap: number
  risk_amount: number | null
  realized_r: number | null
  account: Account
  journal_status: string
  journal?: Journal | null
  images: TradeImage[]
}

export interface TradeListResponse {
  items: Trade[]
  total: number
}

export interface EquityPoint {
  time: string
  equity: number
}

export interface Stats {
  total_trades: number
  wins: number
  losses: number
  break_evens: number
  win_rate: number
  net_profit: number
  average_r: number | null
  profit_factor: number | null
  incomplete_journals: number
  equity_curve: EquityPoint[]
}

export interface ChecklistItem {
  id: number
  label: string
  sort_order: number
  is_active: boolean
}

export type OptionCategory =
  | 'entry_reason'
  | 'exit_reason'
  | 'emotion_before'
  | 'emotion_after'
  | 'entry_motivation'
  | 'no_trade_reason'
  | 'day_feeling'

export interface OptionItem {
  id: number
  category: OptionCategory | string
  label: string
  sort_order: number
  is_active: boolean
}

export interface SettingsBundle {
  entry_reason: OptionItem[]
  exit_reason: OptionItem[]
  emotion_before: OptionItem[]
  emotion_after: OptionItem[]
  entry_motivation: OptionItem[]
  no_trade_reason: OptionItem[]
  day_feeling: OptionItem[]
  checklist: ChecklistItem[]
}

export interface Strategy {
  id: number
  name: string
  checklist: string[]
  rules_summary: string | null
  status: string
  case_count: number
  win_rate: number
  average_r: number | null
  created_at?: string | null
  updated_at?: string | null
}

export interface BacktestImage {
  id: number
  filename: string
  original_name: string
  timeframe_note: string | null
  url: string | null
  created_at?: string | null
}

export interface BacktestCase {
  id: number
  strategy_id: number
  setup_time_ny: string
  weekday: string | null
  symbol: string
  direction: string
  entry_timeframe: string | null
  session: string | null
  entry_reasons: string[]
  entry_notes: string | null
  checklist_labels: string[]
  expected_rr: number | null
  realized_r: number | null
  mfe_r: number | null
  duration_minutes: number | null
  result: string | null
  exit_reasons: string[]
  exit_notes: string | null
  notes: string | null
  images: BacktestImage[]
  updated_at?: string | null
}

export interface BacktestStats {
  total_cases: number
  wins: number
  losses: number
  break_evens: number
  invalids: number
  win_rate: number
  average_r: number | null
  profit_factor: number | null
  by_quality: Record<string, { count: number; wins: number; losses: number; win_rate: number }>
  by_entry_reason: Record<string, { count: number; wins: number; losses: number; win_rate: number }>
}

export interface IncompleteTrade {
  id: number
  symbol: string
  direction: string
  net_profit: number
  journal_status: string
  exit_time_ny: string
}

export interface DayStats {
  trade_count: number
  wins: number
  losses: number
  break_evens: number
  net_profit: number
  completed_journals: number
  incomplete_journals: number
  journal_status: 'all_done' | 'has_incomplete' | 'no_trades' | string
  incomplete_trades: IncompleteTrade[]
}

export interface DailyReview {
  id?: number | null
  account_id: number
  review_date: string
  traded: boolean | null
  no_trade_reasons: string[]
  no_trade_notes: string | null
  strategy_adherence: string | null
  discipline_score: number | null
  day_feeling: string | null
  notes: string | null
  updated_at?: string | null
}

export interface DailyReviewResponse {
  review: DailyReview
  stats: DayStats
}

export type DayQuality =
  | 'empty'
  | 'rest'
  | 'professional'
  | 'weak'
  | 'incomplete'
  | 'pending'

export interface CalendarDay {
  date: string
  trade_count: number
  incomplete_journals: number
  has_review: boolean
  traded: boolean | null
  strategy_adherence: string | null
  discipline_score: number | null
  quality: DayQuality | string
}

export interface MonthCalendar {
  year: number
  month: number
  days: CalendarDay[]
  summary: Record<string, number>
}

export interface Filters {
  account_id: string
  symbol: string
  date_from: string
  date_to: string
}
