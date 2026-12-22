import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, test } from 'bun:test'
import { copies, desktopSource } from './scripts/copy-desktop-merge'

// CI checks out this repo only, so this runs where the desktop app sits next to it.
describe.skipIf(!existsSync(desktopSource))('the tree merge copied from the desktop app', () => {
  test('matches the desktop app', () => {
    for (const { destination, text } of copies()) expect(readFileSync(destination, 'utf8'), destination.pathname).toBe(text)
  })
})
