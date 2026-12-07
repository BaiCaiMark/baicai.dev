'use client'
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { referenceGeometry, area as polygonArea, type Bounds, type Point } from '../core/geometry'
import { sinkPin } from './sink-pin'
import { MeasurementKeypad } from './MeasurementKeypad'
import { CanvasGeometryMarkers } from './CanvasGeometryMarkers'
import type { GeometryTarget } from './CanvasGeometryEditor'
import { sinkChainPoints, sinkDimensions, sinkDimensionText } from '../core/sink-dimensions'
import { placeDimensionLabels } from './dimension-label'
import { canvasNoteLines, noteCardHeight, NOTE_WIDTH } from '../core/canvas-notes'
import { wallPath, WALL_MAX_POINTS } from '../core/wall-sketch'
import { edgeOrder, treatmentOf, value, type Area, type Edge, type CanvasNote, type WallSketch } from '../core/model'
import { projectCanvasItems } from '../core/project-canvas'
import { canvasReading, edgeNames, edgeLength } from '../core/worksheet'
import { nearestEdge, type ScreenEdge } from './touch'
import { formatLength, type Unit } from '../core/units'

export type EdgeSelection = { partId: string; edge: Edge }
type Props = { allowanceHighlight?:Edge|null; area: Area; areas: Area[]; wallSketches: WallSketch[]; wallDraft: Point[] | null; wallEditor?: ReactNode; onWallStroke:(points:Point[])=>void; onSelectWall:(id:string)=>void; selectedWallId?:string|null; canvasNotes: CanvasNote[]; notePlacement?: boolean; selectedCanvasNoteId?: string | null; noteEditor?: ReactNode; onPickNoteTarget: (point: Point) => void; onCancelNotePlacement: () => void; onSelectCanvasNote: (id: string) => void; onMoveCanvasNote: (id: string, point: Point) => void; fitRequest?: number; roomFocus?: {id:string} | null; selected: string | null; selectedEdge: EdgeSelection | null; selectedReference?: string | null; selectedGeometry?: GeometryTarget | null; editor?: ReactNode; nameEditor?: ReactNode; paintToolbar?: ReactNode; paintTreatment?: string | null; directMode?: boolean; unit: Unit; snapEnabled?: boolean; orthoEnabled?: boolean; moving: string | null; toolbar: ReactNode; onSelect: (id: string) => void; onEdge: (selection: EdgeSelection) => void; onDimension?: (selection: EdgeSelection) => void; onGeometry?: (partId:string,target:GeometryTarget) => void; onRename?: (id:string) => void; onReference?: (partId: string, refId: string) => void; onPlace: (id: string, position: Point) => void }
const path = (points: Point[]) => points.map((p,i)=>(i?'L':'M')+p.x+','+p.y).join(' ')+' Z'
export default function MeasureCanvas({ allowanceHighlight, area, areas, wallSketches, wallDraft, wallEditor, onWallStroke, onSelectWall, selectedWallId=null, canvasNotes, notePlacement = false, selectedCanvasNoteId = null, noteEditor, onPickNoteTarget, onCancelNotePlacement, onSelectCanvasNote, onMoveCanvasNote, fitRequest=0, roomFocus, selected, selectedEdge, selectedReference, selectedGeometry, editor, nameEditor, paintToolbar, paintTreatment, directMode, unit, moving, toolbar, snapEnabled = true, orthoEnabled = false, onSelect, onEdge, onDimension, onGeometry, onRename, onReference, onPlace }: Props) {
  const svg = useRef<SVGSVGElement>(null), shell = useRef<HTMLDivElement>(null)
  const renamePanel = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Map<number,Point>())
  const gesture = useRef<{center:Point;distance:number;box:Bounds;scale:number;anchor:Point} | null>(null)
  const start = useRef<{x:number;y:number;wallId:string|null;noteId:string|null;notePosition:Point|null;partId:string|null;edge:Edge|null;dimension:boolean;nameTap:boolean;geometry:GeometryTarget|null;refId:string|null;position:Point|null;handle:boolean} | null>(null)
  const moved = useRef(false)
  const wallStroke=useRef<{pointerId:number;points:Point[];lastScreen:Point}|null>(null)
  const [wallPreview,setWallPreview]=useState<Point[]>([])
  const [manual,setManual]=useState<Bounds|null>(null),[ratio,setRatio]=useState(1.8)
  const [canvasSize,setCanvasSize]=useState({width:1000,height:600})
  const manualView=useRef(false)
  const resumeAutoFit=useRef(false)
  const [drag,setDrag]=useState<{id:string;position:Point}|null>(null)
  const [noteDrag,setNoteDrag]=useState<{id:string;position:Point}|null>(null)
  const liveNoteDrag=useRef<{id:string;position:Point}|null>(null)
  const lastBlankTap = useRef<{time:number;point:Point}|null>(null)
  const layout=useMemo(()=>projectCanvasItems(areas),[areas])
  useLayoutEffect(()=>{
    if(!selectedEdge&&!selectedReference&&!selectedGeometry&&resumeAutoFit.current){
      resumeAutoFit.current=false
      setManual(null)
    }
  },[selectedEdge,selectedReference,selectedGeometry])
  const labels=useMemo(()=>placeDimensionLabels(layout,!!directMode,unit),[layout,directMode,unit])
  const fitted=useMemo(()=>{
    if(!layout.length&&!canvasNotes.length&&!wallSketches.length)return{x:0,y:0,width:1100,height:650}
    const extents=[
      ...layout.map(p=>({x:p.x,y:p.y,right:p.x+p.width,bottom:p.y+p.height})),
      ...layout.flatMap(p=>edgeOrder(p.shape).map(edge=>{
        const l=labels.get(p.shape.id+':'+edge)!,vertical=Math.abs(l.angle)===90
        const w=vertical?l.height:l.width,h=vertical?l.width:l.height
        const x=p.x+l.center.x,y=p.y+l.center.y
        return{x:x-w/2,y:y-h/2,right:x+w/2,bottom:y+h/2}
      })),
      ...canvasNotes.map(n=>({x:Math.min(n.x,n.targetX),y:Math.min(n.y,n.targetY),right:Math.max(n.x+NOTE_WIDTH,n.targetX),bottom:Math.max(n.y+noteCardHeight(n.text),n.targetY)})),
      ...wallSketches.flatMap(w=>w.points.map(p=>({x:p.x,y:p.y,right:p.x,bottom:p.y})))
    ]
    const x=Math.min(...extents.map(p=>p.x))-120,y=Math.min(...extents.map(p=>p.y))-150
    return{x,y,width:Math.max(...extents.map(p=>p.right+120))-x,height:Math.max(...extents.map(p=>p.bottom+110))-y}
  },[layout,labels,canvasNotes,wallSketches])
  const fit=useMemo(()=>{
    const box={...fitted}
    if(box.width/box.height<ratio){const w=box.height*ratio;box.x-=(w-box.width)/2;box.width=w}
    else{const h=box.width/ratio;box.y-=(h-box.height)/2;box.height=h}
    return box
  },[fitted,ratio])
  const box=manual??fit,liveBox=useRef(box),liveDrag=useRef(drag),liveFitted=useRef(fitted)
  const firstRoom=useRef(area.id),initialFocused=useRef(false),previousFit=useRef(fitRequest),previousRoomFocus=useRef(roomFocus)
  const roomBox=useCallback((id:string):Bounds|null=>{
    const items=layout.filter(item=>item.areaId===id)
    if(!items.length)return null
    const x=Math.min(...items.map(p=>p.x))-120,y=Math.min(...items.map(p=>p.y))-150
    const b={x,y,width:Math.max(...items.map(p=>p.x+p.width+120))-x,height:Math.max(...items.map(p=>p.y+p.height+110))-y}
    if(b.width/b.height<ratio){const w=b.height*ratio;b.x-=(w-b.width)/2;b.width=w}
    else{const h=b.width/ratio;b.y-=(h-b.height)/2;b.height=h}
    return b
  },[layout,ratio])
  useLayoutEffect(()=>{
    if(initialFocused.current)return
    const b=roomBox(firstRoom.current)
    if(!b)return
    const singleRoom=layout.every(item=>item.areaId===firstRoom.current)&&!canvasNotes.length&&!wallSketches.length
    const frame=requestAnimationFrame(()=>{initialFocused.current=true;if(!singleRoom){liveBox.current=b;setManual(b)}})
    return()=>cancelAnimationFrame(frame)
  },[roomBox,layout,canvasNotes.length,wallSketches.length])
  useLayoutEffect(()=>{
    if(!roomFocus||roomFocus===previousRoomFocus.current)return
    const b=roomBox(roomFocus.id)
    if(!b)return
    const frame=requestAnimationFrame(()=>{previousRoomFocus.current=roomFocus;liveBox.current=b;setManual(b)})
    return()=>cancelAnimationFrame(frame)
  },[roomFocus,roomBox])
  useLayoutEffect(()=>{
    if(previousFit.current===fitRequest)return
    const frame=requestAnimationFrame(()=>{previousFit.current=fitRequest;liveBox.current=fit;setManual(null)})
    return()=>cancelAnimationFrame(frame)
  },[fitRequest,fit])
  const screenScale=Math.max(box.width/Math.max(1,canvasSize.width),box.height/Math.max(1,canvasSize.height))
  useLayoutEffect(()=>{liveBox.current=box;liveDrag.current=drag;liveFitted.current=fitted;manualView.current=manual!==null},[box,drag,fitted,manual])
  useLayoutEffect(()=>{
    const node=svg.current;if(!node)return
    let previous={width:0,height:0}
    const measure=()=>{
      const rect=node.getBoundingClientRect(),next={width:rect.width,height:rect.height}
      if(next.width<=0||next.height<=0)return
      if(previous.width&&previous.height&&manualView.current&&(next.width!==previous.width||next.height!==previous.height)){
        // Refit the drawing when a dock opens from Auto Fit, without carrying the old viewport's empty margins.
        // A manually panned or zoomed view keeps its scale.
        const b=resumeAutoFit.current?liveFitted.current:liveBox.current
        const scale=resumeAutoFit.current
          ? Math.max(b.width/next.width,b.height/next.height)
          : Math.max(b.width/previous.width,b.height/previous.height)
        const width=next.width*scale,height=next.height*scale
        const resized={x:b.x+(b.width-width)/2,y:b.y+(b.height-height)/2,width,height}
        liveBox.current=resized;setManual(resized)
      }
      previous=next;setRatio(next.width/Math.max(1,next.height));setCanvasSize(next)
    }
    measure();const observer=new ResizeObserver(measure);observer.observe(node)
    return()=>observer.disconnect()
  },[])
  const hasEditor=!!editor
  const isRenaming=!!nameEditor
  useLayoutEffect(()=>{
    const node=shell.current,viewport=window.visualViewport
    if((!hasEditor && !isRenaming) || !node || !viewport)return
    const fitSystemKeyboard=()=>{
      node.style.setProperty('--sm-system-keyboard',Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop)+'px')
      const field=document.activeElement
      if(field instanceof HTMLElement&&field.matches('textarea, input:not([data-measurement-input])')&&node.contains(field)){
        field.scrollIntoView({block:'nearest'})
      }
    }
    viewport.addEventListener('resize',fitSystemKeyboard)
    return()=>{
      viewport.removeEventListener('resize',fitSystemKeyboard)
      node.style.removeProperty('--sm-system-keyboard')
    }
  },[hasEditor,isRenaming])
  useLayoutEffect(()=>{
    const panel=renamePanel.current
    const input=panel?.querySelector('input')
    if(!isRenaming||!panel||!input)return
    const frame=requestAnimationFrame(()=>{
      input.focus({preventScroll:true})
      input.select()
    })
    return()=>cancelAnimationFrame(frame)
  },[isRenaming,selected])

  useLayoutEffect(()=>{
    const panel=renamePanel.current,node=svg.current
    if(!isRenaming||!panel||!node)return
    const title=[...node.querySelectorAll('[data-part-title]')].find(el=>el.closest('[data-shape]')?.getAttribute('data-shape')===selected)
    if(!title)return
    const stage=node.getBoundingClientRect(), name=title.getBoundingClientRect()
    const left=Math.max(8,Math.min(stage.width-panel.offsetWidth-8,name.left-stage.left))
    const top=Math.max(62,Math.min(stage.height-panel.offsetHeight-8,name.top-stage.top))
    panel.style.left=left+'px'
    panel.style.top=top+'px'
  },[isRenaming,selected,box,canvasSize.width,canvasSize.height])

  const selectedPartId=selectedEdge?.partId, selectedEdgeName=selectedEdge?.edge
  useLayoutEffect(()=>{
    const node=svg.current
    if(!hasEditor||!node)return
    const matrix=node.getScreenCTM()
    if(!matrix)return
    const target=selectedReference
      ? Array.from(node.querySelectorAll('[data-sink-ref]')).find(el=>el.getAttribute('data-sink-ref')===selectedReference)
      : node.querySelector('[data-active-dimension="true"]')
    if(!target)return
    const bounds=node.getBoundingClientRect(),reading=target.getBoundingClientRect()
    const x=reading.left+reading.width*.5,y=reading.top+reading.height*.5
    const left=bounds.left+18,right=bounds.right-18,top=bounds.top+64,bottom=bounds.bottom-18
    if(right<=left||bottom<=top)return
    const dx=x-Math.max(left,Math.min(right,x)),dy=y-Math.max(top,Math.min(bottom,y))
    if(Math.abs(dx)<1&&Math.abs(dy)<1)return
    const current=liveBox.current,next={...current,x:current.x+dx/matrix.a,y:current.y+dy/matrix.d}
    liveBox.current=next;setManual(next)
  },[hasEditor,selectedPartId,selectedEdgeName,selectedReference,canvasSize.width,canvasSize.height])
  const holdMeasurementView=()=>{
    if(!manualView.current)resumeAutoFit.current=true
    setManual(liveBox.current)
  }
  const center=()=>{
    const ps=[...pointers.current.values()]
    return{center:{x:ps.reduce((s,p)=>s+p.x,0)/ps.length,y:ps.reduce((s,p)=>s+p.y,0)/ps.length},distance:ps.length>1?Math.hypot(ps[0].x-ps[1].x,ps[0].y-ps[1].y):0}
  }
  const reset=()=>{
    const matrix=svg.current?.getScreenCTM()
    if(!pointers.current.size){gesture.current=null;return}
    const current=center(),anchor=matrix?new DOMPoint(current.center.x,current.center.y).matrixTransform(matrix.inverse()):{x:liveBox.current.x,y:liveBox.current.y}
    gesture.current={...current,box:liveBox.current,scale:matrix?1/matrix.a:1,anchor}
  }
  const down=(e:PointerEvent<SVGSVGElement>)=>{
    if(e.pointerType==='mouse'&&e.button!==0)return
    e.currentTarget.setPointerCapture(e.pointerId);pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY})
    if(wallDraft!==null&&pointers.current.size===1){
      const matrix=svg.current?.getScreenCTM()
      if(matrix){
        const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse())
        const startPoint={x:p.x,y:p.y}
        wallStroke.current={pointerId:e.pointerId,points:[startPoint],lastScreen:{x:e.clientX,y:e.clientY}}
        setWallPreview([startPoint])
      }
      start.current=null;moved.current=false;reset();return
    }
    if(pointers.current.size===1){
      const target=e.target as Element, wallId=notePlacement?null:((target.closest('[data-wall-sketch]')?.getAttribute('data-wall-sketch')??target.closest('[data-wall-overlay]')?.getAttribute('data-wall-overlay')??null)), noteId=notePlacement?null:(target.closest('[data-canvas-note]')?.getAttribute('data-canvas-note')??null)
      const note=canvasNotes.find(n=>n.id===noteId)
      const handle=!!target.closest('[data-move-handle]')
      const refId=target.closest('[data-sink-ref]')?.getAttribute('data-sink-ref')??target.closest('[data-chain-ref]')?.getAttribute('data-chain-ref')??null
      let partId=noteId||wallId||notePlacement?null:(target.closest('[data-shape]')?.getAttribute('data-shape')??null)
      const dimension=!notePlacement&&!noteId&&!!directMode&&!!target.closest('[data-dimension]')
      const geometry=(!notePlacement&&!noteId&&directMode?
        target.closest('[data-quad-target]')?.getAttribute('data-quad-target'):null) as GeometryTarget|null
      const nameTap=!notePlacement&&!noteId&&!!directMode&&!!target.closest('[data-part-title]')
      let edge=target.closest('[data-dimension]')?.closest('[data-edge]')?.getAttribute('data-edge') as Edge|null
      if(!edge&&target.closest('.sm-direct-edge-name,.sm-direct-note-pin'))edge=target.closest('[data-edge]')?.getAttribute('data-edge') as Edge|null
      if(!notePlacement&&!noteId&&!wallId&&!handle&&!dimension&&!edge&&!refId&&!nameTap&&!geometry){
        const candidates:ScreenEdge[]=[]
        // Resolve all nearby edges in screen space, independent of transparent stroke paint order.
        e.currentTarget.querySelectorAll<SVGLineElement>('.sm-edge-hit').forEach(line=>{
          const m=line.getScreenCTM();if(!m)return
          const a=new DOMPoint(line.x1.baseVal.value,line.y1.baseVal.value).matrixTransform(m)
          const b=new DOMPoint(line.x2.baseVal.value,line.y2.baseVal.value).matrixTransform(m)
          candidates.push({partId:line.closest('[data-shape]')!.getAttribute('data-shape')!,edge:line.closest('[data-edge]')!.getAttribute('data-edge') as Edge,a,b})
        })
        const hit=nearestEdge({x:e.clientX,y:e.clientY},candidates)
        if(hit){partId=hit.partId;edge=hit.edge}
      }
      const item=layout.find(p=>p.shape.id===partId)
      if(partId)lastBlankTap.current=null
      start.current={x:e.clientX,y:e.clientY,wallId,noteId,notePosition:note&&!!target.closest('.sm-canvas-note-card')?{x:note.x,y:note.y}:null,partId,edge,dimension,nameTap,geometry,refId,position:item?{x:item.x,y:item.y}:null,handle};moved.current=false
    }else{moved.current=true;start.current=null;lastBlankTap.current=null;liveDrag.current=null;setDrag(null);liveNoteDrag.current=null;setNoteDrag(null);wallStroke.current=null;setWallPreview([])}
    reset()
  }
  const move=(e:PointerEvent<SVGSVGElement>)=>{
    if(!pointers.current.has(e.pointerId)||!gesture.current)return
    pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY})
    if(wallDraft!==null&&pointers.current.size===1&&wallStroke.current?.pointerId===e.pointerId){
      const stroke=wallStroke.current
      if(Math.hypot(e.clientX-stroke.lastScreen.x,e.clientY-stroke.lastScreen.y)>8&&stroke.points.length<WALL_MAX_POINTS){
        const matrix=svg.current?.getScreenCTM()
        if(matrix){
          const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse())
          stroke.points.push({x:p.x,y:p.y})
          stroke.lastScreen={x:e.clientX,y:e.clientY}
          setWallPreview([...stroke.points])
        }
      }
      return
    }
    const base=gesture.current,now=center()
    if(start.current&&Math.hypot(e.clientX-start.current.x,e.clientY-start.current.y)>7)moved.current=true
    if(!moved.current)return
    resumeAutoFit.current=false
    const dx=(now.center.x-base.center.x)*base.scale,dy=(now.center.y-base.center.y)*base.scale
    if(pointers.current.size===1&&start.current?.noteId&&start.current.notePosition&&!notePlacement){
      const next={id:start.current.noteId,position:{x:Math.max(-10000,Math.min(10000,start.current.notePosition.x+dx)),y:Math.max(-10000,Math.min(10000,start.current.notePosition.y+dy))}}
      liveNoteDrag.current=next;setNoteDrag(next);setManual(base.box);return
    }
    if(pointers.current.size===1&&start.current?.partId&&!start.current.nameTap&&!start.current.geometry&&!(directMode&&start.current.edge)){
      // A selected part can be dragged directly from its interior. Edge taps keep measurement priority.
      if(start.current.refId||(!start.current.handle&&moving!==start.current.partId&&selected!==start.current.partId)||!start.current.position)return
      let moveX=dx,moveY=dy
      if((orthoEnabled||e.shiftKey)&&!start.current.handle){
        if(Math.abs(e.clientX-start.current.x)>=Math.abs(e.clientY-start.current.y))moveY=0
        else moveX=0
      }
      let position={x:start.current.position.x+moveX,y:start.current.position.y+moveY}
      if(snapEnabled){
        const current=layout.find(p=>p.shape.id===start.current!.partId)
        if(current){
          const threshold=10*base.scale
          const nearest=(raw:number,source:number[],targets:number[])=>{
            let nearest=raw,distance=threshold
            for(const s of source)for(const t of targets){const offset=t-s,delta=Math.abs(offset);if(delta<distance){distance=delta;nearest=raw+offset}}
            return nearest
          }
          const others=layout.filter(p=>p.shape.id!==current.shape.id)
          if(others.length){
            if(!(orthoEnabled||e.shiftKey)||moveX!==0){
              const xs=others.flatMap(p=>[p.x,p.x+p.width,p.x+p.width/2])
              position.x=nearest(position.x,[position.x,position.x+current.width,position.x+current.width/2],xs)
            }
            if(!(orthoEnabled||e.shiftKey)||moveY!==0){
              const ys=others.flatMap(p=>[p.y,p.y+p.height,p.y+p.height/2])
              position.y=nearest(position.y,[position.y,position.y+current.height,position.y+current.height/2],ys)
            }
          }
        }
      }
      position={x:Math.max(-10000,Math.min(10000,position.x)),y:Math.max(-10000,Math.min(10000,position.y))}
      setManual(base.box) // Freeze the view while moving; Fit All is explicit.
      const next={id:start.current.partId,position};liveDrag.current=next;setDrag(next);return
    }
    const factor=base.distance&&now.distance?Math.min(10,Math.max(.1,base.distance/now.distance)):1
    const ax=base.anchor.x,ay=base.anchor.y
    const next={x:ax-(ax-base.box.x)*factor-dx*factor,y:ay-(ay-base.box.y)*factor-dy*factor,width:base.box.width*factor,height:base.box.height*factor}
    liveBox.current=next;setManual(next)
  }
  const up=(e:PointerEvent<SVGSVGElement>)=>{
    if(wallDraft!==null&&wallStroke.current?.pointerId===e.pointerId){
      const stroke=wallStroke.current
      const canCommit=e.type==='pointerup'&&pointers.current.size===1
      wallStroke.current=null;setWallPreview([])
      pointers.current.delete(e.pointerId)
      if(canCommit)onWallStroke(stroke.points)
      reset();return
    }
    pointers.current.delete(e.pointerId)
    if(e.type==='pointercancel'||e.type==='lostpointercapture'){start.current=null;liveDrag.current=null;setDrag(null);liveNoteDrag.current=null;setNoteDrag(null);moved.current=true}
    else if(!pointers.current.size){
      if(liveNoteDrag.current){onMoveCanvasNote(liveNoteDrag.current.id,liveNoteDrag.current.position);liveNoteDrag.current=null;setNoteDrag(null)}
      else if(liveDrag.current){onPlace(liveDrag.current.id,liveDrag.current.position);liveDrag.current=null;setDrag(null)}
      else if(!moved.current&&notePlacement){
        const matrix=svg.current?.getScreenCTM()
        if(matrix){const anchor=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());onPickNoteTarget({x:Math.max(-10000,Math.min(10000,anchor.x)),y:Math.max(-10000,Math.min(10000,anchor.y))})}
      }
      else if(!moved.current&&start.current?.noteId){onSelectCanvasNote(start.current.noteId)}
      else if(!moved.current&&start.current?.wallId){onSelectWall(start.current.wallId)}
      else if(!moved.current&&start.current?.partId){
        if(start.current.dimension||start.current.refId||start.current.geometry||(directMode&&start.current.edge))holdMeasurementView()
        else setManual(liveBox.current)
        if(start.current.handle||moving===start.current.partId){/* Move mode owns the whole selected Part, including edges. */}
        else if(start.current.nameTap)onRename?.(start.current.partId)
        else if(start.current.geometry)onGeometry?.(start.current.partId,start.current.geometry)
        else if(start.current.refId)onReference?.(start.current.partId,start.current.refId)
        else if(start.current.edge&&start.current.dimension)onDimension?.({partId:start.current.partId,edge:start.current.edge})
        else if(start.current.edge)onEdge({partId:start.current.partId,edge:start.current.edge})
        else onSelect(start.current.partId)
      }
      else if(!moved.current&&start.current&&!start.current.partId){
        // Only a stationary double-tap on empty canvas recenters the entire drawing.
        // Shape, edge, dimension and two-finger gestures never trigger Fit All.
        const now=e.timeStamp,previous=lastBlankTap.current
        const point={x:e.clientX,y:e.clientY}
        if(previous&&now-previous.time<340&&Math.hypot(point.x-previous.point.x,point.y-previous.point.y)<30){
          manualView.current=false;setManual(null);lastBlankTap.current=null
        }else lastBlankTap.current={time:now,point}
      }else lastBlankTap.current=null
      start.current=null
    }
    reset()
  }
  return <div className="sm-canvas-shell" ref={shell} data-moving={!!moving} data-direct={!!directMode} data-painting={!!paintTreatment} data-note-placement={notePlacement} data-wall-drawing={wallDraft!==null}>
    {toolbar?<div className="sm-canvas-commandbar">{toolbar}</div>:null}
    <div className="sm-canvas-body">
    <div className="sm-canvas-stage">
    <svg ref={svg} className="sm-canvas" aria-label={'Project measurement canvas · active room '+area.name} role="group" viewBox={box.x+' '+box.y+' '+box.width+' '+box.height} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={e=>{if(pointers.current.has(e.pointerId))up(e)}}>
      {wallSketches.map(w=><g key={w.id} data-wall-sketch={w.id} className="sm-wall-sketch" data-selected={w.id===selectedWallId}>
        {/* Hit area stays behind Parts so edge/dimension taps take priority. */}
        <path className="sm-wall-hit" d={wallPath(w.points)} role="button" tabIndex={0} aria-label={'Select schematic wall '+w.name}
          onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();onSelectWall(w.id)}}}/>
      </g>)}
      {wallDraft!==null?<g className="sm-wall-preview" pointerEvents="none">
        {wallDraft.length>0?<path d={wallPath([...wallDraft,...wallPreview])}/>:null}
        {wallDraft.length===0&&wallPreview.length>0?<path d={wallPath(wallPreview)}/>:null}
        {wallDraft.length>0?<circle cx={wallDraft[wallDraft.length-1].x} cy={wallDraft[wallDraft.length-1].y} r="6"/>:null}
      </g>:null}
      {layout.map(item=>{
        const {shape,points,local,geometry:g}=item,position=drag?.id===shape.id?drag.position:{x:item.x,y:item.y}
        const sign=polygonArea(points)>0?1:-1
        return <g key={shape.id} data-shape={shape.id} data-geometry-status={g.quadrilateral?.status} data-room={item.areaId} transform={'translate('+position.x+' '+position.y+')'}>
          <g data-part-title={directMode?'true':undefined} role={directMode?'button':undefined} tabIndex={directMode?0:undefined}
            aria-label={directMode?'Rename part '+shape.name:undefined}
            onKeyDown={e=>{if(directMode&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.stopPropagation();onRename?.(shape.id)}}}>
            {directMode?<rect className="sm-part-name-hit" x="-4" y={-102-Math.max(26,44*screenScale)}
              width={Math.max(44*screenScale,Math.min(36,shape.name.length)*9+14)} height={Math.max(26,44*screenScale)}/>:null}
            <text x="0" y={directMode?"-110":"-78"} className="sm-part-title">{shape.name.length>36?shape.name.slice(0,35)+'…':shape.name}</text>
          </g>
          <text x="0" y={directMode?"-86":"-57"} className="sm-part-caption">{(areas.length>1?item.areaName+' · ':'')+(directMode?(g.top?'Finished':g.quadrilateral?.status==='conflict'?'Geometry conflict':g.quadrilateral?.status==='incomplete'?'Provisional geometry':'Finished · incomplete'):(item.guide?'Incomplete · template not to scale':shape.basis==='cabinet'?'Cabinet + overhangs':'Finished measurements'))}{!directMode&&(shape.notes||shape.fieldRecords.length)?' · notes / checks in Edit':''}</text>
          <path className={item.guide?'sm-template-guide':'sm-top'} data-selected={selected===shape.id} d={path(points)} role="button" tabIndex={0} aria-label={'Part '+shape.name} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(shape.id)}}}/>
          {shape.basis==='cabinet'&&g.base?<path className="sm-cabinet" d={path(g.base.map(local))}/>:null}
          {item.guide&&!directMode?<text x={item.width/2} y={item.height/2} className="sm-guide-watermark" textAnchor="middle">MEASURE EDGES</text>:null}
          {edgeOrder(shape).map((edge,i)=>{
            const a=points[i],b=points[(i+1)%points.length],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy),nx=sign*dy/len,ny=-sign*dx/len
            const offset=29,la={x:a.x+nx*offset,y:a.y+ny*offset},lb={x:b.x+nx*offset,y:b.y+ny*offset},mid={x:(la.x+lb.x)/2,y:(la.y+lb.y)/2}
            const active=selectedEdge?.partId===shape.id&&(allowanceHighlight??selectedEdge.edge)===edge
            const label=labels.get(shape.id+':'+edge)!
            const {formula,center:labelCenter}=label
            const legacy=directMode?null:edgeLength(shape,edge,shape.basis==='cabinet')
            const reading=directMode?canvasReading(shape,edge,unit,g):{text:legacy===null?'?':formatLength(legacy,unit),source:'finished'}
            const radians=label.angle*Math.PI/180
            const noteSide=nx*(-Math.sin(radians))+ny*Math.cos(radians)>=0?1:-1
            const hitWidth=Math.max(label.width,44*screenScale)
            // Grow outward, leaving the physical edge available for fabrication actions.
            const hitExtra=Math.max(0,44*screenScale-label.height)
            const hitY=-label.height/2-(noteSide<0?hitExtra:0)
            return <g key={edge} data-edge={edge} role="button" tabIndex={0} aria-label={shape.name+' '+edgeNames[edge]} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();if(directMode)holdMeasurementView();else setManual(liveBox.current);onEdge({partId:shape.id,edge})}}} className="sm-edge" data-selected={active} data-treatment={treatmentOf(shape,edge)??"unset"}>
              <line className="sm-edge-selection-halo" x1={a.x} y1={a.y} x2={b.x} y2={b.y}/>
              <line className="sm-edge-highlight" x1={a.x} y1={a.y} x2={b.x} y2={b.y}/>
              <line className="sm-dimension-line" x1={la.x} y1={la.y} x2={lb.x} y2={lb.y}/>
              {[{p:a,q:la},{p:b,q:lb}].map((p,j)=><line key={j} className="sm-dimension-line" x1={p.p.x} y1={p.p.y} x2={p.q.x+nx*5} y2={p.q.y+ny*5}/>)}
              <line className="sm-edge-hit" x1={a.x} y1={a.y} x2={b.x} y2={b.y}/>
              {label.leader?<line className="sm-dimension-leader" x1={mid.x} y1={mid.y} x2={labelCenter.x} y2={labelCenter.y}/>:null}
              <g className="sm-dimension-label" data-active-dimension={selectedEdge?.partId===shape.id&&selectedEdge.edge===edge} data-dimension-label="true" data-label-angle={label.angle} data-short-edge={label.lift>0}
                transform={'translate('+labelCenter.x+' '+labelCenter.y+') rotate('+label.angle+')'}>
                <rect className="sm-label-bg" x={-label.width/2} y={-label.height/2} width={label.width} height={label.height} rx="4"/>
                <rect data-dimension="true" className="sm-dimension-hit" x={-hitWidth/2} y={hitY} width={hitWidth} height={label.height+hitExtra}
                  role={directMode?'button':undefined} tabIndex={directMode?0:undefined} aria-label={directMode?'Edit finished dimension '+shape.name+' '+edge:undefined}
                  onKeyDown={e=>{if(directMode&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.stopPropagation();holdMeasurementView();onDimension?.({partId:shape.id,edge})}}}/>
                {formula?<text className="sm-edge-formula" x="0" y="-5" textAnchor="middle">{formula}</text>:null}
                <text className="sm-edge-value" data-reading-source={reading.source} x="0" y={formula?10:5} textAnchor="middle">{reading.text}</text>
                {shape.fieldRecords.filter(r=>r.kind==='note'&&r.edge===edge&&r.text.trim()).slice(0,1).map(r=><text key={r.id} className="sm-direct-note-pin" textAnchor="middle" x="0" y={noteSide*(label.height/2+31)}>{r.kind==='note'?'✎ '+r.text.slice(0,24)+(r.text.length>24?'…':''):''}</text>)}
              </g>
            </g>
          })}
          {directMode&&selected===shape.id&&shape.template==='rectangle'&&!paintToolbar&&!notePlacement&&wallDraft===null?
            <CanvasGeometryMarkers shape={shape} geometry={g} points={points} local={local} scale={screenScale} unit={unit}
              onSelect={target=>{holdMeasurementView();onGeometry?.(shape.id,target)}}/>:null}
          {g.top?shape.references.map(ref=>{
            const rg=referenceGeometry(ref,shape,g)
            return <g key={ref.id} className="sm-reference">
              {rg.lines.map((l,i)=>{const a=local(l.a),b=local(l.b);return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y}/>})}
              {rg.point?<circle cx={local(rg.point).x} cy={local(rg.point).y} r="5"/>:null}
              {rg.lines[0]&&(!directMode||ref.kind!=='sink')?<text x={local(rg.lines[0].a).x+8} y={local(rg.lines[0].a).y+24}>{ref.kind==='sink'?'Sink Center':'Cooktop'}{value(ref.y)===null?' · Y unknown':value(ref.x)===null?' · X unknown':''}</text>:null}
            </g>
          }):null}
          {shape.references.filter(ref=>ref.kind==='sink').map((ref,index,sinks)=>{
            const chain=sinkChainPoints(ref,shape,g,(index+1)/(sinks.length+1))?.map(local)
            if(!chain)return null
            const readings=sinkDimensions(shape,ref,unit,g)
            return <g className="sm-sink-chain" data-active-reference={selectedReference===ref.id} data-chain-ref={ref.id} key={'chain-'+ref.id}>
              {(['left','right'] as const).map((side,i)=>{
                const a=chain[i],b=chain[i+1],mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2}
                const angle=a.x===b.x?-90:0
                return <g key={side} data-measured={side===ref.fromX}>
                  <line x1={a.x} y1={a.y} x2={b.x} y2={b.y}/>
                  {[a,b].map((p,j)=><path key={j} d={'M '+(p.x-3)+' '+(p.y+4)+' l 6 -8'}/>)}
                  <g transform={'translate('+mid.x+' '+mid.y+') rotate('+angle+')'}>
                    <text y="-5">{'S'+(index+1)+' '+side+' · '+(ref.basis==='cabinet'?'Cab':'Fin')+' '+sinkDimensionText(ref.basis==='cabinet'?readings[side].cabinet:readings[side].finished,unit)+(ref.fromX===side?' measured':'')}</text>
                    {ref.basis==='cabinet'?<text y="13">Fin {sinkDimensionText(readings[side].finished,unit)}</text>:null}
                  </g>
                </g>
              })}
            </g>
          })}
          {shape.references.map(ref=>{
            const rg=g.top?referenceGeometry(ref,shape,g):null
            const point=rg?.point?local(rg.point):ref.kind==='sink'?sinkPin(ref,shape,g,local,item.width,item.height):{x:item.width*.5,y:item.height*.5}
            const positioned=ref.kind==='sink'?value(ref.x)!==null:!!rg?.point
            const sinkNumber=shape.references.filter(r=>r.kind==='sink').findIndex(r=>r.id===ref.id)+1
            return <g key={'pin-'+ref.id} className="sm-direct-sink-pin" data-active-reference={selectedReference===ref.id} data-sink-ref={ref.id} data-x-only={ref.kind==='sink'&&value(ref.y)===null} transform={'translate('+point.x+' '+point.y+')'} role="button" tabIndex={0}
              aria-label={'Edit '+(ref.kind==='sink'?'Sink Center':'Cooktop')+' location'} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();holdMeasurementView();onReference?.(shape.id,ref.id)}}}>
              <title>{ref.fromX+' '+ref.basis+' · '+formatLength(value(ref.x),unit)}</title>
              <rect x="-38" y="-18" width="76" height="36" rx="8" fillOpacity={g.top&&ref.kind==='sink'?0:1} style={g.top&&ref.kind==='sink'?{stroke:'none'}:undefined}/>
              {g.top&&ref.kind==='sink'&&sinkChainPoints(ref,shape,g,.5)?null:<text textAnchor="middle" y="5">{ref.kind==='sink'?'S'+sinkNumber+' '+ref.fromX+' '+(ref.basis==='cabinet'?'Cab':'Fin')+' '+(positioned?formatLength(value(ref.x),unit):'?'):'Cooktop'}{ref.kind==='sink'?'':positioned?'':' ?'}</text>}
            </g>
          })}
          {selected===shape.id&&!directMode?<g data-move-handle="true" className="sm-move-handle" role="button" tabIndex={0} aria-label={'Drag '+shape.name} transform={'translate('+(item.width+30*screenScale)+' '+(-55*screenScale)+') scale('+screenScale+')'} onKeyDown={e=>{
            const direction=({ArrowLeft:{x:-1,y:0},ArrowRight:{x:1,y:0},ArrowUp:{x:0,y:-1},ArrowDown:{x:0,y:1}} as Record<string,Point>)[e.key]
            if(direction){e.preventDefault();setManual(liveBox.current);const step=(e.shiftKey?40:10)*screenScale;onPlace(shape.id,{x:Math.max(-10000,Math.min(10000,item.x+direction.x*step)),y:Math.max(-10000,Math.min(10000,item.y+direction.y*step))})}
          }}><title>Drag to move · arrow keys also work</title><rect x="-22" y="-22" width="44" height="44" rx="10"/><path d="M-12 0H12M0-12V12M-12 0l4-4M-12 0l4 4M12 0l-4-4M12 0l-4 4M0-12l-4 4M0-12l4 4M0 12l-4-4M0 12l4-4"/></g>:null}
        </g>
      })}
      {/* Schematic walls appear above the countertop fill, without stealing dimension taps. */}
      {wallSketches.map(w=><g key={'wall-visual-'+w.id} className="sm-wall-visual" data-selected={w.id===selectedWallId} data-wall-overlay={w.id}>
        <path className="sm-wall-path" d={wallPath(w.points)}/>
        <path className="sm-wall-hit sm-wall-hit-top" d={wallPath(w.points)}/>
        <text x={w.points[0].x+8} y={w.points[0].y-12} className="sm-wall-caption">{w.name} · schematic</text>
      </g>)}
      {canvasNotes.map(note=>{
        const here=noteDrag?.id===note.id?noteDrag.position:{x:note.x,y:note.y}
        const lines=canvasNoteLines(note.text)
        const height=noteCardHeight(note.text)
        return <g key={note.id} data-canvas-note={note.id} className="sm-canvas-note" data-selected={note.id===selectedCanvasNoteId}>
          <line className="sm-canvas-note-leader" x1={note.targetX} y1={note.targetY} x2={here.x+10} y2={here.y+height/2}/>
          <line className="sm-canvas-note-leader-hit" data-note-leader-hit="true" x1={note.targetX} y1={note.targetY} x2={here.x+10} y2={here.y+height/2}
            role="button" tabIndex={0} aria-label={'Edit note from leader '+note.text.slice(0,45)}
            onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();onSelectCanvasNote(note.id)}}}/>
          <circle className="sm-canvas-note-target" cx={note.targetX} cy={note.targetY} r="7"/>
          <g className="sm-canvas-note-card" transform={'translate('+here.x+' '+here.y+')'} role="button" tabIndex={0} aria-label={'Edit canvas note '+note.text.slice(0,45)}
            onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();onSelectCanvasNote(note.id)}}}>
            <rect width={NOTE_WIDTH} height={height} rx="9"/>
            <text x="12" y="17" className="sm-canvas-note-heading">FIELD NOTE · schematic</text>
            <text className="sm-canvas-note-text" x="12" y="39">
              {lines.map((line,i)=><tspan key={i} x="12" dy={i===0?0:19}>{line}</tspan>)}
            </text>
          </g>
        </g>
      })}
    </svg>
    {nameEditor?<div ref={renamePanel} className="sm-canvas-rename">{nameEditor}</div>:null}
    {!layout.length&&!canvasNotes.length&&!wallSketches.length&&!notePlacement&&wallDraft===null?<div className="sm-empty"><h2>Add the first part</h2><p>Choose Rectangle or L-shape, then tap the edge you measured.</p></div>:null}
    <p className="sm-canvas-hint">{moving?'Move selected part · tap Done moving to measure edges':'Tap edge to measure · tap part then drag inside it to move · blank space pans · two fingers zoom'}</p>
    </div>
    {editor?<div className="sm-measurement-dock">
      <div className="sm-measurement-context">{editor}</div>
      <MeasurementKeypad/>
    </div>:null}
    </div>
    {paintToolbar}
    {wallEditor?<div className="sm-wall-editor-slot">{wallEditor}</div>:null}
    {notePlacement?<div className="sm-note-placement" role="status">Tap the drawing to point your note here · <button type="button" onClick={onCancelNotePlacement}>Cancel</button></div>:null}
    {noteEditor?<div className="sm-note-editor-slot">{noteEditor}</div>:null}
  </div>
}
