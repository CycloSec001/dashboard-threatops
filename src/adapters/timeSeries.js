const TIME_WINDOWS = {
  'Last 24 Hours': { duration: 24 * 60 * 60 * 1000, buckets: 24, format: date => date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
  'Last 7 Days': { duration: 7 * 24 * 60 * 60 * 1000, buckets: 7, format: date => date.toLocaleDateString([], { weekday: 'short' }) },
  'Last 30 Days': { duration: 30 * 24 * 60 * 60 * 1000, buckets: 15, format: date => date.toLocaleDateString([], { month: 'short', day: 'numeric' }) },
  'Last 90 Days': { duration: 90 * 24 * 60 * 60 * 1000, buckets: 13, format: date => date.toLocaleDateString([], { month: 'short', day: 'numeric' }) },
}

export function bucketEventTimes(events, timeFilter, now = Date.now()) {
  const window = TIME_WINDOWS[timeFilter] || TIME_WINDOWS['Last 24 Hours']
  const start = now - window.duration
  const bucketDuration = window.duration / window.buckets
  const counts = Array(window.buckets).fill(0)
  let timestampedEvents = 0

  for (const event of events) {
    const rawTimestamp = event?.event?.occurred_at || event?.occurred_at || event?.timestamp || event?.time
    const timestamp = typeof rawTimestamp === 'number' && rawTimestamp < 1e12
      ? rawTimestamp * 1000
      : new Date(rawTimestamp).getTime()
    if (!Number.isFinite(timestamp) || timestamp < start || timestamp > now) continue
    const index = Math.min(window.buckets - 1, Math.floor((timestamp - start) / bucketDuration))
    counts[index] += 1
    timestampedEvents += 1
  }

  if (timestampedEvents === 0) return []

  return counts.map((count, index) => ({
    t: window.format(new Date(start + bucketDuration * (index + 1))),
    count,
  }))
}
