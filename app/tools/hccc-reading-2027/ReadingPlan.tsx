'use client'

import { useState, useSyncExternalStore } from 'react'
import { months, upcomingWeek, vancouverDate, weeks } from './schedule'
import styles from './reading-plan.module.css'

function subscribe(listener: () => void) {
  const timer = window.setInterval(listener, 60_000)
  return () => window.clearInterval(timer)
}

const getToday = () => vancouverDate(new Date())
const serverToday = () => weeks[0].date

export default function ReadingPlan() {
  const today = useSyncExternalStore(subscribe, getToday, serverToday)
  const [month, setMonth] = useState('all')
  const current = upcomingWeek(today)
  const ended = today > weeks[weeks.length - 1].date
  const before = today < weeks[0].date

  function jumpToReading() {
    setMonth('all')
    window.requestAnimationFrame(() => {
      document.getElementById('reading-week-' + current.week)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }

  return (
    <>
      <section className={styles.feature} aria-label="近期讀經">
        <div>
          <p className="eyebrow">{ended ? '年度最後一週' : before ? '下一次讀經' : '近期讀經'}</p>
          <p className={styles.featureDate}>第 {current.week} 週 · <time dateTime={current.date}>{current.date.replaceAll('-', '/')}</time></p>
          <h2 className={styles.featureBook}>{current.book}</h2>
          <p className={styles.featureVerse}>{current.chapters}</p>
        </div>
        <div className={styles.featureAside}>
          <p>{ended ? '2027 年度進度已結束' : '依溫哥華日期定位'}</p>
          <button type="button" className="button-primary" onClick={jumpToReading}>查看所在週次</button>
        </div>
      </section>

      <div className={styles.listHeader}>
        <h2>全年進度</h2>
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
                  {week.week === current.week && <span className={styles.status}>{ended ? '最後一週' : '近期'}</span>}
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
