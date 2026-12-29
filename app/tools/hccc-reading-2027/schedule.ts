import plan from '../../data/hccc-2027-reading-plan.json'

export const weeks = plan.weeks
export const months = Array.from({ length: 12 }, (_, index) => ({
  number: index + 1,
  weeks: weeks.filter(week => Number(week.date.slice(5, 7)) === index + 1),
}))

// Vancouver observes UTC-7 year-round; Whitehorse currently follows the same offset.
export function vancouverDate(now: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'America/Whitehorse',
  }).formatToParts(now)
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value).join('-')
}

export function upcomingWeek(today: string) {
  return weeks.find(week => week.date >= today) ?? weeks[weeks.length - 1]
}

/** Each date in the church's table is the final day of its reading week (Saturday). */
export function readingStartDate(meetingDate: string) {
  const date = new Date(meetingDate + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() - 6)
  return date.toISOString().slice(0, 10)
}

export function readingPeriodLabel(meetingDate: string) {
  const shortDate = (date: string) => Number(date.slice(5, 7)) + '/' + Number(date.slice(8))
  return shortDate(readingStartDate(meetingDate)) + '–' + shortDate(meetingDate)
}

export function readingYearStatus(today: string) {
  if (today < readingStartDate(weeks[0].date)) return 'before'
  if (today > weeks[weeks.length - 1].date) return 'ended'
  return 'active'
}
