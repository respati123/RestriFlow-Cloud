import { Image } from '@tiptap/extension-image'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Paragraph } from '@tiptap/extension-paragraph'
import { TableKit } from '@tiptap/extension-table'
import { Placeholder } from '@tiptap/extensions'
import { Markdown } from '@tiptap/markdown'
import { type Node, Slice } from '@tiptap/pm/model'
import { type Editor, EditorContent, useEditor, useEditorState } from '@tiptap/react'
import { StarterKit } from '@tiptap/starter-kit'
import { cn } from 'cn'
import {
  Bold,
  Code,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  Link as LinkIcon,
  List,
  ListChecks,
  ListOrdered,
  type LucideIcon,
  Redo2,
  SquareCode,
  Table as TableIcon,
  Undo2,
} from 'lucide-react'
import { Toolbar } from 'radix-ui'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { Button } from './button'
import { Field, FieldError, FieldLabel } from './field'
import { Input } from './input'
import { looksLikeMarkdown, SAFE_URL } from './markdown'
import { type MarkdownEditorProps, PlainEditor } from './markdown-field'
import { Popover, PopoverContent, PopoverTrigger } from './popover'

// Tiptap takes an image that stands alone out of its paragraph, which an inline image may not leave.
const ParagraphWithImage = Paragraph.extend({
  parseMarkdown(token, helpers) {
    if (token.tokens?.length !== 1 || token.tokens[0].type !== 'image') return this.parent(token, helpers)
    return helpers.createNode('paragraph', undefined, helpers.parseInline(token.tokens))
  },
})

const extensions = (placeholder = '') => [
  // Underline has no Markdown of its own.
  StarterKit.configure({ underline: false, paragraph: false, link: { openOnClick: false, isAllowedUri: (url) => SAFE_URL.test(url) } }),
  ParagraphWithImage,
  Image.configure({ inline: true, HTMLAttributes: { referrerpolicy: 'no-referrer', loading: 'lazy' } }),
  TableKit,
  TaskList,
  TaskItem.configure({ nested: true, a11y: { checkboxLabel: (node) => node.textContent } }),
  Placeholder.configure({ placeholder }),
  // A line break in the text stays a line break, so rules written one per line do not run together.
  Markdown.configure({ markedOptions: { gfm: true, breaks: true } }),
]

// An edit in a document that breaks the schema fails without a sign, and the text would be lost.
function isSound(node: Node): boolean {
  try {
    node.check()
    return true
  } catch {
    return false
  }
}

const textOf = (editor: Editor) => editor.getMarkdown().trim()

export function MarkdownDocument({ value, ...props }: { value: string; 'data-testid'?: string }) {
  const [options] = useState(() => ({ extensions: extensions(), content: value, contentType: 'markdown' as const, editable: false }))
  const editor = useEditor(options)
  return <EditorContent editor={editor} className="rich-text" {...props} />
}

export function MarkdownEditor({ value, onChange, labels, describedBy, ...props }: MarkdownEditorProps) {
  const [loaded] = useState(() => extensions(labels.placeholder))
  // Tiptap writes Markdown its own way. The text it was given is handed back while nothing really changed.
  const given = useRef({ value, markdown: '' })
  const last = useRef(value)
  const [broken, setBroken] = useState(false)

  const editor = useEditor({
    extensions: loaded,
    content: value,
    contentType: 'markdown',
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': labels.text,
        ...(describedBy ? { 'aria-describedby': describedBy } : {}),
        ...(props['data-testid'] ? { 'data-testid': props['data-testid'] } : {}),
      },
      handlePaste: (view, event) => {
        const text = event.clipboardData?.getData('text/plain') ?? ''
        if (event.clipboardData?.getData('text/html') || !looksLikeMarkdown(text)) return false
        if (view.state.selection.$from.parent.type.spec.code || !editor?.markdown) return false
        const pasted = view.state.schema.nodeFromJSON(editor.markdown.parse(text))
        if (!isSound(pasted)) return false
        view.dispatch(view.state.tr.replaceSelection(Slice.maxOpen(pasted.content)).scrollIntoView())
        return true
      },
    },
    onCreate: ({ editor: created }) => {
      given.current = { value, markdown: textOf(created) }
      setBroken(!isSound(created.state.doc))
    },
    onUpdate: ({ editor: updated }) => {
      const markdown = textOf(updated)
      last.current = markdown === given.current.markdown ? given.current.value : markdown
      onChange(last.current)
    },
  })

  useEffect(() => {
    if (value === last.current) return
    last.current = value
    editor.commands.setContent(value, { contentType: 'markdown', emitUpdate: false })
    given.current = { value, markdown: textOf(editor) }
    setBroken(!isSound(editor.state.doc))
  }, [editor, value])

  if (broken) return <PlainEditor value={value} onChange={onChange} labels={labels} describedBy={describedBy} {...props} />

  return (
    <div className="rounded-md border border-input has-[.tiptap:focus-visible]:border-ring has-[.tiptap:focus-visible]:ring-[3px] has-[.tiptap:focus-visible]:ring-ring/50">
      <EditorToolbar editor={editor} labels={labels} />
      <EditorContent editor={editor} className="rich-text rich-text-editable" />
    </div>
  )
}

function EditorToolbar({ editor, labels }: { editor: Editor; labels: MarkdownEditorProps['labels'] }) {
  const on = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      heading: current.isActive('heading', { level: 2 }),
      subheading: current.isActive('heading', { level: 3 }),
      bold: current.isActive('bold'),
      italic: current.isActive('italic'),
      code: current.isActive('code'),
      bulletList: current.isActive('bulletList'),
      orderedList: current.isActive('orderedList'),
      taskList: current.isActive('taskList'),
      codeBlock: current.isActive('codeBlock'),
      link: current.isActive('link'),
      table: current.isActive('table'),
      canUndo: current.can().undo(),
      canRedo: current.can().redo(),
    }),
  })
  const run = () => editor.chain().focus()

  return (
    <Toolbar.Root
      aria-label={labels.toolbar}
      className="sticky top-0 z-10 flex flex-wrap items-center gap-0.5 rounded-t-md border-b border-border bg-card p-1"
      data-testid="markdown-toolbar"
    >
      <Tool icon={Heading2} label={labels.heading} pressed={on.heading} onClick={() => run().toggleHeading({ level: 2 }).run()} />
      <Tool icon={Heading3} label={labels.subheading} pressed={on.subheading} onClick={() => run().toggleHeading({ level: 3 }).run()} />
      <Tool icon={Bold} label={labels.bold} pressed={on.bold} onClick={() => run().toggleBold().run()} />
      <Tool icon={Italic} label={labels.italic} pressed={on.italic} onClick={() => run().toggleItalic().run()} />
      <Tool icon={Code} label={labels.code} pressed={on.code} onClick={() => run().toggleCode().run()} />
      <Tool icon={List} label={labels.bulletList} pressed={on.bulletList} onClick={() => run().toggleBulletList().run()} />
      <Tool icon={ListOrdered} label={labels.orderedList} pressed={on.orderedList} onClick={() => run().toggleOrderedList().run()} />
      <Tool icon={ListChecks} label={labels.taskList} pressed={on.taskList} onClick={() => run().toggleTaskList().run()} />
      <Tool icon={SquareCode} label={labels.codeBlock} pressed={on.codeBlock} onClick={() => run().toggleCodeBlock().run()} />
      <UrlTool
        icon={LinkIcon}
        label={labels.link}
        labels={labels}
        pressed={on.link}
        current={() => String(editor.getAttributes('link').href ?? '')}
        onRemove={on.link ? () => run().extendMarkRange('link').unsetLink().run() : undefined}
        onApply={(href) => {
          if (editor.state.selection.empty && !on.link)
            run()
              .insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] })
              .run()
          else run().extendMarkRange('link').setLink({ href }).run()
        }}
      />
      <UrlTool
        icon={ImageIcon}
        label={labels.image}
        labels={labels}
        withAlt
        current={() => ''}
        onApply={(src, alt) => run().setImage({ src, alt }).run()}
      />
      <Tool
        icon={TableIcon}
        label={labels.table}
        disabled={on.table}
        onClick={() => run().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
      />
      <Tool icon={Undo2} label={labels.undo} disabled={!on.canUndo} onClick={() => run().undo().run()} />
      <Tool icon={Redo2} label={labels.redo} disabled={!on.canRedo} onClick={() => run().redo().run()} />
      {on.table && (
        <div className="flex basis-full flex-wrap gap-0.5">
          <TextTool label={labels.addRow} onClick={() => run().addRowAfter().run()} />
          <TextTool label={labels.addColumn} onClick={() => run().addColumnAfter().run()} />
          <TextTool label={labels.deleteRow} onClick={() => run().deleteRow().run()} />
          <TextTool label={labels.deleteColumn} onClick={() => run().deleteColumn().run()} />
          <TextTool label={labels.deleteTable} onClick={() => run().deleteTable().run()} />
        </div>
      )}
    </Toolbar.Root>
  )
}

function Tool({
  icon: Icon,
  label,
  pressed,
  ...props
}: { icon: LucideIcon; label: string; pressed?: boolean } & Omit<React.ComponentProps<typeof Toolbar.Button>, 'asChild'>) {
  return (
    <Toolbar.Button asChild {...props}>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={label}
        title={label}
        aria-pressed={pressed}
        className={cn('text-muted-foreground', pressed && 'bg-selected text-selected-foreground')}
      >
        <Icon />
      </Button>
    </Toolbar.Button>
  )
}

function TextTool({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Toolbar.Button asChild onClick={onClick}>
      <Button type="button" variant="ghost" size="xs" className="text-muted-foreground">
        {label}
      </Button>
    </Toolbar.Button>
  )
}

function UrlTool({
  icon,
  label,
  labels,
  pressed,
  withAlt = false,
  current,
  onApply,
  onRemove,
}: {
  icon: LucideIcon
  label: string
  labels: MarkdownEditorProps['labels']
  pressed?: boolean
  withAlt?: boolean
  current: () => string
  onApply: (url: string, alt: string) => void
  onRemove?: () => void
}) {
  const [open, setOpen] = useState(false)
  const [url, setUrl] = useState('')
  const [alt, setAlt] = useState('')
  const [invalid, setInvalid] = useState(false)
  // Applying moves the focus into the text, so the popover must not take it back to its button.
  const applied = useRef(false)

  const change = (next: boolean) => {
    if (next) {
      setUrl(current())
      setAlt('')
      setInvalid(false)
      applied.current = false
    }
    setOpen(next)
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    // React bubbles a portal's submit to the form around the editor.
    event.stopPropagation()
    if (!SAFE_URL.test(url.trim())) {
      setInvalid(true)
      return
    }
    applied.current = true
    setOpen(false)
    onApply(url.trim(), alt.trim())
  }

  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger asChild>
        <Tool icon={icon} label={label} pressed={pressed} />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-72 p-3"
        aria-label={label}
        onCloseAutoFocus={(event) => {
          if (applied.current) event.preventDefault()
        }}
      >
        <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
          <Field data-invalid={invalid}>
            <FieldLabel htmlFor="markdown-url">{labels.url}</FieldLabel>
            <Input
              id="markdown-url"
              type="url"
              placeholder="https://"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              aria-invalid={invalid}
              aria-describedby={invalid ? 'markdown-url-error' : undefined}
            />
            {invalid && <FieldError id="markdown-url-error">{labels.urlInvalid}</FieldError>}
          </Field>
          {withAlt && (
            <Field>
              <FieldLabel htmlFor="markdown-alt">{labels.alt}</FieldLabel>
              <Input id="markdown-alt" value={alt} onChange={(event) => setAlt(event.target.value)} />
            </Field>
          )}
          <div className="flex justify-end gap-2">
            {onRemove && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  applied.current = true
                  setOpen(false)
                  onRemove()
                }}
              >
                {labels.remove}
              </Button>
            )}
            <Button type="submit" size="sm">
              {labels.apply}
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  )
}
