import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { ProjectRow, ProjectStack } from '@/components/ui/project-layout'
import { Skeleton } from '@/components/ui/skeleton'

export function LoadingView() {
  const { t } = useTranslation()
  return <Skeleton data-testid="portal-loading-state" className="h-32 w-full" aria-label={t('common.loading')} />
}

// Skeletons shaped like the content they stand for, shown in the data region while the rest of the view stays usable.
export function RowsSkeleton({ rows = 6, testId = 'portal-loading-state' }: { rows?: number; testId?: string }) {
  const { t } = useTranslation()
  return (
    <ProjectStack className="gap-2" role="status" aria-label={t('common.loading')} data-testid={testId}>
      {Array.from({ length: rows }, (_, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: placeholder rows are static and never reorder
        <Skeleton key={index} className="h-10 w-full" />
      ))}
    </ProjectStack>
  )
}

export function BoardSkeleton({ columns = 4, testId = 'portal-loading-state' }: { columns?: number; testId?: string }) {
  const { t } = useTranslation()
  return (
    <ProjectRow className="items-start gap-3" role="status" aria-label={t('common.loading')} data-testid={testId}>
      {Array.from({ length: columns }, (_, column) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: placeholder cards are static and never reorder
        <ProjectStack key={column} className="min-w-56 flex-1 gap-2">
          <Skeleton className="h-6 w-24" />
          {Array.from({ length: 3 }, (_, card) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: placeholder cards are static and never reorder
            <Skeleton key={card} className="h-20 w-full rounded-lg" />
          ))}
        </ProjectStack>
      ))}
    </ProjectRow>
  )
}

export function ChartSkeleton({ testId = 'portal-loading-state' }: { testId?: string }) {
  const { t } = useTranslation()
  return <Skeleton role="status" aria-label={t('common.loading')} data-testid={testId} className="h-72 w-full rounded-lg" />
}

export function ErrorView({
  error,
  retry,
  testId = 'portal-error-state',
  retryTestId,
}: {
  error: Error
  retry?: () => void
  testId?: string
  retryTestId?: string
}) {
  const { t } = useTranslation()
  const retryId = retryTestId ?? (testId === 'portal-error-state' ? 'portal-retry-button' : `${testId}-retry-button`)

  return (
    <Alert variant="destructive" role="alert" data-testid={testId}>
      <AlertTitle>{t('common.actionFailed')}</AlertTitle>
      <AlertDescription>
        {error.message}
        {retry && (
          <Button variant="outline" onClick={retry} data-testid={retryId}>
            {t('common.tryAgain')}
          </Button>
        )}
      </AlertDescription>
    </Alert>
  )
}

export function EmptyView({ title, description, testId = 'portal-empty-state' }: { title: string; description: string; testId?: string }) {
  return (
    <Empty data-testid={testId}>
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}
