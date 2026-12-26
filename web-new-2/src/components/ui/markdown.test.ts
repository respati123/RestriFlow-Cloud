import { describe, expect, test } from 'vitest'
import { looksLikeMarkdown, parseInline, parseMarkdown, SAFE_URL, splitFrontmatter } from './markdown'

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
  test('marks code, bold, italic, and safe links while keeping plain text', () => {
    expect(parseInline('Run `gofmt`, **never** *skip* [docs](https://example.test).')).toEqual([
      { kind: 'text', text: 'Run ' },
      { kind: 'code', text: 'gofmt' },
      { kind: 'text', text: ', ' },
      { kind: 'strong', text: 'never' },
      { kind: 'text', text: ' ' },
      { kind: 'em', text: 'skip' },
      { kind: 'text', text: ' ' },
      { kind: 'link', text: 'docs', href: 'https://example.test' },
      { kind: 'text', text: '.' },
    ])
  })

  test('leaves raw markup and unsafe links as plain text', () => {
    expect(parseInline('<img src=x onerror=alert(1)>')).toEqual([{ kind: 'text', text: '<img src=x onerror=alert(1)>' }])
    expect(parseInline('[click](javascript:alert(1))')).toEqual([{ kind: 'text', text: '[click](javascript:alert(1))' }])
  })
})

describe('blocks', () => {
  test('maps the file heading levels so the page title stays the first heading', () => {
    const blocks = parseMarkdown('# One\n## Two\n### Three')
    expect(blocks.map((block) => (block.kind === 'heading' ? block.level : block.kind))).toEqual([2, 3, 4])
  })

  test('groups list items, supports unicode bullets, and tells ordered from unordered', () => {
    expect(parseMarkdown('1. First\n2. Second\n\n- Dash\n• Bullet')).toEqual([
      { kind: 'list', ordered: true, items: [[{ kind: 'text', text: 'First' }], [{ kind: 'text', text: 'Second' }]] },
      { kind: 'list', ordered: false, items: [[{ kind: 'text', text: 'Dash' }], [{ kind: 'text', text: 'Bullet' }]] },
    ])
  })

  test('keeps a fenced block as code with optional language, untouched by markdown rules', () => {
    expect(parseMarkdown('```go\n# not a heading\n**not bold**\n```')).toEqual([
      { kind: 'code', language: 'go', text: '# not a heading\n**not bold**' },
    ])
  })

  test('parses blockquotes, horizontal rules, and GFM tables with CRLF normalization', () => {
    const doc = '> Important note\r\n\r\n---\r\n\r\n| Field | Type |\r\n| --- | --- |\r\n| `id` | string |'
    expect(parseMarkdown(doc)).toEqual([
      { kind: 'blockquote', inline: [{ kind: 'text', text: 'Important note' }] },
      { kind: 'hr' },
      {
        kind: 'table',
        headers: [[{ kind: 'text', text: 'Field' }], [{ kind: 'text', text: 'Type' }]],
        rows: [[[{ kind: 'code', text: 'id' }], [{ kind: 'text', text: 'string' }]]],
      },
    ])
  })

  test('keeps bold text that runs over a line break', () => {
    expect(parseMarkdown('**one\ntwo**')).toEqual([{ kind: 'paragraph', inline: [{ kind: 'strong', text: 'one\ntwo' }] }])
  })

  test('joins a paragraph until a blank line or a block starts', () => {
    expect(parseMarkdown('First line\ncontinues here\n\n## Next')).toEqual([
      { kind: 'paragraph', inline: [{ kind: 'text', text: 'First line\ncontinues here' }] },
      { kind: 'heading', level: 3, inline: [{ kind: 'text', text: 'Next' }] },
    ])
  })

  test('always finishes on a long mixed document', () => {
    const text = Array.from({ length: 200 }, (_, index) => `line ${index}\n- item\n# head\n\`\`\`\ncode\n\`\`\``).join('\n')
    expect(parseMarkdown(text).length).toBeGreaterThan(0)
  })
})

describe('text handed to the editor', () => {
  test('tells Markdown from ordinary text', () => {
    for (const text of [
      '## Goals\ntext',
      'intro\n- one\n- two',
      '1. first',
      '> quote',
      '| A | B |\n|---|---|',
      '**bold** word',
      '[a](https://x.test)',
    ])
      expect(looksLikeMarkdown(text), text).toBe(true)
    for (const text of ['plain words', 'snake_case and 2*3*4', '#tag', 'a - b', 'R&D <id>'])
      expect(looksLikeMarkdown(text), text).toBe(false)
  })

  test('accepts web, mail and in-app addresses only', () => {
    for (const url of ['https://x.test', 'http://x.test', 'mailto:a@x.test', '/w/ws']) expect(SAFE_URL.test(url), url).toBe(true)
    for (const url of ['javascript:alert(1)', 'data:text/html,x', '//x.test', 'x.test', '']) expect(SAFE_URL.test(url), url).toBe(false)
  })
})
