import { Bell, CheckCheck, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { notificationApi } from '../api'
import { apiErrorMessage } from '../api/client'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { Pagination } from '../components/Pagination'
import { SeverityBadge } from '../components/SeverityBadge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { FullPageSpinner } from '../components/ui/Spinner'
import { cn, relativeTime } from '../lib/utils'
import type { NotificationItem, Paginated } from '../types'

function broadcastChange() {
  window.dispatchEvent(new Event('notifications:changed'))
}

export function NotificationsPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<Paginated<NotificationItem> | null>(null)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [busy, setBusy] = useState(false)

  function load(targetPage = page) {
    setLoading(true)
    notificationApi
      .list({ page: targetPage, per_page: 20, unread: unreadOnly || undefined })
      .then(setData)
      .catch((error) => toast.error(apiErrorMessage(error, 'Unable to load notifications.')))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, unreadOnly])

  async function open(notification: NotificationItem) {
    if (!notification.read) {
      try {
        await notificationApi.markRead(notification.id)
        setData((current) =>
          current
            ? {
                ...current,
                items: current.items.map((item) =>
                  item.id === notification.id ? { ...item, read: true, read_at: new Date().toISOString() } : item,
                ),
              }
            : current,
        )
        broadcastChange()
      } catch {
        // Navigation should not be blocked by a failed read receipt.
      }
    }
    if (notification.url) {
      if (notification.url.startsWith('/')) {
        navigate(notification.url)
      } else {
        window.location.assign(notification.url)
      }
    }
  }

  async function markAllRead() {
    setBusy(true)
    try {
      await notificationApi.markAllRead()
      load()
      broadcastChange()
      toast.success('All notifications marked as read.')
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to mark notifications as read.'))
    } finally {
      setBusy(false)
    }
  }

  async function remove(id: string) {
    try {
      await notificationApi.remove(id)
      setData((current) =>
        current ? { ...current, items: current.items.filter((item) => item.id !== id) } : current,
      )
      broadcastChange()
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to delete the notification.'))
    }
  }

  async function clearRead() {
    setBusy(true)
    try {
      await notificationApi.clearRead()
      load()
      broadcastChange()
      toast.success('Read notifications cleared.')
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to clear notifications.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description="Security alerts, scan results and account activity."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setUnreadOnly((value) => !value)}>
              {unreadOnly ? 'Show all' : 'Unread only'}
            </Button>
            <Button variant="outline" onClick={() => void markAllRead()} loading={busy}>
              <CheckCheck className="h-4 w-4" /> Mark all read
            </Button>
            <Button variant="ghost" onClick={() => void clearRead()} disabled={busy}>
              Clear read
            </Button>
          </div>
        }
      />

      <Card>
        {loading ? (
          <FullPageSpinner label="Loading notifications" />
        ) : !data || data.items.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={Bell}
              title={unreadOnly ? 'No unread notifications' : 'No notifications yet'}
              description="Alerts about scans and vulnerabilities will appear here."
            />
          </div>
        ) : (
          <>
            <ul className="divide-y divide-slate-100">
              {data.items.map((notification) => (
                <li key={notification.id} className={cn('group flex gap-3 px-5 py-4', !notification.read && 'bg-brand-50/40')}>
                  <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', notification.read ? 'bg-slate-200' : 'bg-brand-500')} />
                  <div className="min-w-0 flex-1">
                    <button type="button" onClick={() => void open(notification)} className="block w-full text-left">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className={cn('text-sm', notification.read ? 'font-medium text-slate-700' : 'font-semibold text-slate-900')}>
                          {notification.title}
                        </p>
                        {notification.severity ? <SeverityBadge severity={notification.severity} /> : null}
                      </div>
                      <p className="mt-1 text-sm leading-relaxed text-slate-600">{notification.message}</p>
                      <p className="mt-1 text-xs text-slate-400">{relativeTime(notification.created_at)}</p>
                    </button>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete notification"
                    className="mt-1 self-start rounded-md p-1 text-slate-300 opacity-0 transition hover:bg-slate-100 hover:text-red-500 group-hover:opacity-100"
                    onClick={() => void remove(notification.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
            <Pagination meta={data.meta} onPageChange={setPage} />
          </>
        )}
      </Card>
    </div>
  )
}
