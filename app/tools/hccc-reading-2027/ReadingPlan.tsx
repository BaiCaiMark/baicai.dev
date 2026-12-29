'use client'

import { useRef, useState, useSyncExternalStore, type TouchEvent } from 'react'
import { months, readingPeriodLabel, readingYearStatus, upcomingWeek, vancouverDate, weeks } from './schedule'
import styles from './reading-plan.module.css'

function subscribe(listener: () => void) {
  const timer = window.setInterval(listener, 60_000)
  window.addEventListener('pageshow', listener)
  document.addEventListener('visibilitychange', listener)
  return () => {
    window.clearInterval(timer)
    window.removeEventListener('pageshow', listener)
    document.removeEventListener('visibilitychange', listener)
  }
}

const getToday = () => vancouverDate(new Date())
const serverToday = () => weeks[0].date
type Week = (typeof weeks)[number]

function ReadingCard({ week, label, featured = false, direction, onSelect, onReturn }: {
  week: Week, label: string, featured?: boolean,
  direction?: 'previous' | 'next', onSelect?: () => void, onReturn?: () => void,
}) {
  const Tag = featured ? 'h2' : 'h3'
  return (
    <article key={featured ? week.week : undefined} className={featured ? styles.primaryCard : styles.sideCard} data-interactive={Boolean(onSelect)} aria-live={featured ? "polite" : undefined}>
      <div className={styles.cardTop}>
        <span className={styles.cardLabel}>{direction === 'previous' && <span aria-hidden="true">← </span>}{label}{direction === 'next' && <span aria-hidden="true"> →</span>}</span>
        <time dateTime={week.date}>主日 {Number(week.date.slice(5, 7))}/{Number(week.date.slice(8))}</time>
      </div>
      <div className={styles.cardBody}>
        <p className={styles.cardWeek}>第 {week.week} 週 <span>· {readingPeriodLabel(week.date)}</span></p>
        <Tag className={styles.cardBook}>{week.book}</Tag>
        <p className={styles.cardChapters}>{week.chapters}</p>
      </div>
      {featured && <div className={styles.cardFoot}>{onReturn ? <button type="button" className={styles.returnButton} onClick={onReturn}>返回本週</button> : <span>2027 讀經旅程</span>}<span>{String(week.week).padStart(2, '0')} / 52</span></div>}
      {onSelect && <button type="button" className={styles.cardNav} onClick={onSelect} aria-label={`查看第 ${week.week} 週：${week.book} ${week.chapters}`} />}
    </article>
  )
}

export default function ReadingPlan() {
  const today = useSyncExternalStore(subscribe, getToday, serverToday)
  const [month, setMonth] = useState('all')
  const [viewedWeek, setViewedWeek] = useState<number | null>(null)
  const touchOrigin = useRef<{ x: number, y: number } | null>(null)
  const current = upcomingWeek(today)
  const yearStatus = readingYearStatus(today)
  const ended = yearStatus === 'ended'
  const before = yearStatus === 'before'
  const displayed = weeks[(viewedWeek ?? current.week) - 1]
  const browsing = displayed.week !== current.week
  const previous = weeks[displayed.week - 2]
  const next = weeks[displayed.week]
  const label = browsing ? '翻閱讀經' : ended ? '年度最後一週' : before ? '即將開始' : '本週讀經'
  const currentMonth = Number(current.date.slice(5, 7))
  const elapsed = weeks.filter(week => week.date < today).length

  function selectWeek(number: number) {
    if (number < 1 || number > weeks.length) return
    setViewedWeek(number === current.week ? null : number)
  }

  function startSwipe(event: TouchEvent<HTMLElement>) {
    const touch = event.touches[0]
    touchOrigin.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null
  }

  function finishSwipe(event: TouchEvent<HTMLElement>) {
    const origin = touchOrigin.current
    touchOrigin.current = null
    const touch = event.changedTouches[0]
    if (!origin || !touch || event.touches.length) return
    const dx = touch.clientX - origin.x
    const dy = touch.clientY - origin.y
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      selectWeek(displayed.week + (dx < 0 ? 1 : -1))
    }
  }

  function showMonth(number: number) {
    setMonth(String(number))
    window.requestAnimationFrame(() => {
      document.getElementById('reading-list')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' })
    })
  }

  return (
    <>
      <section className={styles.weekCards} aria-label="近期讀經" onTouchStart={startSwipe} onTouchEnd={finishSwipe} onTouchCancel={() => { touchOrigin.current = null }}>
        {previous ? <ReadingCard week={previous} label={browsing || ended ? '前一週' : '上週讀經'} direction="previous" onSelect={() => selectWeek(previous.week)} /> : (
          <article className={styles.boundaryCard}><span className={styles.cardLabel}>年度起點</span><p>新一年的讀經旅程</p><span>2027 · 52 週</span></article>
        )}
        <ReadingCard week={displayed} label={label} featured onReturn={browsing ? () => setViewedWeek(null) : undefined} />
        {next ? <ReadingCard week={next} label={browsing ? '後一週' : before ? '第二週讀經' : '下週讀經'} direction="next" onSelect={() => selectWeek(next.week)} /> : (
          <article className={styles.boundaryCard}><span className={styles.cardLabel}>年度終點</span><p>這一年的讀經旅程</p><span>12 月 25 日 · 第 52 週</span></article>
        )}
      </section>

      <section className={styles.timeline} aria-label="年度讀經時間軸">
        <div className={styles.timelineHeading}>
          <div>
            <p className={styles.timelineKicker}>2027 · READING JOURNEY</p>
            <h2>一年的讀經旅程</h2>
          </div>
          <p className={styles.timelinePosition}>{before ? '即將從 12 月 27 日開始' : ended ? '全年週次已結束' : <>第 <strong>{current.week}</strong> / 52 週</>}</p>
        </div>
        <div className={styles.timelineMonths}>
          {months.map(group => (
            <button
              key={group.number}
              type="button"
              className={styles.timelineMonth}
              data-current={!ended && group.number === currentMonth}
              aria-label={`${group.number} 月，查看第 ${group.weeks[0].week} 至 ${group.weeks[group.weeks.length - 1].week} 週`}
              aria-pressed={month === String(group.number)}
              onClick={() => showMonth(group.number)}
            >
              <span className={styles.monthNumber}>{group.number} 月</span>
              <span className={styles.tickGroup} aria-hidden="true">
                {group.weeks.map(week => (
                  <span key={week.week} className={styles.tick} data-phase={week.week <= elapsed ? 'past' : week.week === current.week && !ended ? 'current' : 'future'} />
                ))}
              </span>
            </button>
          ))}
        </div>
        <div className={styles.timelineLegend}>
          <span><i data-phase="past" />已過週次</span>
          <span><i data-phase="current" />{before ? '即將開始' : '當前週次'}</span>
          <span><i data-phase="future" />後續週次</span>
        </div>
      </section>

      <div className={styles.listHeader} id="reading-list">
        <div><h2>全年進度</h2><p className={styles.listNote}>日期為各週主日，讀經自前一個週日開始。</p></div>
        <label className={styles.monthLabel}>
          <span className={styles.srOnly}>篩選月份</span>
          <select aria-label="篩選月份" value={month} onChange={event => setMonth(event.target.value)}>
            <option value="all">所有月份</option>
            {months.map(group => <option key={group.number} value={group.number}>{group.number} 月</option>)}
          </select>
        </label>
      </div>

      {months.map(group => (
        <section className={styles.month} key={group.number} hidden={month !== 'all' && month !== String(group.number)}>
          <h3>{group.number} 月 <span>第 {group.weeks[0].week}–{group.weeks[group.weeks.length - 1].week} 週</span></h3>
          <div className={styles.rows}>
            {group.weeks.map(week => (
              <article
                key={week.week}
                id={'reading-week-' + week.week}
                className={week.week === current.week ? styles.current : styles.row}
                aria-current={week.week === current.week && !ended ? 'date' : undefined}
              >
                <div className={styles.rowDate}>第 {week.week} 週
                  <time dateTime={week.date}>{Number(week.date.slice(5, 7))}/{Number(week.date.slice(8))}</time>
                </div>
                <div className={styles.rowBook}>{week.book}
                  {week.week === current.week && <span className={styles.status}>{ended ? '最後一週' : before ? '即將開始' : '本週'}</span>}
                </div>
                <div className={styles.rowVerse}>{week.chapters}</div>
              </article>
            ))}
          </div>
        </section>
      ))}
    </>
  )
}
