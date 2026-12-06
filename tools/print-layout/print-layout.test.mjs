import test from 'node:test'
import assert from 'node:assert/strict'
import { calculatePageLayout as plan, DEFAULT_PRINT_CONFIG as defaults } from './print-layout.ts'

test('an exact A4 printable area fits one sheet', () => {
  assert.equal(plan(190, 277).totalPages, 1)
  assert.equal(plan(190.01, 277).totalPages, 2)
})

test('overlap is counted once, including the last partial tile', () => {
  const { pages, columns, rows } = plan(371, 300)
  assert.deepEqual([columns, rows], [3, 2])
  assert.deepEqual(pages.at(-1), { pageX: 2, pageY: 1, offsetXMm: 360, offsetYMm: 267, widthMm: 11, heightMm: 33 })
  assert.equal(plan(370, 544).totalPages, 4)
})

test('scaled tiles are returned in original design coordinates', () => {
  const { pages } = plan(100, 100, { ...defaults, scale: 2 })
  assert.equal(pages.length, 2)
  assert.deepEqual([pages[1].offsetXMm, pages[1].widthMm], [90, 10])
  assert.equal(plan(380, 554, { ...defaults, scale: 0.5 }).totalPages, 1)
})

test('invalid sizes yield a message and no pages', () => {
  for (const args of [[0, 10], [Infinity, 1], [1e20, 1e20], [10, 10, { ...defaults, overlapMm: 190 }],
    [10, 10, { ...defaults, customWidthMm: 20 }]]) {
    const result = plan(...args)
    assert.ok(result.error)
    assert.equal(result.totalPages, 0)
  }
})
