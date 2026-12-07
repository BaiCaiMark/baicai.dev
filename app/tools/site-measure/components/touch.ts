import type { Point } from '../core/geometry'
import type { Edge } from '../core/model'

export type ScreenEdge = { partId: string; edge: Edge; a: Point; b: Point }
/** Distances are CSS pixels, after the full SVG transform. Ties keep input order. */
export function nearestEdge(point: Point, edges: ScreenEdge[], radius = 22): ScreenEdge | null {
  let nearest: ScreenEdge | null = null, best = radius + 1e-6
  for (const edge of edges) {
    const dx=edge.b.x-edge.a.x,dy=edge.b.y-edge.a.y,length=dx*dx+dy*dy
    const t=length?Math.max(0,Math.min(1,((point.x-edge.a.x)*dx+(point.y-edge.a.y)*dy)/length)):0
    const distance=Math.hypot(point.x-edge.a.x-t*dx,point.y-edge.a.y-t*dy)
    if(distance<=radius&&(!nearest||distance<best-1e-6)){nearest=edge;best=distance}
  }
  return nearest
}
