import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

// One name field: a new project, page, or component, or a rename.
export function NameDialog({
  open,
  onOpenChange,
  ...form
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  label: string
  submitLabel: string
  initial?: string
  maxLength?: number
  pending?: boolean
  error?: Error | null
  onSubmit: (name: string) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* The content mounts on each opening, so the field starts from the value it was opened with. */}
      <DialogContent data-testid="stitchkit-name-dialog">
        <NameForm {...form} onCancel={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function NameForm({
  title,
  description,
  label,
  submitLabel,
  initial = '',
  maxLength = 80,
  pending = false,
  error = null,
  onSubmit,
  onCancel,
}: {
  title: string
  description?: string
  label: string
  submitLabel: string
  initial?: string
  maxLength?: number
  pending?: boolean
  error?: Error | null
  onSubmit: (name: string) => void
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const [name, setName] = useState(initial)
  const submit = () => {
    if (name.trim() && !pending) onSubmit(name.trim())
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        {description && <DialogDescription>{description}</DialogDescription>}
      </DialogHeader>
      <FieldGroup className="gap-4">
        <Field>
          <FieldLabel htmlFor="stitchkit-name">{label}</FieldLabel>
          <Input
            id="stitchkit-name"
            value={name}
            maxLength={maxLength}
            autoFocus
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && submit()}
          />
        </Field>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error.message}</AlertDescription>
          </Alert>
        )}
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t('stitchkit.common.cancel')}
        </Button>
        <Button type="button" disabled={!name.trim() || pending} onClick={submit}>
          {submitLabel}
        </Button>
      </DialogFooter>
    </>
  )
}
