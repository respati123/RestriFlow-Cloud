import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ProductMark } from '@/components/product-mark'
import { AuthWorkbenchPreview } from '@/components/ui/auth-workbench-preview'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter } from '@/components/ui/card'
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldTitle } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { PortalViewModel } from '../hooks/use-portal.viewmodel'
import { LanguageSelect } from './language-select.view'
import { ErrorView } from './state.view'

export function AuthView({ vm }: { vm: PortalViewModel }) {
  const { t } = useTranslation()
  const [showPassword, setShowPassword] = useState(false)
  const hasEmail = vm.mode !== 'reset'
  const hasPassword = vm.mode !== 'forgot'
  const isLogin = vm.mode === 'login'
  const isRegister = vm.mode === 'register'
  // A join link that the server rejects has no form to fill in, so the page says so and offers sign-in.
  const inviteInvalid = isRegister && !!vm.inviteError

  const titles: Record<string, string> = {
    login: t('auth.titleLogin'),
    register: inviteInvalid ? t('auth.titleInviteInvalid') : t('auth.titleRegister'),
    forgot: t('auth.titleForgot'),
    reset: t('auth.titleReset'),
  }

  const descriptions: Record<string, string> = {
    login: t('auth.descLogin'),
    register: inviteInvalid ? t('auth.descInviteInvalid') : t('auth.descRegister'),
    forgot: t('auth.descForgot'),
    reset: t('auth.descReset'),
  }

  const canSubmit = !vm.auth.isPending && (vm.mode === 'reset' || vm.email.includes('@')) && (vm.mode === 'forgot' || Boolean(vm.password))

  const submitIfReady = () => {
    if (canSubmit) vm.auth.mutate()
  }

  const changeMode = (mode: string) => {
    setShowPassword(false)
    vm.changeMode(mode)
  }

  return (
    <FieldGroup
      role="main"
      data-testid="auth-view-container"
      className="auth-console grid min-h-svh w-full gap-0 bg-background text-foreground lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,500px)_minmax(0,1fr)]"
    >
      <FieldGroup className="flex min-h-svh flex-col justify-between gap-8 px-6 py-6 sm:px-10 lg:px-8 xl:px-12">
        <FieldGroup className="mx-auto w-full max-w-sm flex-row items-center justify-between gap-4">
          <FieldGroup className="w-auto flex-row items-center gap-3">
            <ProductMark className="size-9" />
            <FieldDescription className="text-base/6 font-medium text-foreground">{t('auth.brandName')}</FieldDescription>
          </FieldGroup>
          <LanguageSelect className="h-11 w-40" />
        </FieldGroup>

        <FieldGroup className="auth-form mx-auto flex w-full max-w-sm flex-col gap-6 py-4">
          <FieldGroup className="flex flex-col gap-2">
            <FieldTitle role="heading" aria-level={1} className="text-2xl/8 font-medium tracking-tight text-foreground">
              {vm.pendingInviteToken && isLogin ? t('invite.acceptTitle') : titles[vm.mode]}
            </FieldTitle>
            <FieldDescription className="text-sm/6 text-muted-foreground">
              {vm.pendingInviteToken && isLogin ? t('invite.errorDescription') : descriptions[vm.mode]}
            </FieldDescription>
          </FieldGroup>

          <Card className="w-full gap-0 rounded-lg border border-border bg-card p-5 shadow-none sm:p-6">
            <CardContent className="w-full p-0">
              <FieldGroup className="gap-5">
                {hasEmail && !inviteInvalid && (
                  <Field className="gap-2">
                    <FieldLabel htmlFor="email" className="text-sm/5 font-medium">
                      {t('auth.emailLabel')}
                    </FieldLabel>
                    <Input
                      id="email"
                      data-testid="auth-email-input"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder={t('auth.emailPlaceholder')}
                      className={vm.emailLocked ? 'h-11 bg-background font-mono' : 'h-11 bg-background'}
                      value={vm.email}
                      readOnly={vm.emailLocked}
                      aria-describedby={vm.emailLocked ? 'email-hint' : undefined}
                      onChange={(event) => vm.setEmail(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') submitIfReady()
                      }}
                    />
                    {vm.emailLocked && (
                      <FieldDescription id="email-hint" className="text-xs/4">
                        {t('auth.emailFromInvite')}
                      </FieldDescription>
                    )}
                  </Field>
                )}

                {hasPassword && !inviteInvalid && (
                  <Field className="gap-2">
                    <FieldGroup className="flex-row flex-wrap items-center justify-between gap-2">
                      <FieldLabel htmlFor="password" className="text-sm/5 font-medium">
                        {t('auth.passwordLabel')}
                      </FieldLabel>
                      {isLogin && (
                        <Button
                          type="button"
                          variant="link"
                          className="min-h-11 cursor-pointer px-1 py-1 text-sm/5 font-normal text-selected-foreground hover:text-foreground"
                          data-testid="auth-mode-button"
                          onClick={() => changeMode('forgot')}
                        >
                          {t('auth.forgotPassword')}
                        </Button>
                      )}
                    </FieldGroup>
                    <FieldGroup className="relative gap-0">
                      <Input
                        id="password"
                        data-testid="auth-password-input"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete={vm.mode === 'login' ? 'current-password' : 'new-password'}
                        className="h-11 bg-background pr-12"
                        aria-describedby={isRegister ? 'password-hint' : undefined}
                        value={vm.password}
                        onChange={(event) => vm.setPassword(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') submitIfReady()
                        }}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute top-1/2 right-0 size-11 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
                        aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                        aria-pressed={showPassword}
                        data-testid="auth-password-visibility-button"
                        onClick={() => setShowPassword((value) => !value)}
                      >
                        {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                      </Button>
                    </FieldGroup>
                    {isRegister && (
                      <FieldDescription id="password-hint" className="text-xs/4">
                        {t('auth.passwordHint')}
                      </FieldDescription>
                    )}
                  </Field>
                )}

                {vm.inviteError && <ErrorView error={vm.inviteError} />}
                {vm.auth.error && <ErrorView error={vm.auth.error} />}
                {vm.auth.isSuccess && (vm.mode === 'forgot' || vm.mode === 'reset') && (
                  <CardDescription role="status" data-testid="auth-success-message" className="text-sm/5 text-success">
                    {vm.mode === 'forgot' ? t('auth.resetSent') : t('auth.passwordUpdated')}
                  </CardDescription>
                )}
                {!inviteInvalid && (
                  <Button
                    type="button"
                    className="h-11 w-full cursor-pointer text-sm/5 font-medium"
                    data-testid="auth-submit-button"
                    disabled={!canSubmit}
                    onClick={() => vm.auth.mutate()}
                  >
                    {vm.auth.isPending
                      ? t('common.pleaseWait')
                      : vm.mode === 'login'
                        ? t('auth.submitLogin')
                        : vm.mode === 'register'
                          ? t('auth.submitRegister')
                          : vm.mode === 'forgot'
                            ? t('auth.submitForgot')
                            : t('auth.submitReset')}
                  </Button>
                )}
              </FieldGroup>
            </CardContent>
            {!isLogin && (
              <CardFooter className="px-0 pt-4 pb-0">
                <Button
                  type="button"
                  variant="link"
                  className="min-h-11 cursor-pointer px-1 py-1 text-sm/5 font-normal text-selected-foreground hover:text-foreground"
                  data-testid="auth-mode-button"
                  onClick={() => changeMode('login')}
                >
                  {t('auth.backToSignIn')}
                </Button>
              </CardFooter>
            )}
          </Card>
        </FieldGroup>

        <FieldDescription className="mx-auto w-full max-w-sm text-xs/4 text-muted-foreground">{t('auth.accountSyncNote')}</FieldDescription>
      </FieldGroup>

      <FieldGroup className="hidden border-border border-l bg-card px-8 py-8 lg:flex lg:flex-col lg:items-center lg:justify-center xl:px-16 xl:py-12">
        <AuthWorkbenchPreview
          title={t('auth.showcaseTitle')}
          subtitle={t('auth.showcaseSubtitle')}
          tabContractLabel={t('auth.showcaseTabContract')}
          tabDiffLabel={t('auth.showcaseTabDiff')}
          features={[
            { title: t('auth.showcaseFeatureCommitTitle'), description: t('auth.showcaseFeatureCommitDesc') },
            { title: t('auth.showcaseFeatureOpenApiTitle'), description: t('auth.showcaseFeatureOpenApiDesc') },
            { title: t('auth.showcaseFeatureMcpTitle'), description: t('auth.showcaseFeatureMcpDesc') },
          ]}
        />
      </FieldGroup>
    </FieldGroup>
  )
}
