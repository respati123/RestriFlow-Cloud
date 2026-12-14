// The source of a file with its line numbers. Line numbers are for reading only, so they are not read aloud.
export function SourceView({ text, testId }: { text: string; testId?: string }) {
  return (
    <ol data-testid={testId} className="font-mono text-sm/5">
      {text.split('\n').map((line, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: source lines are static and never reorder
        <li key={index} className="flex">
          <span aria-hidden="true" className="w-10 shrink-0 pr-3 text-right text-muted-foreground select-none">
            {index + 1}
          </span>
          <span className="min-w-0 whitespace-pre-wrap wrap-anywhere text-foreground">{line || ' '}</span>
        </li>
      ))}
    </ol>
  )
}
