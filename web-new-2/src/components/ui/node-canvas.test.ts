import { describe, expect, test } from 'vitest'
import { type CanvasNode, placeBesideNode } from './node-canvas'

const node = (id: string, x: number, y: number, width = 248, height = 200): CanvasNode => ({ id, x, y, width, height })
const view = { x: 0, y: 0, zoom: 1 }
const screen = { width: 1000, height: 800 }
const panel = { width: 320, height: 300 }

describe('placeBesideNode', () => {
  test('sits on the right of the node when that side is free', () => {
    const anchor = node('a', 100, 100)
    expect(placeBesideNode(anchor, [anchor], view, screen, panel)).toEqual({ x: 100 + 248 + 16, y: 100 })
  })

  test('moves to the next side when the right and left sides cover other nodes', () => {
    const anchor = node('a', 400, 200)
    const right = node('r', 704, 200)
    const left = node('l', 64, 200)
    const placed = placeBesideNode(anchor, [anchor, right, left], view, { width: 1400, height: 900 }, panel)
    expect(placed).toEqual({ x: 400, y: 200 + 200 + 16 })
  })

  test('stays on the screen when every side is taken', () => {
    const anchor = node('a', 0, 0)
    const others = [
      node('r', 264, -400, 248, 1200),
      node('l', -400, -400, 300, 1200),
      node('d', -400, 216, 1200, 400),
      node('u', -400, -400, 1200, 400),
    ]
    const placed = placeBesideNode(anchor, [anchor, ...others], view, screen, panel)
    expect(placed.x * view.zoom).toBeGreaterThanOrEqual(8)
    expect(placed.y * view.zoom).toBeGreaterThanOrEqual(8)
    expect(placed.x * view.zoom + panel.width).toBeLessThanOrEqual(screen.width)
    expect(placed.y * view.zoom + panel.height).toBeLessThanOrEqual(screen.height)
  })

  test('judges room on screen in pixels, so zoom changes the choice', () => {
    const anchor = node('a', 0, 700)
    // At 100% the right side would run off the bottom, so the panel goes above the node instead.
    expect(placeBesideNode(anchor, [anchor], view, screen, panel)).toEqual({ x: 0, y: 700 - 300 - 16 })
    // At 50% the same right side fits on screen, because the panel is half as tall in pixels.
    expect(placeBesideNode(anchor, [anchor], { x: 0, y: 0, zoom: 0.5 }, screen, panel)).toEqual({ x: 248 + 16, y: 700 })
  })
})
