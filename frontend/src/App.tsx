import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { AccountProvider } from './context/AccountContext'
import { BacktestCasePage } from './pages/BacktestCasePage'
import { DailyReviewPage } from './pages/DailyReviewPage'
import { DashboardPage } from './pages/DashboardPage'
import { SettingsPage } from './pages/SettingsPage'
import { StrategiesPage } from './pages/StrategiesPage'
import { StrategyDetailPage } from './pages/StrategyDetailPage'
import { TradeDetailPage } from './pages/TradeDetailPage'
import { TradesPage } from './pages/TradesPage'

export default function App() {
  return (
    <BrowserRouter>
      <AccountProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<DashboardPage />} />
            <Route path="trades" element={<TradesPage />} />
            <Route path="trades/:id" element={<TradeDetailPage />} />
            <Route path="daily" element={<DailyReviewPage />} />
            <Route path="backtest" element={<StrategiesPage />} />
            <Route path="backtest/:id" element={<StrategyDetailPage />} />
            <Route path="backtest/:strategyId/cases/:caseId" element={<BacktestCasePage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </AccountProvider>
    </BrowserRouter>
  )
}
