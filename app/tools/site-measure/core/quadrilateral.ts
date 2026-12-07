import { edgeLabels, quadCorners, quadEdges, quadSides, parallelPairs, quadReading, value, type QuadDatum, type QuadEdge, type QuadSide, type Shape } from './model'
import type { Point } from './geometry'

type Status = 'template' | 'constrained' | 'incomplete' | 'conflict'
export type RelationSource = 'template' | 'explicit' | 'derived'
export type QuadRelations = {
  datum: QuadEdge
  parallel: Partial<Record<typeof parallelPairs[number],RelationSource>>
  square: Partial<Record<typeof quadCorners[number],RelationSource>>
}
type QuadSolution = { points: Point[] | null; status: Status; message: string; relations?:QuadRelations }
type Projection = {offset:number|null; depth:number|null}
type Relations = {parallel:boolean[]; square:boolean[]}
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
export function needsQuadRelationships(shape: Shape) {
  if (shape.template !== 'rectangle') return false
  if (shape.quadrilateral?.[shape.basis]?.projections ||
      parallelPairs.some(key => shape.quadrilateral?.parallel?.[key] !== undefined) ||
      quadCorners.some(key => shape.quadrilateral?.square?.[key] !== undefined)) return true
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
const rectangle = (w: number, h: number): Point[] => [{x:0,y:0},{x:w,y:0},{x:w,y:h},{x:0,y:h}]

function anchorFrame(points: Point[], edge: QuadEdge, explicit: boolean): Point[] {
  const i = quadEdges.indexOf(edge), a = points[i], b = points[(i + 1) % 4]
  const turn = i * Math.PI / 2 - Math.atan2(b.y - a.y, b.x - a.x)
  const cos = Math.cos(turn), sin = Math.sin(turn)
  // Keep the legacy origin when Front supplies only the default orientation.
  const origin=explicit?a:points[0]
  return points.map(p => {
    const x = p.x - origin.x, y = p.y - origin.y
    const rx = x*cos-y*sin, ry = x*sin+y*cos
    return {x:Math.abs(rx)<tolerance?0:rx, y:Math.abs(ry)<tolerance?0:ry}
  })
}

function fromCyclicOrder(points: Point[], start: number) {
  return quadEdges.map((_, i) => points[(i + 4 - start) % 4])
}

// Opposite parallel runs and either a known square side or both side lengths.
function trapezoid(lengths: (number|null)[], square: boolean[], start: number): Point[] | null {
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
    if (near(delta, 0)) return null
    shift = ((left - right) * (left + right) - delta ** 2) / (2 * delta)
    depthSquared = (right - Math.abs(shift)) * (right + Math.abs(shift))
  }
  if (depthSquared <= tolerance ** 2) return null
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
export function sideProjection(points: Point[], datum: QuadDatum, side: QuadSide): {
  near:Point; far:Point; foot:Point; offset:number; depth:number
} {
  const atFront=datum==='front', left=side==='left'
  const [a,b]=atFront?[points[3],points[2]]:[points[0],points[1]]
  const nearPoint=left?a:b, far=points[atFront?(left?0:1):(left?3:2)]
  const length=segmentLength(a,b), ux=(b.x-a.x)/length, uy=(b.y-a.y)/length
  const dx=far.x-nearPoint.x,dy=far.y-nearPoint.y
  const offset=dx*ux+dy*uy
  return {
    near:nearPoint,far,foot:{x:far.x-offset*ux,y:far.y-offset*uy},
    offset,depth:Math.abs(ux*dy-uy*dx),
  }
}
function perpendicularDepth(length: number|null, shift: number) {
  if(length===null)return null
  const depthSquared=(length-Math.abs(shift))*(length+Math.abs(shift))
  return depthSquared>tolerance**2?Math.sqrt(depthSquared):null
}

// A run plus two perpendicular depths fixes all four corners once both side offsets are known.
function fromDatum(lengths:(number|null)[], start:number, shifts:[number,number], depths:[number|null,number|null], useCommonDepth:boolean) {
  const [run,right,opposite,left]=quadEdges.map((_,i)=>lengths[(start+i)%4])
  const [shiftLeft,shiftRight]=shifts
  let leftHeight=depths[0]??perpendicularDepth(left,shiftLeft)
  let rightHeight=depths[1]??perpendicularDepth(right,shiftRight)
  if(useCommonDepth){
    leftHeight??=rightHeight
    rightHeight??=leftHeight
  }
  if(leftHeight===null||rightHeight===null)return null
  let width=run
  if(width===null&&opposite!==null){
    const projected=perpendicularDepth(opposite,leftHeight-rightHeight)
    if(projected!==null)width=projected-shiftRight+shiftLeft
  }
  if(width===null||width<=tolerance)return null
  return fromCyclicOrder([{x:0,y:0},{x:width,y:0},{x:width+shiftRight,y:rightHeight},{x:shiftLeft,y:leftHeight}],start)
}
function actualRelations(points:Point[],lengths:(number|null)[]):Relations|null {
  const vectors=points.map((a,i)=>{
    const b=points[(i+1)%4], length=segmentLength(a,b)
    return {x:(b.x-a.x)/length,y:(b.y-a.y)/length,length}
  })
  if(vectors.some((v,i)=>{
    const next=vectors[(i+1)%4]
    return !Number.isFinite(v.length)||v.length<=tolerance||v.x*next.y-v.y*next.x<=tolerance||
      lengths[i]!==null&&!near(lengths[i]!,v.length)
  }))return null
  return {
    parallel:parallelPairs.map((_,i)=>near(vectors[i].x*vectors[i+2].y,vectors[i].y*vectors[i+2].x)),
    square:quadCorners.map((_,i)=>near(vectors[(i+3)%4].x*vectors[i].x+vectors[(i+3)%4].y*vectors[i].y,0)),
  }
}
function relationSources(shape:Shape,datum:QuadEdge,relations:Relations):QuadRelations {
  const parallel:QuadRelations['parallel']={},square:QuadRelations['square']={}
  for(const [i,key] of parallelPairs.entries()){
    const preference=shape.quadrilateral?.parallel?.[key]
    if(relations.parallel[i]&&preference!==false)parallel[key]=preference?'explicit':'template'
  }
  for(const [i,key] of quadCorners.entries()){
    const preference=shape.quadrilateral?.square?.[key]
    if(relations.square[i]&&preference!==false)square[key]=preference?'explicit':'template'
  }
  const projections=shape.quadrilateral?.[shape.basis]?.projections
  if(projections)for(const side of quadSides){
    const offset=projections[side]?.offset
    if(offset&&value(offset)===0){
      const corner=projectionCorner(projections.datum,side)
      if(square[corner]!=='explicit')square[corner]='derived'
    }
  }
  return {datum,parallel,square}
}
function projectionCorner(datum:QuadDatum,side:QuadSide) {
  if(datum==='front')return side==='left'?'frontLeft':'frontRight'
  return side==='left'?'backLeft':'backRight'
}
function projectReadings(shape:Shape):{datum:QuadDatum;sides:Record<QuadSide,Projection>;invalid:boolean}|null {
  const projection=shape.quadrilateral?.[shape.basis]?.projections
  if(!projection)return null
  const sides:Record<QuadSide,Projection>={left:{offset:null,depth:null},right:{offset:null,depth:null}}
  let invalid=false
  for(const side of quadSides){
    const p=projection[side]
    if(!p)continue
    const offset=p.offset?.input.trim()?value(p.offset):null
    const depth=p.depth?.input.trim()?value(p.depth):null
    if((p.offset?.input.trim()&&offset===null)||(p.depth?.input.trim()&&(depth===null||depth<=0)))invalid=true
    sides[side]={offset:offset===null?null:offset*(p.direction==='left'?-1:1),depth}
  }
  return {datum:projection.datum,sides,invalid}
}
export function solveQuadrilateral(shape: Shape): QuadSolution {
  const lengths=quadEdges.map(edge=>measuredQuadLength(shape,edge))
  const explicitAnchor=shape.quadrilateral?.anchor
  const datum=explicitAnchor??'front'
  const [back,right,front,left]=lengths
  const square=quadCorners.map(key=>shape.quadrilateral?.square?.[key])
  const parallel=parallelPairs.map(key=>shape.quadrilateral?.parallel?.[key])
  const fixedRelations=relationSources(shape,datum,{parallel:parallel.map(p=>p===true),square:square.map(p=>p===true)})
  const incomplete=(message:string,relations=fixedRelations):QuadSolution=>({points:null,status:'incomplete',message,relations})
  const conflict=(message:string):QuadSolution=>({points:null,status:'conflict',message,relations:fixedRelations})
  const invalid=quadEdges.find((edge,i)=>quadReading(shape,edge)?.input.trim()&&lengths[i]===null)
  if(invalid)return conflict(edgeLabels[invalid]+' needs a valid positive measurement.')
  const allSquare={parallel:[true,true],square:[true,true,true,true]}
  if(!needsQuadRelationships(shape)){
    const w=back??front,h=right??left
    const relations=relationSources(shape,datum,allSquare)
    if(w===null||h===null)return incomplete('Provisional · measure a length and a depth.',relations)
    return {points:anchorFrame(rectangle(w,h),datum,!!explicitAnchor),status:'template',message:'Rectangle template relationships',relations}
  }

  const projection=projectReadings(shape)
  if(projection?.invalid)return conflict('Enter a valid offset or positive perpendicular depth.')
  const complete=lengths.every(n=>n!==null)
  if(complete&&Math.max(...lengths)*2>=lengths.reduce((sum,n)=>sum+n,0)-tolerance)
    return conflict('The longest reading is too long for the four edges to close.')
  const impliedParallel=parallel.map(p=>p===true)
  for(const [i,corner] of square.entries())if(corner===true&&square[(i+1)%4]===true)impliedParallel[(i+1)%2]=true
  if(impliedParallel.every(Boolean)&&[0,1].some(i=>lengths[i]!==null&&lengths[i+2]!==null&&!near(lengths[i]!,lengths[i+2]!)))
    return conflict('The required parallel pairs require equal opposite lengths.')
  if(projection)for(const side of quadSides){
    const {offset,depth}=projection.sides[side], length=side==='left'?left:right
    if(offset!==null&&square[quadCorners.indexOf(projectionCorner(projection.datum,side))]===true&&!near(offset,0))
      return conflict('A measured offset disagrees with the fixed square corner.')
    if(length!==null&&(offset!==null&&Math.abs(offset)>=length-tolerance ||
      depth!==null&&(depth>length+tolerance||offset!==null&&!near(Math.hypot(depth,offset),length))))
      return conflict('A perpendicular depth or offset disagrees with the measured side length.')
  }

  const candidates:(Point[]|null)[]=[]
  const w=back??front,h=right??left
  if(w!==null&&h!==null&&parallel.every(p=>p!==false)&&square.some(p=>p!==false))candidates.push(rectangle(w,h))
  for(const start of [0,1]){
    if(parallel[start]===false)continue
    candidates.push(trapezoid(lengths,square.map(()=>false),start))
    for(const corner of [(start+1)%4,start])if(square[corner]!==false)
      candidates.push(trapezoid(lengths,square.map((_,i)=>i===corner),start))
  }
  for(const start of [0,1,2,3]){
    const inputs=projection?.datum===quadEdges[start]?projection.sides:null
    const first=inputs?.[start===2?'right':'left'],second=inputs?.[start===2?'left':'right']
    if((first?.offset??null)===null&&square[start]===false||(second?.offset??null)===null&&square[(start+1)%4]===false)continue
    const sign=start===2?-1:1
    candidates.push(fromDatum(lengths,start,[sign*(first?.offset??0),sign*(second?.offset??0)],
      [first?.depth??null,second?.depth??null],parallel[start%2]!==false))
  }
  if(complete)for(const [corner,preference] of square.entries()){
    if(preference!==false)candidates.push(fromSquareCorner(lengths,corner))
  }

  const scored:{points:Point[];relations:Relations;score:number}[]=[]
  let disagree=false
  for(const points of candidates){
    if(!points)continue
    const relations=actualRelations(points,lengths)
    if(!relations)continue
    const compatible=parallel.every((p,i)=>p!==true||relations.parallel[i])&&square.every((p,i)=>p!==true||relations.square[i])
    if(!compatible){disagree=true;continue}
    if(projection&&!quadSides.every(side=>{
      const reading=projection.sides[side],actual=sideProjection(points,projection.datum,side)
      return (reading.offset===null||near(reading.offset,actual.offset))&&(reading.depth===null||near(reading.depth,actual.depth))
    })){disagree=true;continue}
    const framed=anchorFrame(points,datum,!!explicitAnchor)
    if(scored.some(c=>c.points.every((p,i)=>near(p.x,framed[i].x)&&near(p.y,framed[i].y))))continue
    const fronts=relations.square.filter((v,i)=>v&&square[i]!==false&&[quadEdges.indexOf(datum),(quadEdges.indexOf(datum)+1)%4].includes(i)).length
    const score=relations.parallel.filter((v,i)=>v&&parallel[i]!==false).length+
      relations.square.filter((v,i)=>v&&square[i]!==false).length+fronts/5
    scored.push({points:framed,relations,score})
  }
  scored.sort((a,b)=>b.score-a.score)
  if(scored.length>1&&near(scored[0].score,scored[1].score))
    return incomplete('Provisional · more than one outline fits. Fix a corner or measure an offset.')
  const best=scored[0]
  if(!best){
    if(disagree&&(complete||projection&&right!==null&&left!==null&&w!==null))return conflict('The readings disagree with the recorded relationships.')
    return incomplete('Provisional · more measurements or relationships are needed to locate the corners.')
  }
  return {points:best.points,status:'constrained',message:'Solved using the recorded readings and compatible relationships',
    relations:relationSources(shape,datum,best.relations)}
}
