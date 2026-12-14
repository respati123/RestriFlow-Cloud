import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { FieldDescription, FieldTitle } from '@/components/ui/field'
import { ProjectRow, ProjectStack } from '@/components/ui/project-layout'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { KitNotices } from '../components/kit-notices'
import { KitStackChips } from '../components/kit-stack-picker'
import { RoleKit } from '../components/role-kit'
import { KIT_ROLES, type KitRole, type KitScope } from '../kit.model'
import { useKitBundle, usePublishKit } from '../kit.queries'

// The agent kit of a workspace, or with a null scope the app defaults. Read and download only: the CLI writes it.
// The title and Publish share a row; the role tabs and the role's stacks share the next one.
export function KitView({ scope }: { scope: KitScope }) {
  const { t } = useTranslation()
  const [role, setRole] = useState<KitRole>('backend')
  const workspace = scope !== null
  const bundle = useKitBundle(scope, role)
  const publish = usePublishKit(scope)
  return (
    <ProjectStack className="gap-4">
      <ProjectRow className="flex-wrap items-start justify-between gap-4">
        <ProjectStack className="min-w-0 gap-1">
          <FieldTitle>{t(workspace ? 'kit.workspaceTitle' : 'kit.adminTitle')}</FieldTitle>
          <FieldDescription>{t(workspace ? 'kit.workspaceDescription' : 'kit.adminDescription')}</FieldDescription>
        </ProjectStack>
        {bundle.data?.canManage && (
          <ProjectStack className="shrink-0 items-end gap-2">
            <Button type="button" size="sm" onClick={() => publish.mutate()} disabled={publish.isPending}>
              {t('kit.publish.button')}
            </Button>
            {publish.isSuccess && <FieldDescription className="text-xs/4">{t('kit.publish.done')}</FieldDescription>}
            {publish.error && <FieldDescription className="text-xs/4 text-destructive">{publish.error.message}</FieldDescription>}
          </ProjectStack>
        )}
      </ProjectRow>
      {scope !== null && bundle.data?.canManage && <KitNotices workspaceId={scope} />}
      <Tabs value={role} onValueChange={(value) => setRole(value as KitRole)}>
        <ProjectRow className="flex-wrap items-center justify-between gap-4">
          <TabsList>
            {KIT_ROLES.map((item) => (
              <TabsTrigger key={item} value={item} data-testid={`kit-tab-${item}`}>
                {t(`kit.roles.${item}`)}
              </TabsTrigger>
            ))}
          </TabsList>
          <KitStackChips scope={scope} role={role} />
        </ProjectRow>
        <TabsContent value={role}>
          <ProjectStack key={role} className="animate-in fade-in-0 slide-in-from-bottom-1 duration-150 ease-ui">
            <RoleKit scope={scope} role={role} />
          </ProjectStack>
        </TabsContent>
      </Tabs>
    </ProjectStack>
  )
}
