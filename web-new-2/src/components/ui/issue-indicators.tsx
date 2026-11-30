import {
  AlertOctagon,
  Bookmark,
  Bug,
  Check,
  CheckSquare,
  Circle,
  CircleDashed,
  CircleDot,
  Compass,
  Eye,
  Layers,
  SignalHigh,
  SignalLow,
  SignalMedium,
} from "lucide-react"
import { cn } from "cn"
import { issueTypeTone, priorityTone, statusTone, toneText } from "@/components/ui/tone"

function ProgressBar({
  value,
  tone = "primary",
  className,
}: {
  value: number
  tone?: "primary" | "success"
  className?: string
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)))
  return (
    <div
      data-slot="progress-bar"
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-secondary", className)}
    >
      <div
        className={cn(
          "h-full rounded-full transition-all duration-200",
          tone === "success" ? "bg-success" : "bg-primary"
        )}
        style={{ width: `${clamped}%` }}
      />
    </div>
  )
}

function StatusIcon({
  status,
  className,
}: {
  status: string | null
  className?: string
}) {
  const tone = cn("size-3.5 shrink-0", toneText[statusTone(status)], className)
  if (status === "done") return <Check className={tone} />
  if (status === "in_review" || status === "in_qa") return <Eye className={tone} />
  if (status === "in_progress") return <CircleDot className={tone} />
  if (status === "in_design") return <Compass className={tone} />
  if (status === "ready") return <CircleDashed className={tone} />
  return <Circle className={tone} />
}

function PriorityIcon({
  priority,
  className,
}: {
  priority: "low" | "medium" | "high" | "urgent"
  className?: string
}) {
  const tone = cn("size-3.5 shrink-0", toneText[priorityTone(priority)], className)
  if (priority === "urgent") return <AlertOctagon className={tone} />
  if (priority === "high") return <SignalHigh className={tone} />
  if (priority === "medium") return <SignalMedium className={tone} />
  return <SignalLow className={tone} />
}

function IssueTypeIcon({
  type,
  className,
}: {
  type: "epic" | "story" | "task" | "bug" | "subtask"
  className?: string
}) {
  const tone = cn("size-3.5 shrink-0", toneText[issueTypeTone(type)], className)
  if (type === "bug") return <Bug className={tone} />
  if (type === "epic") return <Layers className={tone} />
  if (type === "story") return <Bookmark className={tone} />
  return <CheckSquare className={tone} />
}

// A small ring that fills with progress, for counts such as "2/4" next to a checklist.
function ProgressRing({ value, className }: { value: number; className?: string }) {
  const clamped = Math.max(0, Math.min(100, value))
  const radius = 7
  const circumference = 2 * Math.PI * radius
  return (
    <svg viewBox="0 0 18 18" className={cn("size-4.5 shrink-0 -rotate-90", className)} aria-hidden>
      <circle cx="9" cy="9" r={radius} fill="none" stroke="var(--border)" strokeWidth="2.25" />
      <circle
        cx="9"
        cy="9"
        r={radius}
        fill="none"
        stroke={clamped === 100 ? "var(--tone-green)" : "var(--tone-blue)"}
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - clamped / 100)}
        className="transition-[stroke-dashoffset] duration-200"
      />
    </svg>
  )
}

export { IssueTypeIcon, PriorityIcon, ProgressBar, ProgressRing, StatusIcon }
