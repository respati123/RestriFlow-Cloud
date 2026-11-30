import { Check, Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ProductMark } from '@/components/product-mark'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter } from '@/components/ui/card'
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldTitle } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ProjectRow } from '@/components/ui/project-layout'
import type { PortalViewModel } from '../hooks/use-portal.viewmodel'
import { LanguageSelect } from './language-select.view'
import { ErrorView } from './state.view'

export function AuthView({ vm }: { vm: PortalViewModel }) {
  const { t } = useTranslation()
  const [showPassword, setShowPassword] = useState(false)
  const hasEmail = vm.mode !== 'reset'
  const hasPassword = vm.mode !== 'forgot'
  const isLogin = vm.mode === 'login'

  const titles: Record<string, string> = {
    login: t('auth.titleLogin'),
    register: t('auth.titleRegister'),
    forgot: t('auth.titleForgot'),
    reset: t('auth.titleReset'),
  }

  const descriptions: Record<string, string> = {
    login: t('auth.descLogin'),
    register: t('auth.descRegister'),
    forgot: t('auth.descForgot'),
    reset: t('auth.descReset'),
  }

  const changeMode = (mode: string) => {
    setShowPassword(false)
    vm.changeMode(mode)
  }

  return (
    <FieldGroup
      role="main"
      data-testid="auth-view-container"
      className="mx-auto flex min-h-svh w-full max-w-none flex-col items-center justify-center gap-7 bg-background px-4 py-8 sm:gap-8 sm:px-6"
    >
      <Card className="w-full max-w-md gap-0 overflow-hidden rounded-lg py-0 shadow-none lg:grid lg:max-w-4xl lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <FieldGroup
          role="complementary"
          className="hidden flex-col justify-between gap-8 border-r border-border bg-muted/50 p-8 lg:flex"
          data-testid="auth-brand-panel"
        >
          <FieldGroup className="gap-3">
            <FieldGroup className="flex-row items-center gap-3">
              <ProductMark className="size-8" />
              <FieldDescription className="text-base font-medium text-foreground">{t('auth.brandName')}</FieldDescription>
            </FieldGroup>
            <FieldDescription className="text-lg/7 text-balance font-medium text-foreground">{t('auth.panelHeadline')}</FieldDescription>
          </FieldGroup>
          <FieldGroup className="gap-4">
            {[
              { title: t('auth.panelItem1Title'), description: t('auth.panelItem1Description') },
              { title: t('auth.panelItem2Title'), description: t('auth.panelItem2Description') },
              { title: t('auth.panelItem3Title'), description: t('auth.panelItem3Description') },
            ].map((item) => (
              <FieldGroup key={item.title} className="flex-row items-start gap-3">
                <ProjectRow className="mt-0.5 size-5 shrink-0 justify-center rounded-full bg-primary text-primary-foreground">
                  <Check aria-hidden="true" className="size-3" />
                </ProjectRow>
                <FieldGroup className="gap-1">
                  <FieldDescription className="text-sm font-medium text-foreground">{item.title}</FieldDescription>
                  <FieldDescription className="text-xs/4">{item.description}</FieldDescription>
                </FieldGroup>
              </FieldGroup>
            ))}
          </FieldGroup>
        </FieldGroup>

        <CardContent className="w-full p-5 sm:p-6 lg:p-8">
          <FieldGroup className="gap-6">
            <FieldGroup className="gap-3 lg:hidden">
              <FieldGroup className="flex-row items-center gap-3">
                <ProductMark className="size-8" />
                <FieldDescription className="text-base font-medium text-foreground">{t('auth.brandName')}</FieldDescription>
              </FieldGroup>
            </FieldGroup>
            <FieldGroup className="gap-2">
              <FieldTitle role="heading" aria-level={1} className="text-2xl/8 tracking-tight">
                {vm.pendingInviteToken && isLogin ? t('invite.acceptTitle') : titles[vm.mode]}
              </FieldTitle>
              <FieldDescription className="text-sm/5">
                {vm.pendingInviteToken && isLogin ? t('invite.errorDescription') : descriptions[vm.mode]}
              </FieldDescription>
            </FieldGroup>
            <FieldGroup className="gap-5">
              {hasEmail && (
                <Field className="gap-2">
                  <FieldLabel htmlFor="email" className="text-sm font-medium">
                    {t('auth.emailLabel')}
                  </FieldLabel>
                  <Input
                    id="email"
                    data-testid="auth-email-input"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="you@example.com"
                    className="h-11"
                    value={vm.email}
                    readOnly={vm.emailLocked}
                    onChange={(event) => vm.setEmail(event.target.value)}
                  />
                </Field>
              )}

              {hasPassword && (
                <Field className="gap-2">
                  <FieldGroup className="flex-row flex-wrap items-center justify-between gap-2">
                    <FieldLabel htmlFor="password" className="text-sm font-medium">
                      {t('auth.passwordLabel')}
                    </FieldLabel>
                    {isLogin && (
                      <Button
                        type="button"
                        variant="link"
                        className="min-h-11 cursor-pointer px-2 py-1 text-sm font-normal"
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
                      className="h-11 pr-12"
                      value={vm.password}
                      onChange={(event) => vm.setPassword(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && vm.password && !vm.auth.isPending) vm.auth.mutate()
                      }}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="absolute top-1/2 right-0 size-11 -translate-y-1/2 cursor-pointer"
                      aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                      aria-pressed={showPassword}
                      data-testid="auth-password-visibility-button"
                      onClick={() => setShowPassword((value) => !value)}
                    >
                      {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                    </Button>
                  </FieldGroup>
                </Field>
              )}

              {vm.inviteError && <ErrorView error={vm.inviteError} />}
              {vm.auth.error && <ErrorView error={vm.auth.error} />}
              {vm.auth.isSuccess && (vm.mode === 'forgot' || vm.mode === 'reset') && (
                <CardDescription role="status" data-testid="auth-success-message">
                  {vm.mode === 'forgot' ? t('auth.resetSent') : t('auth.passwordUpdated')}
                </CardDescription>
              )}
              <Button
                type="button"
                className="w-full cursor-pointer"
                data-testid="auth-submit-button"
                disabled={vm.auth.isPending || (vm.mode !== 'reset' && !vm.email.includes('@')) || (vm.mode !== 'forgot' && !vm.password)}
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
            </FieldGroup>
          </FieldGroup>
        </CardContent>
        {!isLogin && (
          <CardFooter className="px-5 pt-0 pb-5 sm:px-6">
            <Button
              type="button"
              variant="link"
              className="min-h-11 cursor-pointer px-2 py-1"
              data-testid="auth-mode-button"
              onClick={() => changeMode('login')}
            >
              {t('auth.backToSignIn')}
            </Button>
          </CardFooter>
        )}
      </Card>
      <LanguageSelect className="w-44" />
    </FieldGroup>
  )
}
