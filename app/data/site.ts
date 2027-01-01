export const site = {
  name: 'baicai.dev',
  brandName: 'baicai',
  url: 'https://baicai.dev',
  description: 'An independent creative technology studio bringing fabrication experience, thoughtful design, software, and AI experimentation together.',
  email: 'baicai.exe@gmail.com',
  github: 'https://github.com/BaiCaiMark/baicai.dev',
  logo: '/brand/identity-2026/solid-form-mark.webp',
  shareImage: '/opengraph-image',
} as const

export const navItems = [
  { href: '/', label: 'Home' },
  { href: '/notes', label: 'Notes' },
  { href: '/tools', label: 'Tools' },
  { href: '/projects', label: 'Projects' },
  { href: '/about', label: 'About' },
] as const

export const footerLinks = [
  { href: '/contact', label: 'Contact' },
  { href: site.github, label: 'GitHub' },
] as const

export type ToolStatus = 'Active' | 'Draft' | 'Planned'
export type ToolCategory = 'Work' | 'Church' | 'Personal' | 'Utility'

export type ToolItem = {
  name: string
  slug: string
  href: `/tools/${string}` | null
  description: string
  status: ToolStatus
  category: ToolCategory
  shortLabel?: string
  icon?: string
}

export const a5Tool = {
  name: 'A5 Bridge Saw Converter',
  slug: 'a5-bridge-saw',
  href: '/tools/a5-bridge-saw',
  description: 'A quick reference for inch, fraction, and millimetre conversions used around A5 bridge-saw work. Verify values against the job before cutting.',
  status: 'Active',
  category: 'Work',
  shortLabel: 'A5',
  icon: '/theme/icons/tools.svg',
} satisfies ToolItem

export const siteMeasureTool = {
  name: 'Site Measure Studio',
  slug: 'site-measure',
  href: '/tools/site-measure',
  description: 'A mobile-first countertop measurement workspace (beta) with local projects, dimension and edge inputs, and reviewable PDF/DXF output. Confirm all field measurements before fabrication.',
  status: 'Active',
  category: 'Work',
  shortLabel: 'SM',
  icon: '/theme/icons/tools.svg',
} satisfies ToolItem

export const cadViewerTool = {
  name: 'Drawing Viewer',
  slug: 'cad-viewer',
  href: '/tools/cad-viewer',
  description: 'A lightweight, read-only viewer for DXF, DWG and PDF drawings on phones and desktops, with touch-friendly navigation.',
  status: 'Active',
  category: 'Work',
  shortLabel: 'CAD',
  icon: '/theme/icons/tools.svg',
} satisfies ToolItem

export const hcccReadingTool = {
  name: 'HCCC 2027 讀經進度',
  slug: 'hccc-reading-2027',
  href: '/tools/hccc-reading-2027',
  description: 'HCCC 2027 Bible reading plan: 52 weekly readings, upcoming service date, and month-by-month lookup.',
  status: 'Active',
  category: 'Church',
  shortLabel: 'HCCC',
  icon: '/theme/icons/notes.svg',
} satisfies ToolItem

export const tools: ToolItem[] = [a5Tool, siteMeasureTool, cadViewerTool, hcccReadingTool]
export const activeTools = tools.filter((tool) => tool.status === 'Active' && tool.href)
export const toolCategories: ToolCategory[] = ['Work', 'Church', 'Personal', 'Utility']

export const projectCategories = ["Fabrication & field work","AI & automation","Creative & personal tools","Church & presentation"] as const

export type ProjectCategory = (typeof projectCategories)[number]

export type ProjectItem = {
  category: ProjectCategory
  name: string
  slug: string
  status: 'Active' | 'In progress'
  description: string
  detail: string
  href?: string
}

export const projects: ProjectItem[] = [
  {
    category: "Fabrication & field work",
    name: "ZOLITH Studio",
    slug: "zolith-studio",
    status: "Active",
    description: "A Windows workspace for arranging countertop parts on slab photographs, matching natural veining and reviewing the assembly before fabrication. It has progressed from layout experiments to a field-tested desktop workflow with DXF exchange and client-review PDF exports.",
    detail: "Windows · CAD/CAM · Slab layout · Working desktop tool",
  },
  {
    category: "Fabrication & field work",
    name: "True Form Studio",
    slug: "true-form-studio",
    status: "Active",
    description: "Prepares countertop drawings for manufacturing by interpreting geometry, organising parts and reviewing edges, cutouts, seams and allowances. The latest 2026 builds broadened real-world drawing compatibility and refined the product identity while preserving earlier releases.",
    detail: "Windows · DXF · Manufacturing preparation · Working desktop tool",
  },
  {
    category: "Fabrication & field work",
    name: "Nexus",
    slug: "nexus",
    status: "In progress",
    description: "Turns a shared order-tracking workflow into a collaborative system around projects and parallel work. Its desktop and mobile interfaces share one source of truth, with operator attribution, task dispatch and searchable project information. The system is being refined and validated for internal use.",
    detail: "Business workflow · Desktop / mobile web · Internal pilot",
  },
  {
    category: "Fabrication & field work",
    name: "NC Flow Studio",
    slug: "nc-flow-studio",
    status: "Active",
    description: "Brings CNC output monitoring, established post-processing rules, file transfer, NC code review and visual operation sequencing into one portable workspace. The tool grew through practical shop-floor feedback rather than adding another disconnected utility.",
    detail: "Windows · CNC workflow · NC editing · Portable",
  },
  {
    category: "Fabrication & field work",
    name: "Tool Rack Studio",
    slug: "tool-rack-studio",
    status: "In progress",
    description: "Explores a visual tool library for CNC tool identification, assignments, searchable records and historical backup comparisons. A working preview is available for continued field validation.",
    detail: "Windows · Tool management · Preview",
  },
  {
    category: "Fabrication & field work",
    name: "Leica Fit Studio",
    slug: "leica-fit-studio",
    status: "In progress",
    description: "Makes raw laser measurement drawings easier to understand and prepare for drafting. The prototype fits candidate lines, displays deviations, and lets operators review or adjust geometry while preserving original measurements.",
    detail: "Windows · 2DG / DXF · Measurement review · Prototype",
  },
  {
    category: "Fabrication & field work",
    name: "Stone Image Studio",
    slug: "stone-image-studio",
    status: "In progress",
    description: "Investigates uneven lighting and colour in industrial slab photographs without sacrificing the natural texture or original image geometry. Early experiments improved some images; a reusable production calibration remains unproven.",
    detail: "Research · Image processing · Colour uniformity",
  },
  {
    category: "Fabrication & field work",
    name: "Zone Pulse",
    slug: "zone-pulse",
    status: "In progress",
    description: "A lightweight keyboard-driven overlay exploring faster access to work while leaving drawing software in focus. It is an interaction prototype, not a replacement for the existing file workflow.",
    detail: "Windows · Interaction design · Prototype",
  },
  {
    category: "AI & automation",
    name: "Yoru",
    slug: "yoru",
    status: "Active",
    description: "A self-hosted personal AI agent for monitoring, selected automations, task capture and device status. Recent work separates routine background services from model availability and gives actions clearer, verifiable results.",
    detail: "AI agents · Self-hosted · Personal automation",
  },
  {
    category: "AI & automation",
    name: "Mason",
    slug: "mason",
    status: "In progress",
    description: "An edge-computing agent experiment for routine monitoring and carefully scoped device operations. The emphasis is dependable local services, transparent reporting and human control.",
    detail: "Edge computing · AI agents · Internal experiment",
  },
  {
    category: "AI & automation",
    name: "BaiCai Node",
    slug: "baicai-node",
    status: "In progress",
    description: "Experiments with a consistent way to inspect and manage distributed computers and always-on systems. The goal is to make everyday remote maintenance less dependent on sitting in front of each device.",
    detail: "Remote management · Automation · Internal experiment",
  },
  {
    category: "AI & automation",
    name: "CAD Agent Lab",
    slug: "cad-agent-lab",
    status: "In progress",
    description: "Investigates AI-assisted CAD and 3D modelling through existing software interfaces. Initial experiments verified simple geometry creation, file readback and independent validation across AutoCAD and Blender.",
    detail: "CAD · Blender · MCP · Experimental",
  },
  {
    category: "AI & automation",
    name: "HAVEN",
    slug: "haven",
    status: "In progress",
    description: "A local AI companion environment exploring conversation, expressive interfaces and privacy-conscious use of local models. The project remains an evolving research and creative workspace.",
    detail: "Local AI · Interaction design · Experimental",
  },
  {
    category: "AI & automation",
    name: "Vesper Character Lab",
    slug: "vesper-character-lab",
    status: "In progress",
    description: "A character-design research lab for consistent visual identity, expressive poses and modular assets for a virtual companion. The focus is visual continuity across future interfaces and animation.",
    detail: "Character design · 3D / animation · Creative research",
  },
  {
    category: "Creative & personal tools",
    name: "BlenderWork",
    slug: "blenderwork",
    status: "In progress",
    description: "An editable 3D visualisation workflow for countertop, kitchen and bathroom concepts. The lab explores reusable scene templates and reproducible modelling scripts rather than treating each render as a one-off.",
    detail: "Blender · Visualisation · Workflow research",
  },
  {
    category: "Creative & personal tools",
    name: "PDF Export Studio",
    slug: "pdf-export-studio",
    status: "Active",
    description: "A compact Windows utility for converting Word and PowerPoint documents into PDFs and high-resolution images. It aims to make recurring presentation and document preparation quick, repeatable and offline-friendly.",
    detail: "Windows · Document conversion · Working utility",
  },
  {
    category: "Creative & personal tools",
    name: "Rill",
    slug: "rill",
    status: "Active",
    description: "A portable media preparation utility with format and quality selection, progress feedback, queue management and multilingual interface. It helps organise authorised media for offline use without tying the workflow to a single engine.",
    detail: "Windows · Media preparation · Portable",
  },
  {
    category: "Creative & personal tools",
    name: "RigForge",
    slug: "rigforge",
    status: "In progress",
    description: "A personal collection of repeatable Windows diagnostics and maintenance routines, focused on understanding a problem before changing the system.",
    detail: "Windows · Diagnostics · Maintenance workflow",
  },
  {
    category: "Church & presentation",
    name: "Selah",
    slug: "selah",
    status: "Active",
    description: "A portable scripture reference and presentation tool with book and passage search, preparation lists and dual-screen projection. Designed for quick use during worship and teaching.",
    detail: "Windows · Scripture reference · Presentation",
  },
  {
    category: "Church & presentation",
    name: "Eidos",
    slug: "eidos",
    status: "Active",
    description: "A content-first sermon presentation builder, turning structured notes and Scripture references into editable PowerPoint decks. It explores consistent global styling with room for local adjustments.",
    detail: "Windows · Presentation design · Native PPTX",
  },
  {
    category: "Church & presentation",
    name: "Service Deck",
    slug: "service-deck",
    status: "Active",
    description: "Assembles the recurring components of a church service into a single PowerPoint workflow. Existing worship, offering, sermon and announcement materials remain editable rather than being locked into a new presentation format.",
    detail: "Windows · Service preparation · PowerPoint",
  },
  {
    category: "Church & presentation",
    name: "Worship PPT Studio",
    slug: "worship-ppt-studio",
    status: "In progress",
    description: "A focused workflow for preparing and updating editable worship slides, making typography, layout and bilingual presentation more consistent where needed.",
    detail: "Presentation design · Worship materials · Workflow",
  },
  {
    category: "Church & presentation",
    name: "Offline Scripture Helper",
    slug: "offline-scripture-helper",
    status: "Active",
    description: "A local-only reference and text-preparation helper for presentation work. It remains a private application, separate from the public browser-based tools.",
    detail: "Local utility · Presentation preparation",
  },
  {
    category: "Creative & personal tools",
    name: "baicai.dev",
    slug: "baicai-dev",
    status: "Active",
    description: "The public home of this independent creative technology practice: practical browser tools, design experiments and honest records of how software grows from real work. The site gained a refreshed visual identity and expanded tools throughout 2026.",
    detail: "Next.js / React · GitHub / Vercel · Public website",
    href: "https://github.com/BaiCaiMark/baicai.dev",
  },
]

export type NoteItem = {
  slug: string
  title: string
  date: string
  summary: string
}

export const notes: NoteItem[] = [
  {
    slug: '2026-project-review',
    title: '2026 — A workshop taking shape',
    date: '2026-12-31',
    summary: 'From fabrication and field measurement to worship, personal tools and local AI experiments, the studio grew by turning recurring needs into useful software. Explore the updated Projects directory for the year-end collection, including working tools, prototypes and ongoing research.',
  },
  {
    slug: 'a-form-that-can-change-colour',
    title: 'One form, different light',
    date: '2026-11-09',
    summary: 'The baicai identity keeps its continuous, turning triangular form while exploring warmer colours and clearer small-size applications.',
  },
  {
    slug: 'tools-shaped-by-field-work',
    title: 'Tools shaped by field work',
    date: '2026-11-08',
    summary: 'Site Measure Studio is growing from real countertop measuring habits: dimensions first, clear allowances, imperfect walls, and drawings that explain what was measured.',
  },
  {
    slug: 'drawing-viewer-on-the-phone',
    title: 'A drawing viewer that travels',
    date: '2026-11-04',
    summary: 'Bringing DXF, DWG and PDF viewing to a lightweight browser tool, with special attention to the way people pan and zoom on a phone.',
  },
  {
    slug: 'geometry-before-automation',
    title: 'Geometry before automation',
    date: '2026-11-02',
    summary: 'ZOLITH and True Form Studio keep returning to the same lesson: reliable CAD/CAM starts with correct geometry, explicit assumptions, and careful validation.',
  },
  {
    slug: 'rebuilding-the-site',
    title: 'Rebuilding the site',
    date: '2026-06-17',
    summary: 'Starting from a clean structure that stays easy to understand, maintain, and improve.',
  },
]

export const recentNotes = [...notes].sort((a, b) => b.date.localeCompare(a.date))

export function formatNoteDate(date: string) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`))
}
