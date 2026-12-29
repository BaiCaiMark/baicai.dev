import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readingPeriodLabel, readingStartDate, readingYearStatus, upcomingWeek, vancouverDate, weeks } from '../../app/tools/hccc-reading-2027/schedule'

test('the first reading week starts in December, before its January 2 meeting', () => {
  assert.equal(readingStartDate(weeks[0].date), '2026-12-27')
  assert.equal(readingPeriodLabel(weeks[0].date), '12/27–1/2')
  assert.equal(readingYearStatus('2026-12-26'), 'before')
  assert.equal(readingYearStatus('2026-12-27'), 'active')
  assert.equal(readingYearStatus('2026-12-28'), 'active')
  assert.equal(upcomingWeek('2026-12-28').week, 1)
})

test('every meeting date is the inclusive last day of a seven-day reading week', () => {
  assert.equal(weeks.length, 52)
  for (const week of weeks) {
    assert.equal(upcomingWeek(readingStartDate(week.date)).week, week.week)
    assert.equal(upcomingWeek(week.date).week, week.week)
  }
  assert.equal(upcomingWeek('2027-01-03').week, 2)
  assert.equal(readingYearStatus('2027-12-25'), 'active')
  assert.equal(readingYearStatus('2027-12-26'), 'ended')
})

test('week rollover follows the Vancouver date, not UTC midnight', () => {
  assert.equal(vancouverDate(new Date('2027-01-03T06:59:59Z')), '2027-01-02')
  assert.equal(vancouverDate(new Date('2027-01-03T07:00:00Z')), '2027-01-03')
})
