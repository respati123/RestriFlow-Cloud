import { describe, expect, test } from 'vitest'
import { parseInline, parseMarkdown, splitFrontmatter } from './markdown'

describe('frontmatter', () => {
  test('splits key value lines from the body', () => {
    const text = '---\nname: backend-test\ndescription: "Write tests."\n---\n\n# Body'
    expect(splitFrontmatter(text)).toEqual({
      meta: [
        ['name', 'backend-test'],
        ['description', 'Write tests.'],
      ],
      body: '\n# Body',
    })
  })

  test('keeps a file without a closing line as body', () => {
    expect(splitFrontmatter('---\nname: x\n# Body')).toEqual({ meta: [], body: '---\nname: x\n# Body' })
  })
})

describe('inline', () => {
  test('marks code and bold, and keeps plain text', () => {
    expect(parseInline('Run `gofmt` and **never** skip.')).toEqual([
      { kind: 'text', text: 'Run ' },
      { kind: 'code', text: 'gofmt' },
      { kind: 'text', text: ' and ' },
      { kind: 'strong', text: 'never' },
      { kind: 'text', text: ' skip.' },
    ])
  })

  test('leaves markup as text', () => {
    expect(parseInline('<img src=x onerror=alert(1)>')).toEqual([{ kind: 'text', text: '<img src=x onerror=alert(1)>' }])
  })
})

describe('blocks', () => {
  test('maps the file heading levels so the page title stays the first heading', () => {
    const blocks = parseMarkdown('# One\n## Two\n### Three')
    expect(blocks.map((block) => (block.kind === 'heading' ? block.level : block.kind))).toEqual([2, 3, 4])
  })

  test('groups list items and tells ordered from unordered', () => {
    expect(parseMarkdown('1. First\n2. Second\n\n- Dash')).toEqual([
      { kind: 'list', ordered: true, items: [[{ kind: 'text', text: 'First' }], [{ kind: 'text', text: 'Second' }]] },
      { kind: 'list', ordered: false, items: [[{ kind: 'text', text: 'Dash' }]] },
    ])
  })

  test('keeps a fenced block as code, untouched by the markdown rules', () => {
    expect(parseMarkdown('```go\n# not a heading\n**not bold**\n```')).toEqual([{ kind: 'code', text: '# not a heading\n**not bold**' }])
  })

  test('joins a paragraph until a blank line or a block starts', () => {
    expect(parseMarkdown('First line\ncontinues here\n\n## Next')).toEqual([
      { kind: 'paragraph', inline: [{ kind: 'text', text: 'First line continues here' }] },
      { kind: 'heading', level: 3, inline: [{ kind: 'text', text: 'Next' }] },
    ])
  })

  test('always finishes on a long mixed document', () => {
    const text = Array.from({ length: 200 }, (_, index) => `line ${index}\n- item\n# head\n\`\`\`\ncode\n\`\`\``).join('\n')
    expect(parseMarkdown(text).length).toBeGreaterThan(0)
  })
})
