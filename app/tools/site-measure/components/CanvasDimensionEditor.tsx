'use client'
import { MeasurementInput } from './MeasurementKeypad'
import { calculate } from '../core/geometry'
import { needsQuadRelationships } from '../core/quadrilateral'
import { edgeControl, edgeNames, finishedEdgeReading, displayedDimensionTerms, derivedQuadReading } from '../core/worksheet'
import { numeric, formatLength } from '../core/units'
import { isQuadEdge, originLabels, quadReading, quantity, setEdgeOpen, setQuadReading, value, type Edge, type Param, type Project, type Quantity, type Shape } from '../core/model'

type Props = {
  project: Project; shape: Shape; edge: Edge
  onChange: (fn:(s:Shape)=>void,group?:string)=>void
  onEnd:()=>void; onClose:()=>void; onHighlight:(edge:Edge|null)=>void
}
const sideLabel:Record<Edge,string>={back:'Back',right:'Right',front:'Front',left:'Left',innerX:'Inside',innerY:'Inside'}
function inputText(q:Quantity,unit:Project['unit']) {
  const n=value(q)
  return q.unit===unit || n===null ? q.input : numeric(n,unit)
}
export default function CanvasDimensionEditor({project,shape,edge,onChange,onEnd,onClose,onHighlight}:Props) {
  const control=edgeControl(shape,edge)
  const terms=displayedDimensionTerms(shape,edge)
  const geometry=calculate(shape)
  const current=finishedEdgeReading(shape,edge,geometry)
  const quad = shape.template==='rectangle' && isQuadEdge(edge) ? edge : null
  const useSimpleFormula = !needsQuadRelationships(shape)
  const derived = derivedQuadReading(shape,edge,geometry)
  const unit=project.unit
  const renderInput=(q:Quantity,label:string,update:(text:string)=>void,allowance?:Edge,placeholder="?")=><MeasurementInput
    label={label} targetLabel={allowance ? label : label+' · '+edgeNames[edge]} unit={unit}
    autoFocus={!allowance} value={inputText(q,unit)} placeholder={placeholder}
    aria-invalid={!!q.input.trim() && value(q)===null}
    onChange={update} onEnd={onEnd} onDone={onClose}
    onActivate={()=>onHighlight(allowance??null)}/>
  const field=(param:Param)=>{
    const reading=quad ? quadReading(shape,quad)??quantity('',unit) : shape.dimensions[param]
    const placeholder=derived===null?'?':formatLength(derived,unit).replace(/″$| mm$/,'')
    return renderInput(reading,shape.basis==='cabinet'?'Cabinet size':'Finished size',text=>{
      const q=quantity(text,unit,'measured')
      onChange(s=>{
        if (quad) setQuadReading(s,quad,q)
        else s.dimensions[param]=q
      },shape.id+(quad??param))
    },undefined,placeholder)
  }
  const allowanceField=(key:Edge,label:string)=>{
    const q=shape.allowances[key]
    const set=(text:string)=>onChange(s=>{s.allowances[key]=quantity(text,unit,'allowance')},shape.id+'overhang-'+key)
    if (shape.wallAllowances?.[key]) return <div className="sm-dimension-cell" key={key}>
      <label>{label} · Wall</label>
      <button type="button" onFocus={()=>onHighlight(key)} onClick={()=>{onChange(s=>setEdgeOpen(s,key,true,project));onEnd()}}>Set OPEN</button>
    </div>
    return <div className="sm-dimension-cell" key={key}>
      <label>{label}</label>
      {renderInput(q,label+' overhang',set,key)}
    </div>
  }
  const finish=()=>{onEnd();onClose()}
  return <section className="sm-direct-editor sm-dimension-editor" aria-label={'Edit dimension '+edge}>
    <header><div><strong>{control.label}</strong><span>{shape.name} · {unit==='in'?'inch':'mm'}</span></div>
      <button aria-label="Close dimension editor" onClick={finish}>×</button></header>
    {terms?.parameter && shape.basis==='cabinet' ?
      <div data-measurement-readings>
        <div className="sm-dimension-formula">
          {allowanceField(terms.start,sideLabel[terms.start])}
          <span className="sm-dimension-operator">{useSimpleFormula?"＋":""}</span>
          <div className="sm-dimension-cell sm-dimension-cabinet">
            <label>Cabinet</label>{field(terms.parameter)}
          </div>
          <span className="sm-dimension-operator">{useSimpleFormula?(terms.endSign<0?'−':'＋'):''}</span>
          {allowanceField(terms.end,sideLabel[terms.end])}
        </div>
        <div className="sm-dimension-result"><span>Finished</span>
          <strong>{current===null?'?':formatLength(current,unit)}</strong>
        </div>
      </div>
      :terms?.parameter && shape.basis==='finished' ?
        <div className="sm-dimension-finished"><label>Finished</label>{field(terms.parameter)}</div>
      :<p className="sm-direct-derived">Calculated: {current===null?'?':formatLength(current,unit)}. Edit a controlling dimension instead.</p>}
    {quad?<p className="sm-quad-reading-state">
      {quadReading(shape,quad)?.input.trim()?originLabels[quadReading(shape,quad)!.origin]:derived!==null?'Derived '+formatLength(derived,unit):'Unmeasured'}
      {geometry.quadrilateral?.status==='conflict'?' · '+geometry.quadrilateral.message:
        geometry.quadrilateral?.status==='incomplete'?' · Provisional':null}
    </p>:null}
  </section>
}
