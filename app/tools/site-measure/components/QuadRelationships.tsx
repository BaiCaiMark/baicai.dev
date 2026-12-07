import type { Geometry } from '../core/geometry'
import { originLabels, quadCorners, quadEdges, quadReading, setQuadRelationship, type QuadEdge, type QuadRelationship, type Shape } from '../core/model'
import { formatLength, type Unit } from '../core/units'

const sideNames = {back:'Back',right:'Right',front:'Front',left:'Left'}
type Props = {
  shape: Shape; edge: QuadEdge; geometry: Geometry; derived: number|null; unit: Unit
  onChange: (recipe: (shape: Shape) => void) => void
  onEnd: () => void
}

export function QuadRelationships({shape,edge,geometry,derived,unit,onChange,onEnd}: Props) {
  const i=quadEdges.indexOf(edge), next=(i+1)%4, previous=(i+3)%4
  const pairs: {label:string;relationship:QuadRelationship}[] = [
    {label:'Parallel to '+sideNames[quadEdges[(i+2)%4]],relationship:{kind:'parallel',key:i%2===0?'backFront':'leftRight'}},
    {label:'Square to '+sideNames[quadEdges[previous]],relationship:{kind:'square',key:quadCorners[i]}},
    {label:'Square to '+sideNames[quadEdges[next]],relationship:{kind:'square',key:quadCorners[next]}},
  ]
  const status=geometry.quadrilateral?.status
  const anchor=shape.quadrilateral?.anchor
  const reading=quadReading(shape,edge)
  const source=reading?.input.trim()?originLabels[reading.origin]:derived!==null?'Derived '+formatLength(derived,unit):'Unmeasured'
  const geometryStatus=status==='conflict'?'Conflict':status==='incomplete'?'Incomplete':status==='constrained'?'Constrained':'Rectangle template'
  return <details className="sm-quad-relationships">
    <summary>Geometry <span>{source} · {geometryStatus}</span></summary>
    {geometry.quadrilateral?<p data-geometry-status={status}>{geometry.quadrilateral.message}</p>:null}
    <div className="sm-quad-actions">
      {pairs.map(({label,relationship})=>{
        const isSet=relationship.kind==='parallel'
          ? !!shape.quadrilateral?.parallel?.[relationship.key] : !!shape.quadrilateral?.square?.[relationship.key]
        return <button key={label} type="button" aria-pressed={isSet} onClick={()=>{
          onChange(s=>setQuadRelationship(s,relationship,!isSet)); onEnd()
        }}>{label}</button>
      })}
      <button type="button" aria-pressed={anchor===edge} onClick={()=>{
        onChange(s=>{s.quadrilateral??={};s.quadrilateral.anchor=anchor===edge?undefined:edge}); onEnd()
      }}>Reference edge</button>
    </div>
    <p>{anchor ? 'Reference: '+sideNames[anchor] : 'Template reference: Back'}. Its start and direction anchor the measurement frame.</p>
  </details>
}
