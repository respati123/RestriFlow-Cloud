import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { DIALECT_LABELS, DIALECTS, type Dialect } from '../dbdesign.model'

// A name and a dialect: for the workspace DBDesign and its first database, a new database, or editing one.
// The dialect is locked once the database has tables, as the server requires.
type DatabaseDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  submitLabel: string
  nameLabel: string
  initial: { name: string; dialect: Dialect }
  dialectLocked?: boolean
  nameProblem?: (name: string) => string | null
  pending: boolean
  error: Error | null
  onSubmit: (name: string, dialect: Dialect) => void
}

export function DatabaseDialog({ open, onOpenChange, ...form }: DatabaseDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* The content mounts on each opening, so the form starts from the values it was opened with. */}
      <DialogContent data-testid="dbdesign-database-dialog">
        <DatabaseForm {...form} onCancel={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function DatabaseForm({
  title,
  description,
  submitLabel,
  nameLabel,
  initial,
  dialectLocked = false,
  nameProblem,
  pending,
  error,
  onSubmit,
  onCancel,
}: Omit<DatabaseDialogProps, 'open' | 'onOpenChange'> & { onCancel: () => void }) {
  const { t } = useTranslation()
  const [name, setName] = useState(initial.name)
  const [dialect, setDialect] = useState<Dialect>(initial.dialect)
  const problem = name.trim() ? (nameProblem?.(name) ?? null) : null

  function submit() {
    if (!name.trim() || problem || pending) return
    onSubmit(name.trim(), dialect)
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <FieldGroup className="gap-4">
        <Field data-invalid={problem ? true : undefined}>
          <FieldLabel htmlFor="dbdesign-database-name">{nameLabel}</FieldLabel>
          <Input
            id="dbdesign-database-name"
            value={name}
            maxLength={80}
            aria-invalid={problem ? true : undefined}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && submit()}
          />
          {problem && <FieldDescription className="text-destructive">{problem}</FieldDescription>}
        </Field>
        <Field>
          <FieldLabel>{t('dbdesign.create.dialect')}</FieldLabel>
          <Select value={dialect} disabled={dialectLocked} onValueChange={(value) => setDialect(value as Dialect)}>
            <SelectTrigger aria-label={t('dbdesign.create.dialect')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DIALECTS.map((item) => (
                <SelectItem key={item} value={item}>
                  {DIALECT_LABELS[item]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {dialectLocked && <FieldDescription>{t('dbdesign.databases.dialectLocked')}</FieldDescription>}
        </Field>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error.message}</AlertDescription>
          </Alert>
        )}
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t('dbdesign.create.cancel')}
        </Button>
        <Button type="button" disabled={!name.trim() || Boolean(problem) || pending} onClick={submit}>
          {submitLabel}
        </Button>
      </DialogFooter>
    </>
  )
}
