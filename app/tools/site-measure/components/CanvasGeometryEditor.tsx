'use client'

import { useState } from 'react'
import { MeasurementInput } from './MeasurementKeypad'
import { calculate } from '../core/geometry'
import {
  editSideProjection, quadOffsetDatum, quantity, setQuadRelationship, value,
  type Project, type QuadCorner, type QuadEdge, type QuadRelationship, type QuadSide, type Shape,
} from '../core/model'
import { numeric } from '../core/units'

export type GeometryTarget = `corner:${QuadCorner}` | `parallel:${QuadEdge}` | `datum:${QuadEdge}` | `offset:${QuadSide}`
export const cornerNames:Record<QuadCorner,string> = {
  backLeft:'Back left',backRight:'Back right',frontRight:'Front right',frontLeft:'Front left',
}
export const quadNames:Record<QuadEdge,string> = {back:'Back',front:'Front',left:'Left',right:'Right'}
const opposite:Record<QuadEdge,QuadEdge>={back:'front',front:'back',left:'right',right:'left'}
type Common = {shape:Shape;onChange:(recipe:(shape:Shape)=>void,group?:string)=>void;onEnd:()=>void}
const readableSource={template:'Template',explicit:'Fixed',derived:'Measured offset'} as const

function RelationActions({shape,relationship,label,onChange,onEnd}: Common&{relationship:QuadRelationship;label:string}) {
  const solved=calculate(shape).quadrilateral?.relations
  const source=relationship.kind==='parallel'?solved?.parallel[relationship.key]:solved?.square[relationship.key]
  const pref=relationship.kind==='parallel'?shape.quadrilateral?.parallel?.[relationship.key]:shape.quadrilateral?.square?.[relationship.key]
  const change=(enabled:boolean|undefined)=>{onChange(s=>setQuadRelationship(s,relationship,enabled)); onEnd()}
  const short=relationship.kind==='parallel'?'parallel':'90°'
  return <div className="sm-relation-choice">
    <div><strong>{label}</strong><span>{pref===true?'Fixed':source?readableSource[source]:pref===false?'Template released':'Open'}</span></div>
    <div className="sm-quad-actions">
      {pref===true?<button type="button" onClick={()=>change(false)}>Remove fixed {short}</button>:
        <button type="button" onClick={()=>change(true)}>Fix {short}</button>}
      {pref===false?<button type="button" onClick={()=>change(undefined)}>Use template</button>:
        source==='template'?<button type="button" onClick={()=>change(false)}>Release template</button>:null}
    </div>
  </div>
}
function ParallelActions({shape,edge,onChange,onEnd}:Common&{edge:QuadEdge}) {
  return <RelationActions shape={shape} relationship={{kind:'parallel',key:edge==='front'||edge==='back'?'backFront':'leftRight'}}
    label={quadNames[edge]+' ∥ '+quadNames[opposite[edge]]} onChange={onChange} onEnd={onEnd}/>
}
function DatumAction({shape,edge,onChange,onEnd}:Common&{edge:QuadEdge}) {
  const fixed=shape.quadrilateral?.anchor===edge
  return <button type="button" className="sm-quad-datum-control" aria-pressed={(shape.quadrilateral?.anchor??'front')===edge} onClick={()=>{
    onChange(s=>{s.quadrilateral??={};s.quadrilateral.anchor=fixed?undefined:edge});onEnd()
  }}>{fixed?'Use Front template datum':'Use '+quadNames[edge]+' as datum'}</button>
}
export function EdgeGeometryActions({shape,edge,onChange,onEnd}:Common&{edge:QuadEdge}) {
  return <details className="sm-edge-relations">
    <summary>Edge relations</summary>
    <ParallelActions shape={shape} edge={edge} onChange={onChange} onEnd={onEnd}/>
    <DatumAction shape={shape} edge={edge} onChange={onChange} onEnd={onEnd}/>
  </details>
}
function OffsetMeasurements({shape,side,project,onChange,onEnd}:Common&{side:QuadSide;project:Project}) {
  const p=shape.quadrilateral?.[shape.basis]?.projections?.[side],unit=project.unit,datum=quadOffsetDatum(shape)
  const [pendingDirection,setPendingDirection]=useState<QuadSide>(p?.direction??side)
  const direction=p?.direction??pendingDirection
  const input=(key:'offset'|'depth',label:string)=>{
    const reading=p?.[key],mm=reading?value(reading):null
    const text=reading?(reading.unit===unit||mm===null?reading.input:numeric(mm,unit)):''
    return <label className="sm-offset-field"><span>{label}</span>
      <MeasurementInput label={label} targetLabel={quadNames[side]+' · '+label} unit={unit} value={text} placeholder="?"
        aria-invalid={!!text.trim()&&(mm===null||key==='depth'&&mm<=0)}
        onChange={value=>onChange(s=>editSideProjection(s,side,r=>{r[key]=quantity(value,unit);r.direction=direction}),shape.id+side+key)}
        onEnd={onEnd}/>
    </label>
  }
  return <div className="sm-offset-readings" data-measurement-readings>
    <div className="sm-offset-direction" role="group" aria-label="Far endpoint direction">
      {(['left','right'] as const).map(next=><button key={next} type="button" aria-pressed={direction===next} onClick={()=>{
        setPendingDirection(next)
        if(p){onChange(s=>editSideProjection(s,side,r=>{r.direction=next}));onEnd()}
      }}>{next==='left'?'← Left':'Right →'}</button>)}
    </div>
    {input('offset','Endpoint offset')}
    {input('depth','Perpendicular depth')}
    <p>From {quadNames[datum]}. The side dimension is its measured edge length.</p>
  </div>
}
export function CanvasGeometryEditor({shape,target,project,onChange,onEnd,onClose}:Common&{
  target:GeometryTarget;project:Project;onClose:()=>void
}) {
  const [kind,key]=target.split(':')
  const corner=kind==='corner'?key as QuadCorner:null
  const side:QuadSide=corner?corner.endsWith('Left')?'left':'right':key as QuadSide
  const [showOffset,setShowOffset]=useState(kind==='offset')
  const edge=key as QuadEdge
  const title=corner?cornerNames[corner]+' corner':kind==='offset'?quadNames[side]+' side offset':quadNames[edge]+' '+kind
  const status=calculate(shape).quadrilateral
  return <section className="sm-direct-editor sm-canvas-relations" aria-label={title+' editor'}>
    <header><div><strong>{title}</strong><span>{shape.name}</span></div>
      <button type="button" aria-label="Close geometry editor" onClick={()=>{onEnd();onClose()}}>×</button></header>
    {corner?<RelationActions shape={shape} relationship={{kind:'square',key:corner}} label="Perpendicular" onChange={onChange} onEnd={onEnd}/>:null}
    {kind==='parallel'?<ParallelActions shape={shape} edge={edge} onChange={onChange} onEnd={onEnd}/>:null}
    {kind==='datum'?<DatumAction shape={shape} edge={edge} onChange={onChange} onEnd={onEnd}/>:null}
    {corner?<button type="button" aria-expanded={showOffset} onClick={()=>setShowOffset(v=>!v)}>{quadNames[side]} side offset</button>:null}
    {showOffset?<OffsetMeasurements shape={shape} side={side} project={project} onChange={onChange} onEnd={onEnd}/>:null}
    {status?.status==='conflict'||status?.status==='incomplete'?<p className="sm-geometry-feedback" data-status={status.status}>{status.message}</p>:null}
  </section>
}
