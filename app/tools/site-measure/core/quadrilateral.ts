import { edgeLabels, quadCorners, quadEdges, parallelPairs, quadReading, value, type QuadEdge, type Shape } from './model'
import type { Point } from './geometry'

type Status = 'template' | 'constrained' | 'incomplete' | 'conflict'
type QuadSolution = { points: Point[] | null; status: Status; message: string }
const tolerance = 1e-7
const near = (a: number, b: number) => Math.abs(a - b) <= tolerance
const segmentLength = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)
export const quadLength = (points: Point[], edge: QuadEdge) => {
  const i = quadEdges.indexOf(edge)
  return segmentLength(points[i], points[(i + 1) % 4])
}
export function measuredQuadLength(shape: Shape, edge: QuadEdge): number | null {
  const quantity = quadReading(shape, edge)
  const length = quantity ? value(quantity) : null
  return length !== null && length > 0 ? length : null
}
export function hasExplicitRelationships(shape: Shape) {
  return parallelPairs.some(key => shape.quadrilateral?.parallel?.[key]) ||
    quadCorners.some(key => shape.quadrilateral?.square?.[key])
}
export function needsQuadRelationships(shape: Shape) {
  if (shape.template !== 'rectangle') return false
  if (hasExplicitRelationships(shape)) return true
  return quadEdges.slice(0, 2).some((edge, i) => {
    const a = measuredQuadLength(shape, edge), b = measuredQuadLength(shape, quadEdges[i + 2])
    return a !== null && b !== null && !near(a, b)
  })
}
export function rectangleTemplateLength(shape: Shape, edge: QuadEdge): number | null {
  const i = quadEdges.indexOf(edge)
  const reading = quadReading(shape, edge)
  if (reading?.input.trim()) return measuredQuadLength(shape, edge)
  return measuredQuadLength(shape, quadEdges[(i+2)%4])
}
const incomplete = (message: string): QuadSolution => ({points:null, status:'incomplete', message})
const conflict = (message: string): QuadSolution => ({points:null, status:'conflict', message})
const rectangle = (w: number, h: number): Point[] => [{x:0,y:0},{x:w,y:0},{x:w,y:h},{x:0,y:h}]

function anchorFrame(points: Point[], edge: QuadEdge): Point[] {
  const i = quadEdges.indexOf(edge), a = points[i], b = points[(i + 1) % 4]
  const turn = i * Math.PI / 2 - Math.atan2(b.y - a.y, b.x - a.x)
  const cos = Math.cos(turn), sin = Math.sin(turn)
  return points.map(p => {
    const x = p.x - a.x, y = p.y - a.y
    const rx = x*cos-y*sin, ry = x*sin+y*cos
    return {x:Math.abs(rx)<tolerance?0:rx, y:Math.abs(ry)<tolerance?0:ry}
  })
}

function fromCyclicOrder(points: Point[], start: number) {
  return quadEdges.map((_, i) => points[(i + 4 - start) % 4])
}

// Opposite parallel runs and either a known square side or both side lengths.
function trapezoid(lengths: (number|null)[], square: boolean[], start: number): Point[] | string | null {
  const [back, right, front, left] = quadEdges.map((_, i) => lengths[(i + start) % 4])
  if (back === null || front === null) return null
  const at = (i: number) => square[(i + start) % 4]
  const delta = back - front
  let shift: number, depthSquared: number
  if (at(1) || at(2)) {
    if (right === null && left === null) return null
    shift = 0
    depthSquared = right === null ? left! ** 2 - delta ** 2 : right ** 2
  } else if (at(0) || at(3)) {
    if (right === null && left === null) return null
    shift = -delta
    depthSquared = left === null ? right! ** 2 - shift ** 2 : left ** 2
  } else {
    if (right === null || left === null) return null
    if (near(delta, 0)) return near(right, left) ? null : 'Equal parallel runs require equal side lengths.'
    shift = ((left - right) * (left + right) - delta ** 2) / (2 * delta)
    depthSquared = (right - Math.abs(shift)) * (right + Math.abs(shift))
  }
  if (depthSquared <= tolerance ** 2) return 'The measured sides cannot close with these relationships.'
  const h = Math.sqrt(depthSquared)
  return fromCyclicOrder([{x:0,y:0},{x:back,y:0},{x:back+shift,y:h},{x:delta+shift,y:h}], start)
}

// A square corner fixes a diagonal. The opposite vertex is the convex circle intersection across it.
function fromSquareCorner(lengths: number[], corner: number): Point[] | null {
  const start = (corner + 3) % 4
  const [a,b,c,d] = quadEdges.map((_, i) => lengths[(start + i) % 4])
  const diagonal = Math.hypot(a,b)
  const along = (d*d - c*c + diagonal*diagonal) / (2*diagonal)
  const heightSquared = (d - Math.abs(along)) * (d + Math.abs(along))
  if (heightSquared <= tolerance ** 2) return null
  const ux=a/diagonal, uy=b/diagonal, h=Math.sqrt(heightSquared)
  return fromCyclicOrder([{x:0,y:0},{x:a,y:0},{x:a,y:b},{x:along*ux-h*uy,y:along*uy+h*ux}], start)
}
export function solveQuadrilateral(shape: Shape): QuadSolution {
  const lengths = quadEdges.map(edge => measuredQuadLength(shape, edge))
  const invalid = quadEdges.find((edge, i) => quadReading(shape,edge)?.input.trim() && lengths[i] === null)
  if (invalid) return conflict(edgeLabels[invalid] + ' needs a valid positive measurement.')
  const anchor = shape.quadrilateral?.anchor ?? 'back'
  const [back,right,front,left] = lengths
  if (!needsQuadRelationships(shape)) {
    const w = back ?? front, h = right ?? left
    if (w === null || h === null) return incomplete('Measure a length and a depth. The rectangle is a template guide.')
    return {points:anchorFrame(rectangle(w,h),anchor), status:'template', message:'Rectangle template relationships'}
  }

  const square = quadCorners.map(key => !!shape.quadrilateral?.square?.[key])
  const parallel = parallelPairs.map(key => !!shape.quadrilateral?.parallel?.[key])
  square.forEach((active, i) => {
    if (active && square[(i+1)%4]) parallel[(i+1)%2] = true
  })
  const complete = lengths.every(n=>n!==null)
  if (complete && Math.max(...lengths)*2 >= lengths.reduce((sum,n)=>sum+n,0)-tolerance) {
    return conflict('The longest reading is too long for the four edges to close.')
  }
  let candidate: Point[] | string | null = null
  if (parallel[0] && parallel[1]) {
    if (back !== null && front !== null && !near(back,front) || right !== null && left !== null && !near(right,left))
      return conflict('These parallel pairs require equal opposite lengths.')
    const w=back??front, h=right??left
    if (square.some(Boolean) && w!==null && h!==null) candidate=rectangle(w,h)
  } else if (parallel.some(Boolean)) {
    candidate=trapezoid(lengths,square,parallel[0]?0:1)
  } else if (square.some(Boolean) && complete) {
    candidate=fromSquareCorner(lengths,square.indexOf(true)) ?? 'These four lengths cannot close at the specified square corner.'
  }
  if (typeof candidate === 'string') return conflict(candidate)
  if (!candidate) {
    const mismatch = back!==null&&front!==null&&!near(back,front) ? 'Front and Back differ. ' : right!==null&&left!==null&&!near(right,left) ? 'Right and Left differ. ' : ''
    return incomplete(mismatch + 'More measurements or relationships are needed to locate the corners.')
  }

  const points = candidate
  const vectors = points.map((a,i) => {
    const b = points[(i + 1) % 4], length = segmentLength(a,b)
    return {x:(b.x-a.x)/length,y:(b.y-a.y)/length,length}
  })
  if (vectors.some((v,i) => {
    const next = vectors[(i+1)%4]
    return v.length <= tolerance || v.x*next.y-v.y*next.x <= tolerance
  })) return conflict('These readings would produce a collapsed or crossing outline.')
  if (lengths.some((n,i) => n!==null && !near(n,vectors[i].length))) return conflict('The edge lengths disagree with the selected relationships.')
  if (square.some((active,i) => {
    const u=vectors[(i+3)%4],v=vectors[i]
    return active && Math.abs(u.x*v.x+u.y*v.y) > tolerance
  })) return conflict('The selected square corners disagree with the measured outline.')

  return {points:anchorFrame(points,anchor), status:'constrained', message:'Solved from measurements and explicit relationships'}
}
