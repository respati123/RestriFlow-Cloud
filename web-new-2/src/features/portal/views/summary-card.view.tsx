import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card'

export function SummaryCard({ label, value, detail }: { label: string; value: string | number; detail: string }) {
  return (
    <Card className="min-w-0 gap-2 rounded-lg border-border bg-card p-4 shadow-none">
      <CardDescription className="text-sm/5 font-normal text-muted-foreground">{label}</CardDescription>
      <CardContent className="space-y-1 px-0">
        <CardTitle className="text-2xl/8 font-medium tracking-tight tabular-nums text-foreground">{value}</CardTitle>
        <CardDescription className="text-xs/4 text-muted-foreground">{detail}</CardDescription>
      </CardContent>
    </Card>
  )
}
