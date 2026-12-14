import { describe, expect, test } from 'bun:test'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readKit } from '@/scripts/kit-push'

// The kit content is checked in its own repository. Here only the reader is tested, on a temporary folder.
describe('reading the agent kit folder', () => {
  test('a stack reads its rules and the roles listed in applies-to, and a stack without rules.md is refused', async () => {
    const root = await mkdtemp(join(tmpdir(), 'kit-stacks-'))
    await mkdir(join(root, 'stacks', 'go'), { recursive: true })
    await writeFile(join(root, 'stacks', 'go', 'rules.md'), '# Go\n')
    await writeFile(join(root, 'stacks', 'go', 'applies-to'), 'backend\n devops \n')
    const [stack] = (await readKit(root)).filter((item) => item.kind === 'stack')
    expect(stack).toMatchObject({ name: 'go', role: 'common', appliesTo: ['backend', 'devops'], files: { 'rules.md': '# Go\n' } })

    await mkdir(join(root, 'stacks', 'bun'), { recursive: true })
    await writeFile(join(root, 'stacks', 'bun', 'applies-to'), 'backend\n')
    await expect(readKit(root)).rejects.toThrow('rules.md is required')
  })
})
