import PageHeader from '../components/PageHeader'
import SectionHeader from '../components/SectionHeader'
import ProjectCard from '../components/ProjectCard'
import ToolCard from '../components/ToolCard'
import { activeTools, projectCategories, projects } from '../data/site'
import { pageMetadata } from '../lib/metadata'

export const metadata = pageMetadata('Projects | 2026 in review', 'A year-end collection of independent software, CAD/CAM, automation, creative experiments and public browser tools from baicai.', '/projects')

export default function ProjectsPage() {
  return (
    <section className="page-section">
      <div className="site-container">
        <PageHeader eyebrow="2026 / Year in review" title="Projects" description={`A workshop taking shape. From the fabrication floor to the church and the everyday desktop, practical needs became working tools, experiments and ideas worth keeping. This is a year-end snapshot of ${projects.length} studio projects and ${activeTools.length} public browser tools.`} />
        <p className="section-copy">Not every project is a public download or production-ready product. Active means a working tool or ongoing service; in progress includes prototypes, internal pilots and research. The collection is a record of what was built and learned, not a product catalogue.</p>
        {projectCategories.map((category, index) => (
          <section key={category} className="workspace-section" aria-labelledby={`project-group-${index}`}>
            <SectionHeader id={`project-group-${index}`} title={category} />
            <div className="project-grid">
              {projects.filter((project) => project.category === category).map((project) => <ProjectCard key={project.slug} project={project} />)}
            </div>
          </section>
        ))}
        <section className="workspace-section" aria-labelledby="public-tools">
          <SectionHeader id="public-tools" title="Public browser tools" />
          <div className="project-grid">
            {activeTools.map((tool) => <ToolCard key={tool.slug} tool={tool} />)}
          </div>
        </section>
      </div>
    </section>
  )
}
