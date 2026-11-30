import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Toaster, toast } from '@/components/ui/toast'
import { PortalPage } from '@/features/portal'
import i18n from '@/shared/i18n'

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: {
      // i18n key of the toast shown when the mutation succeeds. Without it a success stays quiet, like auto-saves.
      success?: string
      // The view already explains a failure in place, so no error toast.
      silent?: boolean
    }
  }
}

// Every failed write says why in a toast. Writes that name a success message confirm it the same way.
const client = new QueryClient({
  defaultOptions: { queries: { retry: false } },
  mutationCache: new MutationCache({
    onError: (error, _variables, _result, mutation) => {
      if (!mutation.meta?.silent) toast.error(error.message || i18n.t('common.actionFailed'))
    },
    onSuccess: (_data, _variables, _result, mutation) => {
      if (mutation.meta?.success) toast.success(i18n.t(mutation.meta.success))
    },
  }),
})

function AppToaster() {
  const { t } = useTranslation()
  return <Toaster closeLabel={t('common.dismiss')} regionLabel={t('common.notificationsRegion')} />
}

export default function App() {
  return (
    <QueryClientProvider client={client}>
      <PortalPage />
      <AppToaster />
    </QueryClientProvider>
  )
}
