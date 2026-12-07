import { bounds, calculate, transformPoint, type Geometry, type Point } from './geometry'
import { edgeOrder, isQuadEdge, quadReading, value, type Edge, type Param, type Shape } from './model'
import { formatLength, type Unit } from './units'
import { measuredQuadLength, needsQuadRelationships, quadLength, rectangleTemplateLength } from './quadrilateral'

export const edgeNames: Record<Edge, string> = {
  back: 'Back run', right: 'Right end', front: 'Front edge', left: 'Left back run',
  innerX: 'Inside horizontal run', innerY: 'Inside vertical run',
}
export function edgeControl(shape: Shape, edge: Edge): { parameter: Param | null; label: string; relationship?: string } {
  if (shape.template === 'rectangle') return {
    parameter: edge==='back'||edge==='front'?'width':'height', label:edgeNames[edge],
  }
  const controls: Record<Edge, { parameter: Param | null; label: string; relationship?: string }> = {
    back: { parameter: 'width', label: 'Long back run' },
    left: { parameter: 'height', label: 'Left back run' },
    right: { parameter: 'legX', label: 'Right end depth' },
    front: { parameter: 'legY', label: 'Lower end width' },
    innerX: { parameter: null, label: 'Inside horizontal run', relationship: 'Long back run − lower end width, adjusted by edge overhangs.' },
    innerY: { parameter: null, label: 'Inside vertical run', relationship: 'Left back run − right end depth, adjusted by edge overhangs.' },
  }
  return controls[edge]
}
export type DimensionTerms = { parameter: Param | null; start: Edge; end: Edge; endSign: 1 | -1 }
/** A dimension label edits the run and both allowances that determine that run.
 * Edge treatment is a distinct physical edge action, never a dimension input.
 */
export function dimensionTerms(shape: Shape, edge: Edge): DimensionTerms | null {
  if(shape.template==='rectangle'){
    if(edge==='back'||edge==='front')return{parameter:'width',start:'left',end:'right',endSign:1}
    return{parameter:'height',start:'back',end:'front',endSign:1}
  }
  const terms:Partial<Record<Edge,DimensionTerms>>={
    back:{parameter:'width',start:'left',end:'right',endSign:1},
    right:{parameter:'legX',start:'back',end:'innerX',endSign:1},
    left:{parameter:'height',start:'back',end:'front',endSign:1},
    front:{parameter:'legY',start:'left',end:'innerY',endSign:1},
  }
  return terms[edge]??null
}
export function displayedDimensionTerms(shape: Shape, edge: Edge) {
  const terms=dimensionTerms(shape,edge)
  if(!terms)return null
  const horizontal=terms.parameter==='width'||terms.parameter==='legY'
  const direction=transformPoint(horizontal?{x:1,y:0}:{x:0,y:1},shape)
  return direction.x<0||direction.y<0 ? {...terms,start:terms.end,end:terms.start} : terms
}
/** Show a valid, individually resolved Finished run even if the other axis is still unmeasured.
 * A partial reading NEVER makes geometry ready for fabrication or DXF export.
 */
export function finishedEdgeReading(shape: Shape, edge: Edge, geometry=calculate(shape)): number | null {
  if(geometry.top){
    const index=edgeOrder(shape).indexOf(edge)
    const a=geometry.top[index],b=geometry.top[(index+1)%geometry.top.length]
    return Math.hypot(b.x-a.x,b.y-a.y)
  }
  if (shape.template==='rectangle' && isQuadEdge(edge)) {
    if (shape.basis==='finished') return needsQuadRelationships(shape) || geometry.quadrilateral?.status==='conflict' ? null : rectangleTemplateLength(shape,edge)
    if (geometry.quadrilateral?.status==='conflict') return null
    if (needsQuadRelationships(shape)) {
      const settings=shape.quadrilateral
      const left=measuredQuadLength(shape,'left'),right=measuredQuadLength(shape,'right')
      const offset=value(shape.allowances.front)
      // The unshifted side meets the original Back at its measured endpoint.
      // A side or Back overhang would need the still-unknown Back slope.
      const angledBack=(settings?.anchor??'front')==='front'&&settings?.parallel?.backFront!==true&&
        settings?.square?.frontLeft!==false&&settings?.square?.frontRight!==false&&
        !settings?.square?.backLeft&&!settings?.square?.backRight&&!settings?.[shape.basis]?.projections&&
        measuredQuadLength(shape,'front')===null&&measuredQuadLength(shape,'back')===null&&
        left!==null&&right!==null&&Math.abs(left-right)>1e-7&&value(shape.allowances.back)===0
      return angledBack&&offset!==null&&(edge==='left'||edge==='right')&&value(shape.allowances[edge])===0?
        (edge==='left'?left:right)+offset:null
    }
    const terms=dimensionTerms(shape,edge)!
    const n=rectangleTemplateLength(shape,edge), a=value(shape.allowances[terms.start]), b=value(shape.allowances[terms.end])
    return n===null||a===null||b===null?null:n+a+b
  }
  const terms=dimensionTerms(shape,edge)
  if(shape.basis==='finished'){
    if(terms?.parameter){const n=value(shape.dimensions[terms.parameter]);return n!==null&&n>0?n:null}
    if(shape.template==='l'){
      const w=value(shape.dimensions.width),h=value(shape.dimensions.height),a=value(shape.dimensions.legX),b=value(shape.dimensions.legY)
      const n=edge==='innerX'&&w!==null&&b!==null?w-b:edge==='innerY'&&h!==null&&a!==null?h-a:null
      return n!==null&&n>0?n:null
    }
    return null
  }
  const amount=(e:Edge)=>value(shape.allowances[e])
  let result:number|null=null
  if(terms?.parameter){
    const base=value(shape.dimensions[terms.parameter]),start=amount(terms.start),end=amount(terms.end)
    if(base!==null&&base>0&&start!==null&&end!==null)result=base+start+terms.endSign*end
  }else if(shape.template==='l'){
    const w=value(shape.dimensions.width),h=value(shape.dimensions.height),a=value(shape.dimensions.legX),b=value(shape.dimensions.legY)
    if(edge==='innerX'&&w!==null&&b!==null&&amount('right')!==null&&amount('innerY')!==null)
      result=w-b+amount('right')!-amount('innerY')!
    if(edge==='innerY'&&h!==null&&a!==null&&amount('front')!==null&&amount('innerX')!==null)
      result=h-a+amount('front')!-amount('innerX')!
  }
  return result!==null&&Number.isFinite(result)&&result>0?result:null
}
/** Small arithmetic annotation for the primary length/depth labels only.
 * This is a reading of real cabinet + overhang values, not a second geometry model.
 */
export function finishedFormula(shape: Shape, edge: Edge, unit: Unit, geometry=calculate(shape)): string | null {
  if (shape.basis!=='cabinet' || needsQuadRelationships(shape) || (shape.template==='rectangle' && edge!=='back'&&edge!=='right')) return null
  const terms=displayedDimensionTerms(shape,edge)
  if(!terms?.parameter || finishedEdgeReading(shape,edge,geometry)===null) return null
  const base = shape.template==='rectangle' && isQuadEdge(edge) ? rectangleTemplateLength(shape,edge) : value(shape.dimensions[terms.parameter])
  const numbers = [value(shape.allowances[terms.start]), base, value(shape.allowances[terms.end])]
  if (numbers.some(n => n === null)) return null
  const ingredients = numbers.filter((n, i) => i === 1 || n !== 0).map(n => formatLength(n, unit).replace(/″$| mm$/, ''))
  return ingredients.length>1?ingredients.join(' + '):null
}
// For an unresolved cabinet, display the actual raw reading with its basis instead of labelling it Finished.
export function canvasReading(shape: Shape, edge: Edge, unit: Unit, geometry=calculate(shape)): {text:string; source:'finished'|'measured'|'unknown'} {
  const finished = finishedEdgeReading(shape,edge,geometry)
  if (finished!==null) return {text:formatLength(finished,unit),source:'finished'}
  if (shape.template==='rectangle' && isQuadEdge(edge)) {
    const raw=measuredQuadLength(shape,edge)
    if (raw!==null) return {text:(shape.basis==='cabinet'?'Cab ':'')+formatLength(raw,unit),source:'measured'}
  }
  return {text:'?',source:'unknown'}
}
export function derivedQuadReading(shape: Shape, edge: Edge, geometry: Geometry): number | null {
  if (shape.template!=='rectangle' || !isQuadEdge(edge) || quadReading(shape,edge)?.input.trim()) return null
  return geometry.base ? quadLength(geometry.base,edge) :
    needsQuadRelationships(shape) || geometry.quadrilateral?.status==='conflict' ? null : rectangleTemplateLength(shape,edge)
}
export function edgeLength(shape: Shape, edge: Edge, finished = true): number | null {
  const g = calculate(shape), outline = finished ? g.top : g.base
  if (outline) {
    const i = edgeOrder(shape).indexOf(edge)
    if (i < 0) return null
    const a = outline[i], b = outline[(i + 1) % outline.length]
    return Math.hypot(b.x - a.x, b.y - a.y)
  }
  if (!finished || shape.basis === 'finished') {
    if(shape.template==='rectangle' && isQuadEdge(edge)) return measuredQuadLength(shape,edge)
    const key = edgeControl(shape, edge).parameter
    if (key) return value(shape.dimensions[key])
  }
  return null
}
export { parseFieldMeasurement, fieldMeasurementText } from './field'
// Worksheet coordinates are visual positions, never surveyed mm coordinates.
// One fixed display scale for the whole Area; layout is never read by a solver/exporter.
export const WORKSHEET_SCALE = .2
export function worksheetPart(shape: Shape) {
  const display = displayOutline(shape), rotated = display.points.map(p => transformPoint(p, shape)), box = bounds(rotated)
  const local = (p: Point): Point => {
    const t = transformPoint(p, shape)
    return { x: (t.x - box.x) * WORKSHEET_SCALE, y: (t.y - box.y) * WORKSHEET_SCALE }
  }
  return { points: display.points.map(local), geometry: display.geometry, guide: display.guide, width: box.width * WORKSHEET_SCALE, height: box.height * WORKSHEET_SCALE, local }
}
export function worksheetLayout(shapes: Shape[]) {
  const items = shapes.map(shape => ({ shape, ...worksheetPart(shape) }))
  const columns = shapes.length > 1 ? 2 : 1
  const widths = Array.from({ length: columns }, (_, col) => Math.max(0, ...items.filter((_, i) => i % columns === col).map(p => p.width)))
  const heights = Array.from({ length: Math.ceil(items.length / columns) }, (_, row) => Math.max(0, ...items.slice(row * columns, (row + 1) * columns).map(p => p.height)))
  return items.map((item, i) => ({ ...item,
    // Retain Preview 2 saved translations, without mutating or migrating source data.
    x: item.shape.layout?.x ?? 100 + widths.slice(0, i % columns).reduce((n, w) => n + w + 200, 0),
    y: item.shape.layout?.y ?? 110 + heights.slice(0, Math.floor(i / columns)).reduce((n, h) => n + h + 200, 0),
  }))
}
export function displayOutline(shape: Shape): { points: Point[]; guide: boolean; geometry: Geometry } {
  const g = calculate(shape)
  if (g.top) return { points: g.top, guide: false, geometry:g }
  if (g.base) return { points: g.base, guide: true, geometry:g }
  // Deliberately a dashed, watermarked template, never used by an exporter.
  // The scaled guide follows the uploaded DXF's 70 × 22.5 / 40 × 22.5 / 30 × 7 silhouette.
  // It is NOT a measured dimension and must never enter PDF/DXF manufacturing geometry.
  if (shape.profile === 'vanity-step') {
    const inch = 25.4
    return {points: [
      {x:0,y:0},{x:70*inch,y:0},{x:70*inch,y:7*inch},
      {x:40*inch,y:7*inch},{x:40*inch,y:22.5*inch},{x:0,y:22.5*inch},
    ],guide:true,geometry:g}
  }
  return { points: shape.template === 'rectangle'
    ? [{x:0,y:0},{x:1600,y:0},{x:1600,y:900},{x:0,y:900}]
    : [{x:0,y:0},{x:2000,y:0},{x:2000,y:600},{x:700,y:600},{x:700,y:1500},{x:0,y:1500}], guide: true, geometry:g }
}
export function partSize(shape: Shape, unit: Unit): string {
  const top = calculate(shape).top
  return top ? formatLength(bounds(top).width, unit) + ' × ' + formatLength(bounds(top).height, unit) : 'Incomplete measurements'
}
