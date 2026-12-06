'use client'
import { useId } from 'react'
import { value, type Quantity } from '../core/model'
import { numeric, type Unit } from '../core/units'
import { MeasurementInput } from './MeasurementKeypad'
import { parseFieldMeasurement } from '../core/worksheet'

type Props = { label: string; quantity: Quantity; unit: Unit; allowance?: boolean; expression?: boolean; onChange: (q: Quantity) => void; onEnd: () => void; id?: string; autoFocus?: boolean }
export default function QuantityField({ label, quantity: q, unit, allowance, expression, onChange, onEnd, id, autoFocus }: Props) {
  const generated = useId(), fieldId = id ?? generated
  const mm = value(q), activeUnit = expression || (mm === null && q.input.trim()) ? q.unit : unit
  const input = expression || q.unit === activeUnit ? q.input : mm === null ? '' : numeric(mm, activeUnit)
  const valid = expression ? parseFieldMeasurement(q).total !== null : mm !== null
  const change = (text: string) => onChange({ input: text, unit: activeUnit, origin: allowance ? 'allowance' : q.origin === 'assumed' ? 'assumed' : 'measured', status: 'unconfirmed' })
  return <div className="sm-field">
    <label htmlFor={fieldId}>{label}</label>
    <div className="sm-input-line">
      <MeasurementInput label={label} id={fieldId} data-quantity={label} unit={activeUnit} expression={expression}
        autoFocus={autoFocus} value={input} placeholder="Unknown" aria-invalid={!!q.input.trim() && !valid}
        onChange={change} onEnd={onEnd}/>
      <span>{activeUnit === 'in' ? 'inch' : 'mm'}</span>
    </div>
    {q.input.trim() && !valid ? <p className="sm-error-text">Use a positive number or fraction{expression ? '; + separates readings' : ''}.</p> : null}
    <details className="sm-quantity-details"><summary>{q.origin === 'assumed' ? 'Estimate' : q.status === 'verify' ? 'Needs Check' : 'Details'}</summary>
      <p>{({measured:'Measured',assumed:'Estimate',default:'Project default',allowance:'Manual allowance'})[q.origin]} · {({confirmed:'Field checked',unconfirmed:'Not field checked',verify:'Needs Check'})[q.status]} — field status, not manufacturing approval.</p>
      <div className="sm-actions">
        {!allowance ? <button type="button" onClick={() => { onChange({...q,origin:q.origin==='assumed'?'measured':'assumed',status:'unconfirmed'});onEnd() }}>{q.origin==='assumed'?'Use measured':'Mark estimate'}</button> : null}
        <button type="button" onClick={() => { onChange({...q,status:'verify'});onEnd() }}>Needs Check</button>
        <button type="button" onClick={() => { onChange({...q,status:'confirmed'});onEnd() }}>Field checked</button>
        <button type="button" onClick={() => { change('');onEnd() }}>Set unknown</button>
      </div>
    </details>
  </div>
}
