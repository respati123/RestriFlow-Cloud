import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { useKitNotices } from '../kit.queries'

// A default changed for a role this workspace overrides. The workspace keeps its own text until the owner publishes again.
export function KitNotices({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation()
  const notices = useKitNotices(workspaceId, true)
  if (!notices.data || notices.data.length === 0) return null
  return (
    <Alert data-testid="kit-notices">
      <AlertTitle>{t('kit.notices.title')}</AlertTitle>
      <AlertDescription>
        <ProjectStack className="gap-1">
          {notices.data.map((role) => (
            <ProjectText key={role}>{t('kit.notices.role', { role: t(`kit.roles.${role}`) })}</ProjectText>
          ))}
        </ProjectStack>
      </AlertDescription>
    </Alert>
  )
}
