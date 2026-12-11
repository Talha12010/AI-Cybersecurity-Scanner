import { Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/AppLayout'
import { AdminRoute, GuestRoute, ProtectedRoute } from './components/ProtectedRoute'
import { AIAssistantPage } from './pages/AIAssistantPage'
import { DashboardPage } from './pages/DashboardPage'
import { LandingPage } from './pages/LandingPage'
import { NewScanPage } from './pages/NewScanPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { NotificationsPage } from './pages/NotificationsPage'
import { PricingPage } from './pages/PricingPage'
import { ReportsPage } from './pages/ReportsPage'
import { ScanDetailPage } from './pages/ScanDetailPage'
import { ScansPage } from './pages/ScansPage'
import { ScheduledScansPage } from './pages/ScheduledScansPage'
import { SettingsPage } from './pages/SettingsPage'
import { SubscriptionPage } from './pages/SubscriptionPage'
import { TeamPage } from './pages/TeamPage'
import { VulnerabilitiesPage } from './pages/VulnerabilitiesPage'
import { WebsiteDetailPage } from './pages/WebsiteDetailPage'
import { WebsitesPage } from './pages/WebsitesPage'
import { AdminAuditLogsPage } from './pages/admin/AdminAuditLogsPage'
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage'
import { AdminModulesPage } from './pages/admin/AdminModulesPage'
import { AdminPlansPage } from './pages/admin/AdminPlansPage'
import { AdminScansPage } from './pages/admin/AdminScansPage'
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage'
import { AdminUsersPage } from './pages/admin/AdminUsersPage'
import { AdminWebsitesPage } from './pages/admin/AdminWebsitesPage'
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage'
import { LoginPage } from './pages/auth/LoginPage'
import { RegisterPage } from './pages/auth/RegisterPage'
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/pricing" element={<PricingPage />} />

      <Route element={<GuestRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="websites" element={<WebsitesPage />} />
          <Route path="websites/:id" element={<WebsiteDetailPage />} />
          <Route path="scans" element={<ScansPage />} />
          <Route path="scans/new" element={<NewScanPage />} />
          <Route path="scans/:id" element={<ScanDetailPage />} />
          <Route path="vulnerabilities" element={<VulnerabilitiesPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="scheduled-scans" element={<ScheduledScansPage />} />
          <Route path="ai-assistant" element={<AIAssistantPage />} />
          <Route path="team" element={<TeamPage />} />
          <Route path="subscription" element={<SubscriptionPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="notifications" element={<NotificationsPage />} />

          <Route element={<AdminRoute />}>
            <Route path="admin" element={<AdminDashboardPage />} />
            <Route path="admin/users" element={<AdminUsersPage />} />
            <Route path="admin/websites" element={<AdminWebsitesPage />} />
            <Route path="admin/scans" element={<AdminScansPage />} />
            <Route path="admin/plans" element={<AdminPlansPage />} />
            <Route path="admin/modules" element={<AdminModulesPage />} />
            <Route path="admin/settings" element={<AdminSettingsPage />} />
            <Route path="admin/audit-logs" element={<AdminAuditLogsPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
