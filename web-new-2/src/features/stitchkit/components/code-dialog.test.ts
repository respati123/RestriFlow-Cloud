import { expect, it } from 'vitest'
import { tailwindOf } from './code-dialog'

it('takes the Tailwind theme out of an exported document', () => {
  const html =
    '<html><head><style type="text/tailwindcss">\n  @theme {\n    --color-primary: #2563eb;\n  }\n</style></head><body></body></html>'
  expect(tailwindOf(html)).toBe('@theme {\n    --color-primary: #2563eb;\n  }')
})

it('is empty when the document has no theme', () => {
  expect(tailwindOf('<h1>Welcome</h1>')).toBe('')
})
