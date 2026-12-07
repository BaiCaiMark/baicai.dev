'use client'

import type { ReactNode } from 'react'
import { area, type Geometry, type Point } from '../core/geometry'
import { quadCorners, quadEdges, quadSides, value, type Shape } from '../core/model'
import { sideProjection, type RelationSource } from '../core/quadrilateral'
import { formatLength, type Unit } from '../core/units'
import { cornerNames, quadNames, type GeometryTarget } from './CanvasGeometryEditor'

function toward(a:Point,b:Point) {
  const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy)
  return {x:dx/length,y:dy/length}
}
const move=(p:Point,d:Point,n:number):Point=>({x:p.x+d.x*n,y:p.y+d.y*n})
type Props = {
  shape:Shape; points:Point[]; geometry:Geometry; local:(p:Point)=>Point; scale:number; unit:Unit
  onSelect:(target:GeometryTarget)=>void
}
export function CanvasGeometryMarkers({shape,points,geometry,local,scale,unit,onSelect}:Props) {
  const relations=geometry.quadrilateral?.relations
  const marker=(target:GeometryTarget,label:string,point:Point,source:RelationSource|undefined,content:ReactNode)=>{
    return <g key={target} data-quad-target={target} data-relation-source={source} className="sm-quad-marker"
      transform={'translate('+point.x+' '+point.y+') scale('+scale+')'} role="button" tabIndex={0} aria-label={label}
      onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();onSelect(target)}}}>
      <circle className="sm-quad-hit" r="20"/>{content}
    </g>
  }
  const sign=Math.sign(area(points))
  const projections=shape.quadrilateral?.[shape.basis]?.projections
  return <g className="sm-quad-markers" aria-label="Canvas geometry">
    {points.map((p,i)=>{
      const key=quadCorners[i],source=relations?.square[key]
      const u=toward(p,points[(i+3)%4]),v=toward(p,points[(i+1)%4])
      const inside={x:u.x+v.x,y:u.y+v.y},at=move(p,inside,10*scale)
      const corner=source?<path d={'M '+[3*u.x-3*v.x,3*u.y-3*v.y]+' L '+[3*(u.x+v.x),3*(u.y+v.y)]+' L '+[3*v.x-3*u.x,3*v.y-3*u.y]}/>:<circle r="3"/>
      return marker(`corner:${key}`,cornerNames[key]+' corner',at,source,corner)
    })}
    {quadEdges.flatMap((edge,i)=>{
      const p=points[i],q=points[(i+1)%4],u=toward(p,q),inside={x:-u.y*sign,y:u.x*sign}
      const length=Math.hypot(q.x-p.x,q.y-p.y)
      const source=relations?.parallel[i%2===0?'backFront':'leftRight']
      const datum=relations?.datum??shape.quadrilateral?.anchor??'front'
      const at=(fraction:number)=>move(move(p,u,fraction*length),inside,18*scale)
      if(length<70*scale)return []
      return [
        source?marker(`parallel:${edge}`,quadNames[edge]+' parallel constraint',at(.35),source,
          <text y="3" textAnchor="middle">{i%2===0?'∥':'⫽'}</text>):null,
        datum===edge?marker(`datum:${edge}`,quadNames[edge]+' reference datum',at(.74),shape.quadrilateral?.anchor?'explicit':'template',
          <text y="3" textAnchor="middle">D</text>):null,
      ]
    })}
    {projections?quadSides.map(side=>{
      const reading=projections[side],qty=reading?.offset,offset=qty?value(qty):null
      if(!reading||offset===null)return null
      const from=projections.datum, farIndex=from==='front'?(side==='left'?0:1):(side==='left'?3:2)
      const solved=geometry.base?sideProjection(geometry.base,from,side):null
      const far=solved?local(solved.far):points[farIndex]
      const foot=solved?local(solved.foot):null,near=solved?local(solved.near):null
      const center={x:points.reduce((sum,p)=>sum+p.x,0)/4,y:points.reduce((sum,p)=>sum+p.y,0)/4}
      const at=move(far,toward(far,center),44*scale)
      const direction=!foot||offset===0?(reading.direction==='left'?'←':'→'):
        Math.abs(far.x-foot.x)>=Math.abs(far.y-foot.y)?far.x<foot.x?'←':'→':far.y<foot.y?'↑':'↓'
      return <g key={side} className="sm-quad-offset">
        {near&&foot?<><line x1={near.x} y1={near.y} x2={foot.x} y2={foot.y}/><line data-offset-side={side} x1={foot.x} y1={foot.y} x2={far.x} y2={far.y}/></>:null}
        {marker(`offset:${side}`,quadNames[side]+' offset '+formatLength(offset,unit)+' '+reading.direction,at,'derived',
          <text y="3" textAnchor="middle">{direction+' '+formatLength(offset,unit)}</text>)}
      </g>
    }):null}
  </g>
}
