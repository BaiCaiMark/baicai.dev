import PageHeader from '../../components/PageHeader'
import { hcccReadingTool } from '../../data/site'
import { pageMetadata } from '../../lib/metadata'
import ReadingPlan from './ReadingPlan'
import styles from './reading-plan.module.css'

export const metadata = pageMetadata(hcccReadingTool.name, hcccReadingTool.description, hcccReadingTool.href)

export default function HcccReadingPage() {
  return (
    <section className="page-section" lang="zh-Hant">
      <div className={`site-container ${styles.container}`}>
        <PageHeader eyebrow="HCCC · 2027 Bible Reading Plan" title="2027 讀經進度" description="哈利路亞豐盛生命靈糧堂" />
        <p className={styles.summary}>52 週 · 主日日期：2027 年 1 月 2 日至 12 月 25 日</p>
        <ReadingPlan />
        <p className={styles.source}>依 HCCC 提供的 2027 年度讀經進度表整理，保留原表週次與聚會日期。</p>
      </div>
    </section>
  )
}
