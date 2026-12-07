import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import DxfParser from 'dxf-parser'
import type { jsPDF } from 'jspdf'
import { newProject, newShape, newReference, parseBackup, quadEdges, quantity, setBasis, setEdgeOpen, setQuadReading, setQuadRelationship, type Shape } from '../../app/tools/site-measure/core/model'
import { bounds, calculate, exportSnapshot, referenceGeometry, type Point } from '../../app/tools/site-measure/core/geometry'
import { quadLength } from '../../app/tools/site-measure/core/quadrilateral'
import { canvasReading, finishedEdgeReading, finishedFormula, WORKSHEET_SCALE } from '../../app/tools/site-measure/core/worksheet'
import { sinkDimensions } from '../../app/tools/site-measure/core/sink-dimensions'
import { projectCanvasItems } from '../../app/tools/site-measure/core/project-canvas'
import { drawPartSheets } from '../../app/tools/site-measure/core/part-sheets'
import { createDxf } from '../../app/tools/site-measure/core/export-dxf'
import { createPdf } from '../../app/tools/site-measure/core/export-pdf'
import { historyReducer, initialHistory } from '../../app/tools/site-measure/core/history'

const inch=25.4
const close=(actual:number,expected:number)=>assert.ok(Math.abs(actual-expected)<1e-6,actual+' ≠ '+expected)
const named=(shape:Shape)=>quadEdges.map(edge=>quadLength(calculate(shape).base!,edge))
const parallel=(shape:Shape)=>setQuadRelationship(shape,{kind:'parallel',key:'backFront'},true)
const rightSquare=(shape:Shape)=>setQuadRelationship(shape,{kind:'square',key:'frontRight'},true)
function vanity() {
  const shape=newShape('rectangle','in')
  shape.name='Vanity 1'
  for(const edge of quadEdges) shape.allowances[edge]=quantity('0','in','allowance')
  setQuadReading(shape,'back',quantity('100'))
  setQuadReading(shape,'front',quantity('100 1/4'))
  setQuadReading(shape,'right',quantity('24'))
  return shape
}
function projectWith(shape:Shape) {
  const project=newProject()
  project.areas[0].name='Bathroom'
  project.areas[0].shapes=[shape]
  return project
}

test('independent Front and Right retain Back and produce an angled left side only when located',()=>{
  const shape=vanity()
  const before=structuredClone(shape)
  assert.equal(calculate(shape).quadrilateral?.status,'incomplete')
  assert.equal(calculate(shape).top,null)
  assert.deepEqual(canvasReading(shape,'front','in'),{text:'Cab 100 1/4″',source:'measured'})
  assert.equal(finishedEdgeReading(shape,'front'),null)
  parallel(shape)
  assert.equal(calculate(shape).base,null)
  rightSquare(shape)
  const geometry=calculate(shape)
  assert.equal(geometry.quadrilateral?.status,'constrained')
  const [backLeft,backRight,frontRight,frontLeft]=geometry.base!
  close(backLeft.x,0)
  close(backRight.x,100*inch)
  close(frontRight.x,backRight.x)
  close(frontRight.y,24*inch)
  close(frontLeft.x,-.25*inch)
  close(frontLeft.y,frontRight.y)
  close(named(shape)[3],Math.hypot(24,.25)*inch)
  assert.deepEqual(shape.dimensions,before.dimensions)
  assert.deepEqual(shape.quadrilateral?.cabinet,before.quadrilateral?.cabinet)
  assert.equal(shape.quadrilateral?.cabinet?.left,undefined)
  assert.equal(finishedFormula(shape,'back','in'),null)
})

test('incompatible reads and square corners block the DXF outline and survive editing',()=>{
  const shape=vanity()
  parallel(shape);rightSquare(shape)
  setQuadReading(shape,'left',quantity('25'))
  const conflict=calculate(shape)
  assert.equal(conflict.quadrilateral?.status,'conflict')
  assert.equal(conflict.top,null)
  assert.equal(canvasReading(shape,'left','in').text,'Cab 25″')
  const dxf=createDxf(exportSnapshot(projectWith(shape)))
  assert.equal(dxf.included.length,0)
  assert.equal(dxf.excluded.length,1)
  setQuadRelationship(shape,{kind:'square',key:'frontRight'},false)
  assert.equal(calculate(shape).quadrilateral?.status,'conflict') // the 1/4″ spread cannot account for a 1″ side difference
  setQuadReading(shape,'left',quantity('24 1/8'))
  assert.equal(calculate(shape).quadrilateral?.status,'constrained')
  close(named(shape)[3],24.125*inch)
  setQuadRelationship(shape,{kind:'parallel',key:'leftRight'},true)
  assert.equal(calculate(shape).top,null)
  assert.equal(shape.quadrilateral?.cabinet?.front?.input,'100 1/4')
})

test('parallel and square relations work on the other pair and a single square corner can locate a four-side reading',()=>{
  const shape=newShape('rectangle','in')
  const pairs={back:'25',right:'100',front:'24',left:'100 1/4'} as const
  for(const edge of quadEdges) setQuadReading(shape,edge,quantity(pairs[edge]))
  shape.basis='cabinet'
  for(const edge of quadEdges) shape.allowances[edge]=quantity('0')
  setQuadRelationship(shape,{kind:'parallel',key:'leftRight'},true)
  setQuadRelationship(shape,{kind:'square',key:'frontLeft'},true)
  assert.equal(calculate(shape).quadrilateral?.status,'conflict')
  setQuadReading(shape,'back',quantity(''))
  const located=calculate(shape).base!
  assert.ok(located)
  close(quadLength(located,'back'),Math.hypot(24,.25)*inch)

  for(const edge of quadEdges) setQuadReading(shape,edge,quantity({back:'100',right:'24',front:'100 1/4',left:'25'}[edge]))
  shape.quadrilateral!.parallel={}
  shape.quadrilateral!.square={backRight:true}
  assert.equal(calculate(shape).quadrilateral?.status,'constrained')
  const lengths=named(shape)
  ;[100,24,100.25,25].forEach((n,i)=>close(lengths[i],n*inch))
})

test('outward offsets intersect exactly and Sink Center keeps the recorded left/right cabinet or Finished datum',()=>{
  const shape=vanity()
  parallel(shape);rightSquare(shape)
  const offsets=[.5,1,1.5,.75]
  for(const [i,edge] of quadEdges.entries()) shape.allowances[edge]=quantity(String(offsets[i]),'in','allowance')
  const g=calculate(shape), base=g.base!, top=g.top!
  for(const [i,a] of base.entries()){
    const next=(i+1)%4,b=base[next],dx=b.x-a.x,dy=b.y-a.y
    for(const p of [top[i],top[next]]) close(((p.x-a.x)*dy-(p.y-a.y)*dx)/Math.hypot(dx,dy),offsets[i]*inch)
  }
  close(top[1].x,101*inch)
  close(top[2].x,101*inch)
  close(top[0].y,-.5*inch)
  close(top[2].y,25.5*inch)
  assert.notEqual(finishedEdgeReading(shape,'back'),finishedEdgeReading(shape,'front'))
  const sink=newReference('sink','in','cabinet')
  sink.fromX='right';sink.x=quantity('30')
  const line=referenceGeometry(sink,shape,g)
  assert.equal(line.point,null)
  close(line.lines[0].a.x,70*inch)
  close(sinkDimensions(shape,sink,'in',g).right.finished.mm!,31*inch)
  close(sinkDimensions(shape,sink,'in',g).left.cabinet.mm!,70.25*inch)
  assert.equal(sink.y.input,'')
})

test('anchor holds its start and direction, OPEN and field evidence stay independent, and backup/history retain both bases',()=>{
  const shape=vanity(), project=projectWith(shape)
  parallel(shape);rightSquare(shape)
  shape.quadrilateral!.anchor='right'
  const [a,b,c]=calculate(shape).base!
  assert.deepEqual(b,{x:0,y:0});close(c.x,0);close(c.y,24*inch)
  setQuadReading(shape,'front',quantity('101'))
  close(calculate(shape).base![1].x,b.x);close(calculate(shape).base![1].y,b.y)
  close(calculate(shape).base![2].x,c.x)
  assert.ok(a.x<0)
  const relations=structuredClone(shape.quadrilateral)
  setEdgeOpen(shape,'right',false,project)
  setEdgeOpen(shape,'right',true,project)
  assert.deepEqual(shape.quadrilateral,relations)
  let history=historyReducer(initialHistory,{type:'load',project})
  history=historyReducer(history,{type:'edit',recipe:p=>{const s=p.areas[0].shapes[0];setBasis(s,'finished');setQuadReading(s,'front',quantity('103'))}})
  const check=parseBackup(JSON.stringify(history.present)).areas[0].shapes[0]
  assert.equal(check.quadrilateral?.finished?.front?.input,'103')
  assert.equal(check.quadrilateral?.cabinet?.front?.input,'101')
  history=historyReducer(history,{type:'undo'})
  assert.equal(history.present?.areas[0].shapes[0].basis,'cabinet')
  history=historyReducer(history,{type:'redo'})
  assert.equal(history.present?.areas[0].shapes[0].quadrilateral?.finished?.front?.input,'103')
})

test('canvas, vector PDF drawing and independently parsed DXF use the same sloped outline and lengths',()=>{
  const shape=vanity(), project=projectWith(shape)
  parallel(shape);rightSquare(shape)
  shape.allowances.front=quantity('1 1/2')
  shape.allowances.left=quantity('3/4')
  const shot=exportSnapshot(project)
  const geometry=shot.entries[0].geometry, top=geometry.top!
  const part=projectCanvasItems(project.areas)[0]
  const dxf=new DxfParser().parseSync(createDxf(shot).text)!
  const outline=dxf.entities.find(e=>e.type==='LWPOLYLINE'&&e.layer==='SM_TOP') as unknown as {vertices:Point[];shape:boolean}
  assert.ok(outline.shape)
  const drawnLines:number[][]=[],labels:string[]=[]
  const printer = {
    internal:{pageSize:{getWidth:()=>297,getHeight:()=>210}},
    addPage(){},setFont(){},setTextColor(){},setFontSize(){},setDrawColor(){},setLineWidth(){},setLineDashPattern(){},
    splitTextToSize:()=>[],text(s:string){labels.push(s)},line(...coords:number[]){drawnLines.push(coords)},getTextWidth:()=>10,
  }
  drawPartSheets(printer as unknown as jsPDF,project,part)
  const p0=drawnLines[0], scale=Math.hypot(p0[2]-p0[0],p0[3]-p0[1])/quadLength(top,'back')
  for(const [i,edge] of quadEdges.entries()){
    const run=quadLength(top,edge), [x,y,endX,endY]=drawnLines[i]
    close(quadLength(part.points,edge)/WORKSHEET_SCALE,run)
    close(quadLength(outline.vertices,edge),run)
    close(Math.hypot(endX-x,endY-y)/scale,run)
    assert.ok(labels.includes(canvasReading(shape,edge,'in').text),edge)
  }
  assert.ok(labels.includes('Cab 100 1/4″'))
  assert.ok(labels.some(text=>text.endsWith('derived')))
  close(bounds(top).height,25.5*inch)
  const pdf=createPdf(shot,new Uint8Array(fs.readFileSync('public/fonts/site-measure/NotoSansTC-Regular.ttf')))
  assert.equal(Buffer.from(pdf.subarray(0,5)).toString(),'%PDF-')
  fs.mkdirSync('artifacts/site-measure',{recursive:true})
  fs.writeFileSync('artifacts/site-measure/parametric-vanity.pdf',pdf)
  fs.writeFileSync('artifacts/site-measure/parametric-vanity.dxf',createDxf(shot).text)
  fs.writeFileSync('artifacts/site-measure/parametric-vanity.site-measure.json',JSON.stringify(project,null,2))
})
