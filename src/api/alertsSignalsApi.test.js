import test from 'node:test'
import assert from 'node:assert/strict'
import { bucketEventTimes } from '../adapters/timeSeries.js'

test('builds signal trend buckets only from backend event timestamps', () => {
  const now = Date.UTC(2026, 11, 4, 12)
  const trend = bucketEventTimes([
    { event: { occurred_at: new Date(now - 60_000).toISOString() } },
    { event: { occurred_at: new Date(now - 60_000).toISOString() } },
    { event: {} },
  ], 'Last 24 Hours', now)

  assert.equal(trend.length, 24)
  assert.equal(trend.reduce((total, bucket) => total + bucket.count, 0), 2)
})

test('does not imply zero activity when backend records have no timestamps', () => {
  assert.deepEqual(bucketEventTimes([{ event: { type: 'login' } }], 'Last 24 Hours'), [])
})
