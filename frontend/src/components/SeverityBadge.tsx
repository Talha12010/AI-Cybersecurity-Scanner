import type { Severity } from '../types'
import { severityStyles } from '../lib/utils'
import { Badge } from './ui/Badge'

export function SeverityBadge({ severity }: { severity: Severity }) {
  return <Badge className={severityStyles[severity] ?? severityStyles.info}>{severity}</Badge>
}
