'use client'

import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import type { Unit } from '../core/units'
import { insertFraction } from './touch'

type MeasurementKey = { label: string; text: string; fraction?: boolean } | { label: string; action: 'delete' | 'done' }
type Target = {
  id: string
  element: HTMLInputElement
  label: string
  unit: Unit
  expression?: boolean
  press: (key: MeasurementKey) => void
}

const TargetContext = createContext<Target | null>(null)
const ActionsContext = createContext<{
  activate: (target: Target) => void
  update: (target: Target) => void
  deactivate: (element: HTMLInputElement) => void
} | null>(null)
const MAX_INPUT = 80
const rows: MeasurementKey[][] = [
  [{label:'7',text:'7'}, {label:'8',text:'8'}, {label:'9',text:'9'}, {label:'Backspace',action:'delete'}],
  [{label:'4',text:'4'}, {label:'5',text:'5'}, {label:'6',text:'6'}, {label:'Space',text:' '}],
  [{label:'1',text:'1'}, {label:'2',text:'2'}, {label:'3',text:'3'}, {label:'Done',action:'done'}],
  [{label:'.',text:'.'}, {label:'0',text:'0'}, {label:'/',text:'/'}],
]
const shortcuts = ['1/16', '1/8', '1/4', '3/8', '1/2', '5/8', '3/4', '7/8']

export function MeasurementInputProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<Target | null>(null)
  const deactivate = useCallback((element: HTMLInputElement) => {
    setTarget(current => current?.element === element ? null : current)
  }, [])
  const update = useCallback((target: Target) => {
    setTarget(current => current?.element === target.element ? target : current)
  }, [])
  const actions = useMemo(() => ({ activate: setTarget, deactivate, update }), [deactivate, update])

  useEffect(() => {
    if (!target) return
    const closeForText = (event: FocusEvent) => {
      const element = event.target
      if (element instanceof HTMLElement &&
        (element.matches('input:not([data-measurement-input]), textarea') || element.isContentEditable)) {
        deactivate(target.element)
      }
    }
    document.addEventListener('focusin', closeForText)
    return () => document.removeEventListener('focusin', closeForText)
  }, [target, deactivate])

  return <ActionsContext.Provider value={actions}>
    <TargetContext.Provider value={target}>{children}</TargetContext.Provider>
  </ActionsContext.Provider>
}

type Props = Omit<ComponentPropsWithoutRef<'input'>, 'value' | 'type' | 'onChange' | 'onBlur' | 'onFocus' | 'onKeyDown'> & {
  label: string
  targetLabel?: string
  unit: Unit
  value: string
  expression?: boolean
  onChange: (text: string) => void
  onEnd: () => void
  onDone?: () => void
  onActivate?: () => void
}

export function MeasurementInput({ label, targetLabel = label, unit, value, expression, onChange, onEnd, onDone, onActivate, autoFocus, ...props }: Props) {
  const { activate, deactivate, update } = useContext(ActionsContext)!
  const activeTarget = useContext(TargetContext)
  const targetId = useId()
  const metadata = useRef({ label: targetLabel, unit, expression })
  const elementRef = useRef<HTMLInputElement>(null)
  const caretRef = useRef<number | null>(null)
  const handlers = useRef({ onChange, onEnd, onDone })
  const refocus = useRef(false)

  useLayoutEffect(() => {
    handlers.current = { onChange, onEnd, onDone }
    if (caretRef.current !== null) {
      elementRef.current?.setSelectionRange(caretRef.current, caretRef.current)
      caretRef.current = null
    }
  })

  const attach = useCallback((element: HTMLInputElement | null) => {
    if (!element) return
    elementRef.current = element
    return () => {
      elementRef.current = null
      deactivate(element)
    }
  }, [deactivate])

  const finish = useCallback((element: HTMLInputElement) => {
    deactivate(element)
    if (document.activeElement === element) element.blur()
    else handlers.current.onEnd()
    handlers.current.onDone?.()
  }, [deactivate])

  const press = useCallback((key: MeasurementKey) => {
    const element = elementRef.current
    if (!element?.isConnected) return
    if ('action' in key && key.action === 'done') {
      finish(element)
      return
    }
    const text = element.value
    const start = element.selectionStart ?? text.length
    const end = element.selectionEnd ?? start
    const deletionStart = start === end ? Math.max(0, start - 1) : start
    const next = 'action' in key
      ? { text: text.slice(0, deletionStart) + text.slice(end), caret: deletionStart }
      : key.fraction ? insertFraction(text, start, end, key.text)
      : { text: text.slice(0, start) + key.text + text.slice(end), caret: start + key.text.length }
    if (next.text.length > MAX_INPUT) return

    refocus.current = true
    element.focus({ preventScroll: true })
    refocus.current = false
    if (next.text === text) {
      element.setSelectionRange(next.caret, next.caret)
      return
    }
    caretRef.current = next.caret
    handlers.current.onChange(next.text)
  }, [finish])

  // Keep the label and units current even when a datum selector takes focus.
  useLayoutEffect(() => {
    metadata.current = { label: targetLabel, unit, expression }
    const element = elementRef.current
    if (element) update({ id: targetId, element, ...metadata.current, press })
  }, [update, targetId, targetLabel, unit, expression, press])

  useLayoutEffect(() => {
    const element = elementRef.current
    if (!autoFocus || !element) return
    activate({ id: targetId, element, ...metadata.current, press })
    // Let a canvas tap finish its native focus handling before focusing the new field.
    const frame = requestAnimationFrame(() => element.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(frame)
  }, [activate, autoFocus, press, targetId])

  return <input {...props} ref={attach} type="text" inputMode="none" data-measurement-input="" data-measurement-active={activeTarget?.id === targetId}
    aria-label={label} value={value} autoComplete="off" spellCheck={false} maxLength={MAX_INPUT}
    onFocus={event => {
      if (refocus.current) return
      event.currentTarget.select()
      activate({ id: targetId, element: event.currentTarget, label: targetLabel, unit, expression, press })
      onActivate?.()
    }}
    onClick={event => {
      // A pointer can click an already-focused field after dismissal.
      activate({ id: targetId, element: event.currentTarget, label: targetLabel, unit, expression, press })
    }}
    onChange={event => onChange(event.target.value)}
    onBlur={onEnd}
    onKeyDown={event => {
      if (event.nativeEvent.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return
      event.preventDefault()
      event.stopPropagation()
      finish(event.currentTarget)
    }}/>
}

export function MeasurementKeypad() {
  const target = useContext(TargetContext)
  const field = target?.element
  useLayoutEffect(() => {
    const context = field?.closest<HTMLElement>('.sm-measurement-context')
    if (!field || !context) return
    const bounds = context.getBoundingClientRect()
    const input = field.getBoundingClientRect()
    if (input.bottom > bounds.bottom - 5) context.scrollTop += input.bottom - bounds.bottom + 5
    else if (input.top < bounds.top + 5) context.scrollTop -= bounds.top - input.top + 5
  }, [field])

  if (!target) return null

  const keyButton = (key: MeasurementKey) => {
    const kind = 'action' in key ? key.action : key.text === ' ' ? 'space' : undefined
    return <button type="button" key={key.label} data-key={kind} aria-label={kind === 'delete' ? key.label : undefined}
      onPointerDown={event => event.preventDefault()}
      onTouchEnd={event => {
        // A touch immediately after a canvas drag may have no synthesized click.
        event.preventDefault()
        const touch = event.changedTouches[0]
        if (touch && event.touches.length === 0 &&
          event.currentTarget.contains(document.elementFromPoint(touch.clientX, touch.clientY))) {
          target.press(key)
        }
      }}
      onClick={() => target.press(key)}>
      {kind === 'delete' ? <span aria-hidden="true">⌫</span> : key.label}
    </button>
  }

  return <section className="sm-measurement-keypad" aria-label="Measurement keypad">
    <div className="sm-keypad-heading">
      <span aria-live="polite">{target.label}</span>
      {target.expression ? keyButton({label:'+ Reading',text:' + '}) : null}
      <span className="sm-keypad-unit">{target.unit === 'in' ? 'inch' : 'mm'}</span>
    </div>
    <div className="sm-keypad-body">
      <div className="sm-keypad-digits">{rows.flat().map(keyButton)}</div>
      {target.unit === 'in' ? <div className="sm-keypad-fractions" aria-label="Fraction shortcuts" role="group">
        {shortcuts.map(text => keyButton({label:text,text,fraction:true}))}
      </div> : null}
    </div>
  </section>
}
