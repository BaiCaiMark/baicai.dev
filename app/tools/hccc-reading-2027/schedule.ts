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
