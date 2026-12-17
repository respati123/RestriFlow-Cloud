import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import ts from 'typescript'
import { expect, it } from 'vitest'

function files(path: string): string[] {
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(resolve(path, entry.name)) : [resolve(path, entry.name)],
  )
}

function feature_sources(): string[] {
  return [...files(resolve('src/features')), ...files(resolve('src/app'))].filter(
    (path) => path.endsWith('.tsx') && !path.endsWith('.test.tsx'),
  )
}

function effect_guarded_sources(): string[] {
  return [
    ...files(resolve('src/features')),
    ...files(resolve('src/app')),
    ...files(resolve('src/components/data-table')),
    ...files(resolve('src/hooks')),
  ].filter((path) => (path.endsWith('.ts') || path.endsWith('.tsx')) && !path.endsWith('.test.ts') && !path.endsWith('.test.tsx'))
}

const USE_EFFECT_ALLOWED_FILES = new Set([
  resolve('src/hooks/use-sync-url-search.ts'),
  resolve('src/features/portal/hooks/use-portal-realtime.ts'),
  resolve('src/features/portal/hooks/use-project-shortcuts.ts'),
  resolve('src/features/portal/hooks/use-auto-accept-invite.ts'),
  resolve('src/features/stitchkit/hooks/use-stitchkit-doc.ts'),
  resolve('src/features/stitchkit/hooks/use-editor-shortcuts.ts'),
])

function parse(file: string) {
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  return ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, kind)
}

it('keeps native JSX inside shadcn components only', () => {
  for (const file of feature_sources()) {
    const source = parse(file)
    const visit = (node: ts.Node) => {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) expect(node.tagName.getText(source), file).not.toMatch(/^[a-z]/)
      ts.forEachChild(node, visit)
    }
    visit(source)
  }
})

it('uses CardTitle and CardDescription only inside a Card', () => {
  for (const file of feature_sources()) {
    const source = parse(file)
    const visit = (node: ts.Node, ancestors: string[]) => {
      if (ts.isJsxElement(node)) {
        const name = node.openingElement.tagName.getText(source)
        if (name === 'CardTitle' || name === 'CardDescription') expect(ancestors, `${file}: ${name} outside Card`).toContain('Card')
        ts.forEachChild(node, (child) => visit(child, [...ancestors, name]))
        return
      }
      if (ts.isJsxSelfClosingElement(node)) {
        const name = node.tagName.getText(source)
        if (name === 'CardTitle' || name === 'CardDescription') expect(ancestors, `${file}: ${name} outside Card`).toContain('Card')
        return
      }
      ts.forEachChild(node, (child) => visit(child, ancestors))
    }
    visit(source, [])
  }
})

it('scrolls feature areas with ScrollArea, not overflow classes', () => {
  for (const file of feature_sources()) {
    const text = readFileSync(file, 'utf8')
    expect(text, file).not.toMatch(/overflow-(y-|x-)?(auto|scroll)/)
  }
})

it('bans useEffect outside approved external-system hooks', () => {
  for (const file of effect_guarded_sources()) {
    if (USE_EFFECT_ALLOWED_FILES.has(file)) continue
    const source = parse(file)
    const visit = (node: ts.Node) => {
      if (ts.isIdentifier(node) && node.text === 'useEffect') {
        expect.fail(`${file}: forbidden useEffect usage; derive during render, use event handlers, key props, or useSyncExternalStore`)
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
  }
})

// The signed-in check (`me`) decides between the sign-in screen and the portal, so it is the one gate that may wait as a whole.
const SIGNED_IN_CHECK = /\bme\.isPending\b/

it('keeps the page chrome on screen while data loads', () => {
  for (const file of feature_sources()) {
    const source = parse(file)
    const returnsLoadingView = (statement: ts.Statement): boolean => {
      if (ts.isReturnStatement(statement)) return statement.expression?.getText(source).includes('<LoadingView') ?? false
      if (ts.isBlock(statement)) return statement.statements.some(returnsLoadingView)
      return false
    }
    const visit = (node: ts.Node) => {
      const condition = ts.isIfStatement(node) ? node.expression.getText(source) : ''
      if (
        ts.isIfStatement(node) &&
        /\.isPending\b/.test(condition) &&
        !SIGNED_IN_CHECK.test(condition) &&
        returnsLoadingView(node.thenStatement)
      ) {
        expect.fail(
          `${file}: a view returns LoadingView while a query is pending; render the chrome and a content-shaped skeleton in the data region (DESIGN_RULES.md, Loading)`,
        )
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
  }
})

it('uses color tokens, never literal hex colors, in source files', () => {
  const sources = files(resolve('src')).filter((path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path))
  for (const file of sources) {
    expect(readFileSync(file, 'utf8'), `${file}: use a token from src/index.css or a tone from src/components/ui/tone.ts`).not.toMatch(
      /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/,
    )
  }
})
