'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { useScheduler, getScheduleLogs, cronToHuman, pauseSchedule, resumeSchedule, triggerScheduleNow } from '@/lib/scheduler'
import type { ExecutionLog } from '@/lib/scheduler'
import { useLyzrAgentEvents } from '@/lib/lyzrAgentEvents'
import { AgentActivityPanel } from '@/components/AgentActivityPanel'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { RiSettings3Line, RiCloseLine, RiSendPlaneLine, RiAlertLine, RiInformationLine, RiLineChartLine, RiStockLine, RiTimeLine, RiMailLine, RiAddLine, RiPlayLine, RiPauseLine, RiRefreshLine, RiCheckLine, RiArrowUpLine, RiArrowDownLine, RiSearchLine } from 'react-icons/ri'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DAILY_STOCK_AGENT_ID = '6994ac13277b422741401c6d'
const ONDEMAND_QA_AGENT_ID = '6994abfaf494b62499364aa6'
const SCHEDULE_ID = '6994ac19399dfadeac378ed0'

const STORAGE_KEY = 'stockpulse-settings'

const SAMPLE_BRIEFING = {
  briefing_date: '2026-02-17',
  total_alerts: 5,
  action_items_count: 3,
  informational_count: 2,
  stock_alerts: [
    {
      ticker: 'AAPL',
      change_type: 'Analyst Rating Change',
      severity: 'action_needed',
      summary: 'Goldman Sachs upgraded AAPL from Neutral to Buy',
      details: 'Goldman Sachs analyst Michael Ng upgraded Apple to Buy with a $245 price target, citing strong iPhone 17 pre-order data and expanding services revenue. The upgrade follows better-than-expected Q1 2026 earnings.',
      source: 'Goldman Sachs Research'
    },
    {
      ticker: 'TSLA',
      change_type: 'Earnings Update',
      severity: 'action_needed',
      summary: 'Tesla Q4 deliveries missed estimates by 8%',
      details: 'Tesla reported 495,000 vehicle deliveries for Q4, below the consensus estimate of 538,000. The miss was attributed to production ramp challenges at the Austin Gigafactory for Cybertruck. Operating margin fell to 8.2% from 9.1% QoQ.',
      source: 'Tesla Investor Relations'
    },
    {
      ticker: 'GOOGL',
      change_type: 'Fundamental Shift',
      severity: 'action_needed',
      summary: 'Google Cloud surpassed $50B annual run rate',
      details: 'Alphabet reported that Google Cloud achieved a $50B annualized revenue run rate, growing 32% YoY. Cloud operating margins expanded to 11.4%, up from 5.2% a year ago. AI-driven workloads accounted for 35% of new cloud deals.',
      source: 'Alphabet Q4 Earnings Call'
    },
    {
      ticker: 'MSFT',
      change_type: 'Analyst Rating Change',
      severity: 'informational',
      summary: 'Morgan Stanley reaffirmed Overweight rating on MSFT',
      details: 'Morgan Stanley maintained its Overweight rating with a $480 price target. Analyst Keith Weiss noted that Azure revenue growth reaccelerated to 33% in constant currency, ahead of expectations.',
      source: 'Morgan Stanley Research'
    },
    {
      ticker: 'AMZN',
      change_type: 'Earnings Update',
      severity: 'informational',
      summary: 'AWS margins continue to expand in Q4 report',
      details: 'Amazon Web Services reported 28% revenue growth with operating margins of 33.6%, a new record. Management guided for continued margin expansion in 2026 as AI infrastructure investments begin generating returns.',
      source: 'Amazon Q4 Earnings Report'
    }
  ],
  portfolio_status: 'Your portfolio requires attention. Three stocks have significant changes that may warrant position adjustments. Overall portfolio sentiment is cautiously bullish with strong cloud and AI tailwinds.',
  email_sent: true,
  email_recipient: 'investor@example.com'
}

const SAMPLE_QA_RESPONSES = [
  {
    role: 'user' as const,
    content: 'Latest AAPL analyst ratings'
  },
  {
    role: 'agent' as const,
    content: '',
    data: {
      answer: 'Apple (AAPL) has seen a flurry of analyst activity this week. **Goldman Sachs** upgraded the stock to Buy from Neutral with a $245 price target, citing strong iPhone 17 pre-order data. **JPMorgan** maintained Overweight with a $240 target, while **Barclays** raised their target to $230 from $215.\n\nThe consensus rating across 42 analysts is now **Moderate Buy** with an average price target of $235, representing approximately 12% upside from the current price of $210.50.\n\n### Key Catalysts\n- iPhone 17 cycle expected to be strongest in 3 years\n- Services revenue grew 18% YoY to $25.3B\n- India market expansion driving new subscriber growth\n\n### Risks\n- Regulatory headwinds in EU (DMA compliance costs)\n- China market share erosion to Huawei',
      tickers_analyzed: ['AAPL'],
      key_metrics: [
        { metric_name: 'Current Price', value: '$210.50', context: 'Up 2.3% this week' },
        { metric_name: 'Consensus Rating', value: 'Moderate Buy', context: '42 analysts covering' },
        { metric_name: 'Avg Price Target', value: '$235.00', context: '12% upside potential' },
        { metric_name: 'P/E Ratio', value: '28.4x', context: 'Vs sector avg 24.1x' }
      ],
      sentiment: 'bullish',
      data_freshness: 'Real-time, as of Feb 17, 2026',
      follow_up_suggestions: [
        'Compare AAPL vs MSFT analyst sentiment',
        'Show AAPL earnings history',
        'What are the risks for AAPL this quarter?'
      ]
    }
  }
]

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface StockAlert {
  ticker: string
  change_type: string
  severity: string
  summary: string
  details: string
  source: string
}

interface BriefingData {
  briefing_date: string
  total_alerts: number
  action_items_count: number
  informational_count: number
  stock_alerts: StockAlert[]
  portfolio_status: string
  email_sent: boolean
  email_recipient: string
}

interface KeyMetric {
  metric_name: string
  value: string
  context: string
}

interface QAData {
  answer: string
  tickers_analyzed: string[]
  key_metrics: KeyMetric[]
  sentiment: string
  data_freshness: string
  follow_up_suggestions: string[]
}

interface ChatMessage {
  role: 'user' | 'agent'
  content: string
  data?: QAData
  timestamp: string
}

interface Settings {
  watchlist: string[]
  email: string
  deliveryHour: string
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-medium text-sm mt-3 mb-1 tracking-wide">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-medium text-base mt-3 mb-1 tracking-wide">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-medium text-lg mt-4 mb-2 tracking-wide">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm leading-relaxed">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm leading-relaxed">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm leading-relaxed">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? <strong key={i} className="font-medium">{part}</strong> : part
  )
}

function getDefaultSettings(): Settings {
  return {
    watchlist: ['AAPL', 'MSFT', 'GOOGL', 'AMZN', 'TSLA'],
    email: '',
    deliveryHour: '7'
  }
}

function loadSettings(): Settings {
  if (typeof window === 'undefined') return getDefaultSettings()
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored) {
      const parsed = JSON.parse(stored)
      return { ...getDefaultSettings(), ...parsed }
    }
  } catch {
    // ignore
  }
  return getDefaultSettings()
}

function saveSettings(settings: Settings) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // ignore
  }
}

function formatDate(dateStr: string): string {
  if (!dateStr) return '--'
  try {
    const d = new Date(dateStr)
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  } catch {
    return dateStr
  }
}

function formatDateTime(dateStr: string): string {
  if (!dateStr) return '--'
  try {
    const d = new Date(dateStr)
    return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  } catch {
    return dateStr
  }
}

// ---------------------------------------------------------------------------
// Sub-components (defined above Page)
// ---------------------------------------------------------------------------

function BriefingHeader({ data }: { data: BriefingData | null }) {
  if (!data) {
    return (
      <div className="mb-8">
        <p className="text-sm text-muted-foreground tracking-widest uppercase font-sans">Latest Briefing</p>
        <p className="text-muted-foreground text-sm mt-2 font-sans font-light leading-relaxed">No analysis data yet. Run an analysis or wait for the next scheduled run.</p>
      </div>
    )
  }

  return (
    <div className="mb-8">
      <div className="flex items-baseline justify-between flex-wrap gap-2">
        <div>
          <p className="text-xs text-muted-foreground tracking-widest uppercase font-sans mb-1">Market Briefing</p>
          <p className="text-2xl font-serif font-medium tracking-wide">{formatDate(data.briefing_date)}</p>
        </div>
        <div className="flex items-center gap-4 text-sm font-sans">
          <span className="text-foreground font-light"><span className="font-medium">{data.action_items_count ?? 0}</span> action items</span>
          <Separator orientation="vertical" className="h-4" />
          <span className="text-muted-foreground font-light"><span className="font-medium">{data.informational_count ?? 0}</span> informational</span>
          <Separator orientation="vertical" className="h-4" />
          <span className="text-muted-foreground font-light"><span className="font-medium">{data.total_alerts ?? 0}</span> total</span>
        </div>
      </div>
      {data.portfolio_status && (
        <p className="mt-4 text-sm text-muted-foreground font-sans font-light leading-relaxed max-w-3xl">{data.portfolio_status}</p>
      )}
      {data.email_sent && data.email_recipient && (
        <div className="flex items-center gap-2 mt-3 text-xs text-muted-foreground font-sans">
          <RiMailLine className="w-3.5 h-3.5" />
          <span className="font-light">Briefing sent to {data.email_recipient}</span>
        </div>
      )}
    </div>
  )
}

function AlertCard({ alert }: { alert: StockAlert }) {
  const [expanded, setExpanded] = useState(false)
  const isAction = alert.severity === 'action_needed'

  return (
    <Card className="border transition-all duration-300 hover:shadow-md">
      <CardContent className="p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 mb-2">
              <span className="font-serif text-xl font-medium tracking-wide">{alert.ticker}</span>
              <Badge variant={isAction ? 'destructive' : 'secondary'} className="text-xs tracking-wider uppercase font-sans font-light">
                {isAction ? <RiAlertLine className="w-3 h-3 mr-1" /> : <RiInformationLine className="w-3 h-3 mr-1" />}
                {isAction ? 'Action Needed' : 'Informational'}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground tracking-widest uppercase font-sans mb-2">{alert.change_type}</p>
            <p className="text-sm font-sans font-light leading-relaxed">{alert.summary}</p>
          </div>
        </div>

        {expanded && (
          <div className="mt-4 pt-4 border-t border-border">
            <p className="text-sm font-sans font-light leading-relaxed text-muted-foreground">{alert.details}</p>
            <p className="text-xs text-muted-foreground mt-3 font-sans tracking-wide">Source: {alert.source}</p>
          </div>
        )}

        <button onClick={() => setExpanded(!expanded)} className="mt-3 text-xs text-primary font-sans tracking-widest uppercase hover:underline underline-offset-4 transition-all">
          {expanded ? 'Show Less' : 'Read More'}
        </button>
      </CardContent>
    </Card>
  )
}

function SentimentBadge({ sentiment }: { sentiment: string }) {
  const s = (sentiment ?? '').toLowerCase()
  let color = 'bg-muted text-muted-foreground'
  let icon = null
  if (s === 'bullish') {
    color = 'bg-green-50 text-green-700 border border-green-200'
    icon = <RiArrowUpLine className="w-3 h-3" />
  } else if (s === 'bearish') {
    color = 'bg-red-50 text-red-700 border border-red-200'
    icon = <RiArrowDownLine className="w-3 h-3" />
  } else if (s === 'neutral') {
    color = 'bg-secondary text-secondary-foreground border border-border'
  } else if (s === 'mixed') {
    color = 'bg-amber-50 text-amber-700 border border-amber-200'
  }

  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs tracking-widest uppercase font-sans font-light ${color}`}>
      {icon}
      {sentiment ?? 'N/A'}
    </span>
  )
}

function MetricsTable({ metrics }: { metrics: KeyMetric[] }) {
  if (!Array.isArray(metrics) || metrics.length === 0) return null
  return (
    <div className="border border-border mt-4">
      <div className="grid grid-cols-3 text-xs tracking-widest uppercase font-sans text-muted-foreground p-3 border-b border-border bg-secondary/50">
        <span>Metric</span>
        <span>Value</span>
        <span>Context</span>
      </div>
      {metrics.map((m, i) => (
        <div key={i} className="grid grid-cols-3 text-sm font-sans font-light p-3 border-b border-border last:border-b-0">
          <span className="text-foreground">{m.metric_name ?? '--'}</span>
          <span className="font-medium">{m.value ?? '--'}</span>
          <span className="text-muted-foreground text-xs">{m.context ?? ''}</span>
        </div>
      ))}
    </div>
  )
}

function AgentChatBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user'

  if (isUser) {
    return (
      <div className="flex justify-end mb-6">
        <div className="max-w-[75%] bg-primary text-primary-foreground p-4">
          <p className="text-sm font-sans font-light leading-relaxed">{message.content}</p>
        </div>
      </div>
    )
  }

  const data = message.data
  const answer = data?.answer ?? message.content ?? ''
  const tickers = Array.isArray(data?.tickers_analyzed) ? data.tickers_analyzed : []
  const metrics = Array.isArray(data?.key_metrics) ? data.key_metrics : []
  const suggestions = Array.isArray(data?.follow_up_suggestions) ? data.follow_up_suggestions : []

  return (
    <div className="flex justify-start mb-6">
      <div className="max-w-[85%] bg-card border border-border p-5">
        {tickers.length > 0 && (
          <div className="flex items-center gap-2 mb-3">
            {tickers.map((t, i) => (
              <span key={i} className="text-xs font-serif font-medium tracking-wide bg-secondary px-2 py-0.5">{t}</span>
            ))}
            {data?.sentiment && (
              <>
                <Separator orientation="vertical" className="h-4 mx-1" />
                <SentimentBadge sentiment={data.sentiment} />
              </>
            )}
          </div>
        )}

        {answer && renderMarkdown(answer)}

        <MetricsTable metrics={metrics} />

        {data?.data_freshness && (
          <div className="flex items-center gap-2 mt-4 text-xs text-muted-foreground font-sans">
            <RiTimeLine className="w-3 h-3" />
            <span className="font-light">{data.data_freshness}</span>
          </div>
        )}

        {suggestions.length > 0 && (
          <div className="mt-4 pt-3 border-t border-border">
            <p className="text-xs text-muted-foreground tracking-widest uppercase font-sans mb-2">Follow-up</p>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s, i) => (
                <span key={i} className="text-xs font-sans font-light text-primary border border-border px-2 py-1 cursor-default">{s}</span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function ScheduleSection({
  scheduleData,
  logs,
  logsLoading,
  onToggle,
  onTrigger,
  onRefreshLogs,
  toggling,
  triggering,
}: {
  scheduleData: { is_active: boolean; cron_expression: string; timezone: string; next_run_time: string | null; last_run_at: string | null } | null
  logs: ExecutionLog[]
  logsLoading: boolean
  onToggle: () => void
  onTrigger: () => void
  onRefreshLogs: () => void
  toggling: boolean
  triggering: boolean
}) {
  return (
    <Card className="border mt-6">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm tracking-widest uppercase font-sans font-light">Schedule Management</CardTitle>
          <Button variant="ghost" size="sm" onClick={onRefreshLogs} className="h-7 w-7 p-0">
            <RiRefreshLine className="w-3.5 h-3.5" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {scheduleData ? (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm font-sans">
              <div>
                <p className="text-xs text-muted-foreground tracking-widest uppercase mb-1">Status</p>
                <Badge variant={scheduleData.is_active ? 'default' : 'secondary'} className="text-xs tracking-wider uppercase font-light">
                  {scheduleData.is_active ? 'Active' : 'Paused'}
                </Badge>
              </div>
              <div>
                <p className="text-xs text-muted-foreground tracking-widest uppercase mb-1">Frequency</p>
                <p className="font-light">{scheduleData.cron_expression ? cronToHuman(scheduleData.cron_expression) : '--'}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground tracking-widest uppercase mb-1">Timezone</p>
                <p className="font-light">{scheduleData.timezone ?? '--'}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground tracking-widest uppercase mb-1">Next Run</p>
                <p className="font-light">{scheduleData.next_run_time ? formatDateTime(scheduleData.next_run_time) : '--'}</p>
              </div>
            </div>

            <Separator />

            <div className="flex items-center gap-3">
              {scheduleData.is_active ? (
                <Button variant="outline" size="sm" onClick={onToggle} disabled={toggling} className="text-xs tracking-widest uppercase font-sans font-light">
                  {toggling ? <RiRefreshLine className="w-3.5 h-3.5 mr-2 animate-spin" /> : <RiPauseLine className="w-3.5 h-3.5 mr-2" />}
                  Pause Schedule
                </Button>
              ) : (
                <Button variant="outline" size="sm" onClick={onToggle} disabled={toggling} className="text-xs tracking-widest uppercase font-sans font-light">
                  {toggling ? <RiRefreshLine className="w-3.5 h-3.5 mr-2 animate-spin" /> : <RiPlayLine className="w-3.5 h-3.5 mr-2" />}
                  Resume Schedule
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={onTrigger} disabled={triggering} className="text-xs tracking-widest uppercase font-sans font-light">
                {triggering ? <RiRefreshLine className="w-3.5 h-3.5 mr-2 animate-spin" /> : <RiPlayLine className="w-3.5 h-3.5 mr-2" />}
                Run Now
              </Button>
            </div>

            {/* Execution Logs */}
            <div>
              <p className="text-xs text-muted-foreground tracking-widest uppercase font-sans mb-2">Recent Executions</p>
              {logsLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                </div>
              ) : logs.length > 0 ? (
                <div className="border border-border">
                  {logs.map((log, i) => (
                    <div key={log.id ?? i} className="flex items-center justify-between p-3 border-b border-border last:border-b-0 text-sm font-sans">
                      <div className="flex items-center gap-2">
                        {log.success ? <RiCheckLine className="w-3.5 h-3.5 text-green-600" /> : <RiAlertLine className="w-3.5 h-3.5 text-red-500" />}
                        <span className="font-light text-xs">{formatDateTime(log.executed_at)}</span>
                      </div>
                      <Badge variant={log.success ? 'secondary' : 'destructive'} className="text-xs font-light">{log.success ? 'Success' : 'Failed'}</Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground font-sans font-light">No execution history available.</p>
              )}
            </div>
          </>
        ) : (
          <div className="space-y-2">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-4 w-32" />
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function AgentInfoSection({ activeAgentId }: { activeAgentId: string | null }) {
  const agents = [
    { id: DAILY_STOCK_AGENT_ID, name: 'Daily Stock Analysis', purpose: 'Automated watchlist analysis and email briefings' },
    { id: ONDEMAND_QA_AGENT_ID, name: 'On-Demand Stock Q&A', purpose: 'Interactive stock research and analysis' },
  ]
  return (
    <div className="border border-border p-4 mt-6">
      <p className="text-xs text-muted-foreground tracking-widest uppercase font-sans mb-3">Powered By</p>
      <div className="space-y-2">
        {agents.map(a => (
          <div key={a.id} className="flex items-center gap-3 text-sm font-sans">
            <div className={`w-1.5 h-1.5 rounded-full ${activeAgentId === a.id ? 'bg-green-500 animate-pulse' : 'bg-border'}`} />
            <span className="font-medium tracking-wide">{a.name}</span>
            <Separator orientation="vertical" className="h-3" />
            <span className="text-muted-foreground font-light text-xs">{a.purpose}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main Page
// ---------------------------------------------------------------------------

export default function Page() {
  // --- State ---
  const [activeTab, setActiveTab] = useState('dashboard')
  const [showSample, setShowSample] = useState(false)
  const [settings, setSettings] = useState<Settings>(getDefaultSettings)
  const [newTicker, setNewTicker] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)

  // Dashboard state
  const [briefing, setBriefing] = useState<BriefingData | null>(null)
  const [analysisLoading, setAnalysisLoading] = useState(false)
  const [analysisError, setAnalysisError] = useState<string | null>(null)

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [chatInput, setChatInput] = useState('')
  const [chatLoading, setChatLoading] = useState(false)
  const [chatError, setChatError] = useState<string | null>(null)
  const chatEndRef = useRef<HTMLDivElement>(null)

  // Schedule state
  const { schedules, loading: schedLoading, fetchSchedules, toggleSchedule } = useScheduler()
  const [logs, setLogs] = useState<ExecutionLog[]>([])
  const [logsLoading, setLogsLoading] = useState(false)
  const [toggling, setToggling] = useState(false)
  const [triggering, setTriggering] = useState(false)

  // Agent activity monitoring
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const agentActivity = useLyzrAgentEvents(sessionId)

  // --- Effects ---
  useEffect(() => {
    const loaded = loadSettings()
    setSettings(loaded)
  }, [])

  useEffect(() => {
    fetchSchedules()
    loadLogs()
  }, [])

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages])

  // Sample data toggle
  useEffect(() => {
    if (showSample) {
      setBriefing(SAMPLE_BRIEFING)
      const now = new Date().toISOString()
      setMessages(SAMPLE_QA_RESPONSES.map(m => ({
        role: m.role,
        content: m.content,
        data: m.role === 'agent' ? (m as typeof SAMPLE_QA_RESPONSES[1]).data : undefined,
        timestamp: now,
      })))
    } else {
      setBriefing(null)
      setMessages([])
    }
  }, [showSample])

  // --- Callbacks ---
  const loadLogs = useCallback(async () => {
    setLogsLoading(true)
    const result = await getScheduleLogs(SCHEDULE_ID, { limit: 5 })
    if (result.success) {
      setLogs(Array.isArray(result.executions) ? result.executions : [])
    }
    setLogsLoading(false)
  }, [])

  const handleRunAnalysis = useCallback(async () => {
    setAnalysisLoading(true)
    setAnalysisError(null)
    setActiveAgentId(DAILY_STOCK_AGENT_ID)
    agentActivity.setProcessing(true)

    const watchlistStr = settings.watchlist.join(', ')
    const message = settings.email
      ? `Analyze the following stocks: ${watchlistStr}. Send the briefing email to ${settings.email}.`
      : `Analyze the following stocks: ${watchlistStr}.`

    const result = await callAIAgent(message, DAILY_STOCK_AGENT_ID)

    if (result.session_id) {
      setSessionId(result.session_id)
    }

    if (result.success) {
      const data = result.response?.result
      if (data) {
        setBriefing({
          briefing_date: data.briefing_date ?? '',
          total_alerts: data.total_alerts ?? 0,
          action_items_count: data.action_items_count ?? 0,
          informational_count: data.informational_count ?? 0,
          stock_alerts: Array.isArray(data.stock_alerts) ? data.stock_alerts : [],
          portfolio_status: data.portfolio_status ?? '',
          email_sent: data.email_sent ?? false,
          email_recipient: data.email_recipient ?? '',
        })
      }
    } else {
      setAnalysisError(result.error ?? 'Analysis failed. Please try again.')
    }

    setAnalysisLoading(false)
    agentActivity.setProcessing(false)
    setActiveAgentId(null)
  }, [settings, agentActivity])

  const handleToggleSchedule = useCallback(async () => {
    const schedule = schedules.find(s => s.id === SCHEDULE_ID)
    if (!schedule) return
    setToggling(true)

    if (schedule.is_active) {
      await pauseSchedule(SCHEDULE_ID)
    } else {
      await resumeSchedule(SCHEDULE_ID)
    }

    await fetchSchedules()
    setToggling(false)
  }, [schedules, fetchSchedules])

  const handleTriggerNow = useCallback(async () => {
    setTriggering(true)
    await triggerScheduleNow(SCHEDULE_ID)
    setTriggering(false)
    setTimeout(() => loadLogs(), 3000)
  }, [loadLogs])

  const handleSendMessage = useCallback(async (text?: string) => {
    const query = text ?? chatInput.trim()
    if (!query) return

    const now = new Date().toISOString()
    const userMsg: ChatMessage = { role: 'user', content: query, timestamp: now }
    setMessages(prev => [...prev, userMsg])
    setChatInput('')
    setChatLoading(true)
    setChatError(null)
    setActiveAgentId(ONDEMAND_QA_AGENT_ID)
    agentActivity.setProcessing(true)

    const result = await callAIAgent(query, ONDEMAND_QA_AGENT_ID)

    if (result.session_id) {
      setSessionId(result.session_id)
    }

    if (result.success) {
      const data = result.response?.result
      const agentMsg: ChatMessage = {
        role: 'agent',
        content: data?.answer ?? result.response?.message ?? '',
        data: data ? {
          answer: data.answer ?? '',
          tickers_analyzed: Array.isArray(data.tickers_analyzed) ? data.tickers_analyzed : [],
          key_metrics: Array.isArray(data.key_metrics) ? data.key_metrics : [],
          sentiment: data.sentiment ?? '',
          data_freshness: data.data_freshness ?? '',
          follow_up_suggestions: Array.isArray(data.follow_up_suggestions) ? data.follow_up_suggestions : [],
        } : undefined,
        timestamp: new Date().toISOString(),
      }
      setMessages(prev => [...prev, agentMsg])
    } else {
      setChatError(result.error ?? 'Failed to get a response. Please try again.')
    }

    setChatLoading(false)
    agentActivity.setProcessing(false)
    setActiveAgentId(null)
  }, [chatInput, agentActivity])

  const handleAddTicker = useCallback(() => {
    const ticker = newTicker.trim().toUpperCase()
    if (ticker && !settings.watchlist.includes(ticker)) {
      const updated = { ...settings, watchlist: [...settings.watchlist, ticker] }
      setSettings(updated)
      saveSettings(updated)
    }
    setNewTicker('')
  }, [newTicker, settings])

  const handleRemoveTicker = useCallback((ticker: string) => {
    const updated = { ...settings, watchlist: settings.watchlist.filter(t => t !== ticker) }
    setSettings(updated)
    saveSettings(updated)
  }, [settings])

  const handleSaveSettings = useCallback(() => {
    saveSettings(settings)
    setSettingsOpen(false)
  }, [settings])

  // Derived
  const currentSchedule = schedules.find(s => s.id === SCHEDULE_ID) ?? null
  const scheduleInfo = currentSchedule ? {
    is_active: currentSchedule.is_active,
    cron_expression: currentSchedule.cron_expression,
    timezone: currentSchedule.timezone,
    next_run_time: currentSchedule.next_run_time,
    last_run_at: currentSchedule.last_run_at,
  } : null

  const alerts = briefing ? (Array.isArray(briefing.stock_alerts) ? briefing.stock_alerts : []) : []
  const actionAlerts = alerts.filter(a => a.severity === 'action_needed')
  const infoAlerts = alerts.filter(a => a.severity !== 'action_needed')
  const sortedAlerts = [...actionAlerts, ...infoAlerts]

  const suggestedPrompts = [
    'Latest AAPL analyst ratings',
    'TSLA earnings summary',
    'Portfolio overview',
  ]

  return (
    <div className="min-h-screen bg-background text-foreground font-sans">
      {/* Top Navigation */}
      <header className="border-b border-border bg-card">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-8">
            <h1 className="font-serif text-xl font-medium tracking-[0.2em] text-foreground">STOCKPULSE</h1>
            <nav className="flex items-center gap-1">
              <button onClick={() => setActiveTab('dashboard')} className={`px-4 py-2 text-xs tracking-widest uppercase font-sans transition-all duration-300 ${activeTab === 'dashboard' ? 'text-foreground border-b-2 border-primary font-medium' : 'text-muted-foreground hover:text-foreground font-light'}`}>
                Dashboard
              </button>
              <button onClick={() => setActiveTab('ask')} className={`px-4 py-2 text-xs tracking-widest uppercase font-sans transition-all duration-300 ${activeTab === 'ask' ? 'text-foreground border-b-2 border-primary font-medium' : 'text-muted-foreground hover:text-foreground font-light'}`}>
                Ask
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-4">
            {/* Sample Data Toggle */}
            <div className="flex items-center gap-2">
              <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground tracking-widest uppercase font-sans font-light cursor-pointer">Sample Data</Label>
              <Switch id="sample-toggle" checked={showSample} onCheckedChange={setShowSample} />
            </div>

            {/* Settings */}
            <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                  <RiSettings3Line className="w-4 h-4" />
                </Button>
              </SheetTrigger>
              <SheetContent className="w-[360px] bg-card border-l border-border">
                <SheetHeader>
                  <SheetTitle className="font-serif text-lg tracking-wide">Settings</SheetTitle>
                </SheetHeader>
                <div className="mt-6 space-y-6">
                  {/* Watchlist */}
                  <div>
                    <Label className="text-xs text-muted-foreground tracking-widest uppercase font-sans">Watchlist</Label>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {settings.watchlist.map(t => (
                        <span key={t} className="inline-flex items-center gap-1 bg-secondary text-secondary-foreground px-2 py-1 text-xs font-serif tracking-wide">
                          {t}
                          <button onClick={() => handleRemoveTicker(t)} className="text-muted-foreground hover:text-foreground transition-colors ml-1">
                            <RiCloseLine className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 mt-3">
                      <Input value={newTicker} onChange={e => setNewTicker(e.target.value)} placeholder="Add ticker" className="text-sm font-sans h-8" onKeyDown={e => { if (e.key === 'Enter') handleAddTicker() }} />
                      <Button variant="outline" size="sm" onClick={handleAddTicker} className="h-8 w-8 p-0">
                        <RiAddLine className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>

                  <Separator />

                  {/* Email */}
                  <div>
                    <Label htmlFor="email-input" className="text-xs text-muted-foreground tracking-widest uppercase font-sans">Recipient Email</Label>
                    <Input id="email-input" type="email" value={settings.email} onChange={e => setSettings(prev => ({ ...prev, email: e.target.value }))} placeholder="you@example.com" className="mt-2 text-sm font-sans h-9" />
                  </div>

                  <Separator />

                  {/* Delivery Time */}
                  <div>
                    <Label className="text-xs text-muted-foreground tracking-widest uppercase font-sans">Delivery Time (ET)</Label>
                    <Select value={settings.deliveryHour} onValueChange={val => setSettings(prev => ({ ...prev, deliveryHour: val }))}>
                      <SelectTrigger className="mt-2 text-sm font-sans h-9">
                        <SelectValue placeholder="Select hour" />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: 24 }, (_, i) => (
                          <SelectItem key={i} value={String(i)} className="text-sm font-sans">{`${i.toString().padStart(2, '0')}:00`}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <Separator />

                  <Button onClick={handleSaveSettings} className="w-full text-xs tracking-widest uppercase font-sans font-light">
                    <RiCheckLine className="w-3.5 h-3.5 mr-2" />
                    Save Settings
                  </Button>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-6 py-8">
        {/* Dashboard Tab */}
        {activeTab === 'dashboard' && (
          <div>
            <BriefingHeader data={briefing} />

            {/* Run Analysis Button */}
            <div className="flex items-center gap-4 mb-8">
              <Button onClick={handleRunAnalysis} disabled={analysisLoading} className="text-xs tracking-widest uppercase font-sans font-light">
                {analysisLoading ? <RiRefreshLine className="w-3.5 h-3.5 mr-2 animate-spin" /> : <RiStockLine className="w-3.5 h-3.5 mr-2" />}
                {analysisLoading ? 'Analyzing...' : 'Run Analysis Now'}
              </Button>
              {analysisError && (
                <p className="text-sm text-destructive font-sans font-light">{analysisError}</p>
              )}
            </div>

            {/* Loading Skeleton */}
            {analysisLoading && (
              <div className="space-y-4 mb-8">
                <Skeleton className="h-32 w-full" />
                <Skeleton className="h-32 w-full" />
                <Skeleton className="h-32 w-full" />
              </div>
            )}

            {/* Stock Alert Cards */}
            {!analysisLoading && sortedAlerts.length > 0 && (
              <div className="space-y-4 mb-8">
                {sortedAlerts.map((alert, i) => (
                  <AlertCard key={`${alert.ticker}-${i}`} alert={alert} />
                ))}
              </div>
            )}

            {/* Empty State */}
            {!analysisLoading && sortedAlerts.length === 0 && !briefing && (
              <Card className="border">
                <CardContent className="flex flex-col items-center justify-center py-16">
                  <RiLineChartLine className="w-12 h-12 text-muted-foreground/30 mb-4" />
                  <p className="text-sm text-muted-foreground font-sans font-light tracking-wide">No significant changes detected -- your portfolio is steady.</p>
                  <p className="text-xs text-muted-foreground/60 font-sans font-light mt-2">Run an analysis or wait for the next scheduled briefing.</p>
                </CardContent>
              </Card>
            )}

            {/* Schedule Management */}
            <ScheduleSection
              scheduleData={scheduleInfo}
              logs={logs}
              logsLoading={logsLoading}
              onToggle={handleToggleSchedule}
              onTrigger={handleTriggerNow}
              onRefreshLogs={loadLogs}
              toggling={toggling}
              triggering={triggering}
            />

            {/* Agent Info */}
            <AgentInfoSection activeAgentId={activeAgentId} />
          </div>
        )}

        {/* Ask Tab */}
        {activeTab === 'ask' && (
          <div className="flex flex-col" style={{ height: 'calc(100vh - 180px)' }}>
            {/* Chat Messages */}
            <ScrollArea className="flex-1 pr-4">
              <div className="py-4">
                {messages.length === 0 && !chatLoading && (
                  <div className="flex flex-col items-center justify-center py-20">
                    <RiSearchLine className="w-12 h-12 text-muted-foreground/30 mb-4" />
                    <p className="font-serif text-lg tracking-wide text-foreground mb-2">Ask about any stock</p>
                    <p className="text-sm text-muted-foreground font-sans font-light mb-8">Get real-time analysis, ratings, and insights</p>

                    {/* Suggested Prompts */}
                    <div className="flex flex-wrap gap-3 justify-center">
                      {suggestedPrompts.map((prompt, i) => (
                        <button key={i} onClick={() => handleSendMessage(prompt)} className="border border-border px-4 py-2 text-sm font-sans font-light text-foreground hover:bg-secondary transition-all duration-300 tracking-wide">
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((msg, i) => (
                  <AgentChatBubble key={i} message={msg} />
                ))}

                {/* Chat Loading */}
                {chatLoading && (
                  <div className="flex justify-start mb-6">
                    <div className="bg-card border border-border p-5 max-w-[85%]">
                      <div className="space-y-2">
                        <Skeleton className="h-4 w-64" />
                        <Skeleton className="h-4 w-48" />
                        <Skeleton className="h-4 w-56" />
                      </div>
                    </div>
                  </div>
                )}

                {chatError && (
                  <div className="flex justify-start mb-6">
                    <div className="bg-destructive/5 border border-destructive/20 p-4 max-w-[85%]">
                      <p className="text-sm text-destructive font-sans font-light">{chatError}</p>
                    </div>
                  </div>
                )}

                <div ref={chatEndRef} />
              </div>
            </ScrollArea>

            {/* Chat Input */}
            <div className="border-t border-border pt-4 mt-auto">
              <div className="flex items-center gap-3">
                <Input value={chatInput} onChange={e => setChatInput(e.target.value)} placeholder="Ask about any stock..." className="flex-1 text-sm font-sans h-10" onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage() } }} disabled={chatLoading} />
                <Button onClick={() => handleSendMessage()} disabled={chatLoading || !chatInput.trim()} className="h-10 px-4 text-xs tracking-widest uppercase font-sans font-light">
                  <RiSendPlaneLine className="w-4 h-4" />
                </Button>
              </div>

              {/* Suggested prompts below input if messages exist */}
              {messages.length > 0 && (
                <div className="flex gap-2 mt-3 flex-wrap">
                  {suggestedPrompts.map((prompt, i) => (
                    <button key={i} onClick={() => handleSendMessage(prompt)} className="text-xs font-sans font-light text-muted-foreground border border-border px-3 py-1 hover:bg-secondary transition-all duration-300 tracking-wide">
                      {prompt}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Agent Info */}
            <AgentInfoSection activeAgentId={activeAgentId} />
          </div>
        )}

        {/* Agent Activity Panel */}
        <div className="mt-6">
          <AgentActivityPanel
            isConnected={agentActivity.isConnected}
            events={agentActivity.events}
            thinkingEvents={agentActivity.thinkingEvents}
            lastThinkingMessage={agentActivity.lastThinkingMessage}
            activeAgentId={agentActivity.activeAgentId}
            activeAgentName={agentActivity.activeAgentName}
            isProcessing={agentActivity.isProcessing}
          />
        </div>
      </main>
    </div>
  )
}
