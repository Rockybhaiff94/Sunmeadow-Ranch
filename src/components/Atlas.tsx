import {useRef,useState,useEffect,type ReactNode} from 'react'
import {WORLD_REGIONS as regions,POI,BRIDGES,biome,road,river,width,RANCH_STOP,type Marker,type Point} from '../game/regions'
import {getCityRoadCenterX} from '../game/terrain'
import {category,CITY_BUILDINGS as buildings,CITY_STREETS,CITY_STOP} from '../game/city'
import type {RanchGame} from '../game/game'
import './atlas.css'
const highway=Array.from({length:65},(_,i)=>{const z=43+i*4;return [z<98?getCityRoadCenterX(z):road(z),z]})
const bank=Array.from({length:193},(_,i)=>i*8-768)
const channel=bank.map(x=>[x,river(x)-width(x)]).concat([...bank].reverse().map(x=>[x,river(x)+width(x)]))
const path=(a:number[][])=>'M'+a.map(v=>v.join(',')).join('L')
const highwayPath=path(highway),riverPath=path(channel)+'Z'
const symbols:Record<string,string>={Fishing:'≈',Home:'⌂',Bridge:'═',Landmark:'★',Resource:'✿',Vehicle:'▰',Shop:'◆',Fuel:'F',Dealer:'D',Pet:'♞',Bank:'$',Transit:'B',Civic:'▥'}
const sites:Marker[]=[{x:0,z:-4,name:'Sunmeadow Ranch',kind:'Home',description:'Farmhouse & fields'},...BRIDGES,
 ...[RANCH_STOP,CITY_STOP].map((p,i)=>({...p,name:i?'Bellwater station':'Ranch stop',kind:'Transit',description:'Bellwater Express · Visit town to unlock'})),
 ...buildings.map(b=>({x:b.doorX,z:b.doorZ,name:b.name,description:category(b.id)+' · '+b.district+' · '+b.hours+' · Walk inside',kind:b.id==='bank'?'Bank':b.id==='pet_shop'?'Pet':b.service==='fuel'?'Fuel':b.service==='dealer'?'Dealer':b.district==='Market Street'||b.service?'Shop':'Civic'}))]
import {world,city,units,moveView} from './atlasView'
export function MapOptions({game}:{game:RanchGame}){
 const s=game.travel
 return <div className="atlas-options"><label>City life <select value={s.life} onChange={e=>game.changeMap({life:+e.target.value})}>{['Quiet','Normal','Busy'].map((t,i)=><option key={t} value={i}>{t}</option>)}</select></label>
 <label>Region distance <select value={s.range} onChange={e=>game.changeMap({range:+e.target.value})}>{[112,144,208,256].map(n=><option key={n} value={n}>{n} m</option>)}</select></label>
 <label><input type="checkbox" checked={s.minimap} onChange={()=>game.changeMap({minimap:!s.minimap})}/> Minimap</label>
 <label><input type="checkbox" checked={s.pause} onChange={()=>game.changeMap({pause:!s.pause})}/> Pause on map</label></div>
}
export function Atlas({game,children}:{game:RanchGame,children:ReactNode}){
 const [tab,T]=useState('World'),[view,V]=useState(world),[search,Q]=useState(''),[hidden,H]=useState<string[]>([]),[selected,S]=useState<Marker|null>(null)
 const fingers=useRef(new Map<number,Point>()),s=game.travel,f=game.mapFocus
 const known=(id:string)=>!s.fog||s.visited.includes(id)
 const markers=[...sites,...POI.filter(p=>s.found.includes(p.name)),...game.fleet.map(v=>({x:v.x,z:v.z,name:v.spec.name,kind:'Vehicle',description:'Your vehicle'}))]
 const svg=useRef<SVGSVGElement>(null),panel=useRef<HTMLElement>(null),drag=useRef(false)
 const [size,resize]=useState({w:800,h:600})
 useEffect(()=>{
  const el=svg.current
  if(!el)return
  const observer=new ResizeObserver(([entry])=>{
   const {width:w,height:h}=entry.contentRect
   if(w&&h)resize({w,h})
  })
  observer.observe(el)
  const wheel=(e:WheelEvent)=>{
   e.preventDefault()
   const r=el.getBoundingClientRect(),at={x:e.clientX-r.left-r.width/2,z:e.clientY-r.top-r.height/2}
   V(v=>moveView(v,{w:r.width,h:r.height},at,at,Math.exp(Math.max(-.55,Math.min(.55,e.deltaY*(e.deltaMode ? .04 : .0018))))))
  }
  el.addEventListener('wheel',wheel,{passive:false})
  return ()=>{observer.disconnect();el.removeEventListener('wheel',wheel);fingers.current.clear()}
 },[tab])
 const scale=units(view,size),w=scale*size.w,h=scale*size.h
 const zoom=(k:number)=>V(old=>moveView(old,size,{x:0,z:0},{x:0,z:0},k))
 const select=(m:Marker)=>{S(m);panel.current?.scrollTo(0,0)}
 const bar=([1,2,5,10,20,50,100,200,500].filter(n=>n<=scale*80).pop()??1)
 function choose(m:Marker){select(m);V({x:m.x,z:m.z,span:m.kind==='Region'?655:130});Q('')}
 const searchList=[...markers,...regions.map(r=>({...r,kind:'Region',description:r.climate}))]
 const lines=tab==='Legend'||search?searchList.filter(p=>(p.name+' '+p.description).toLowerCase().includes(search.toLowerCase())):markers.filter(p=>!hidden.includes(p.kind)&&Math.abs(p.x-view.x)<w/2&&Math.abs(p.z-view.z)<h/2)
 const chosen=selected&&biome(selected.x,selected.z)
 const point=(p:Point)=>'translate('+p.x+' '+p.z+') scale('+scale+')'
 return <div className="atlas" data-ui-interactive="true">
 <header><strong>Sunmeadow Atlas</strong>{['World','Ranch land','City','Legend'].map(t=><button key={t} aria-pressed={t===tab} onClick={()=>{T(t);V(t==='City'?city:world);Q('');S(null)}}>{t}</button>)}<button onClick={()=>game.closeModal()}>Close ×</button></header>
 {tab==='Ranch land'?<div className="atlas-land">{children}</div>:<main>
 <section><svg ref={svg} aria-label="Sunmeadow map" viewBox={[view.x-w/2,view.z-h/2,w,h].join(' ')}
 onPointerDown={e=>{
  drag.current=!!fingers.current.size
  e.currentTarget.setPointerCapture(e.pointerId)
  fingers.current.set(e.pointerId,{x:e.clientX,z:e.clientY})
 }}
 onPointerUp={e=>{
  fingers.current.delete(e.pointerId)
  if(drag.current)return
  const pin=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-pin]')
  if(pin){select(markers[Number(pin.getAttribute('data-pin'))]);return}
  const rect=e.currentTarget.getBoundingClientRect()
  const x=view.x+(e.clientX-rect.left-size.w/2)*scale,z=view.z+(e.clientY-rect.top-size.h/2)*scale
  if(Math.abs(x)>768||z< -384||z>1920)return
  const region=biome(x,z)
  select({...region,x,z,kind:'Region',description:region.climate})
 }}
 onPointerCancel={e=>{drag.current=true;fingers.current.delete(e.pointerId)}}
 onPointerMove={e=>{
  const m=fingers.current,a=m.get(e.pointerId);if(!a)return
  const b={x:e.clientX,z:e.clientY},r=e.currentTarget.getBoundingClientRect()
  if(!drag.current&&Math.hypot(a.x-b.x,a.z-b.z)<4)return
  drag.current=true
  const other=[...m.values()].find(p=>p!==a)
  const center=(p:Point)=>({x:(other?(other.x+p.x)/2:p.x)-r.left-r.width/2,z:(other?(other.z+p.z)/2:p.z)-r.top-r.height/2})
  const factor=other?Math.max(1,Math.hypot(other.x-a.x,other.z-a.z))/Math.max(1,Math.hypot(other.x-b.x,other.z-b.z)):1
  V(old=>moveView(old,size,center(a),center(b),factor))
  m.set(e.pointerId,b)
 }}>
 <rect x="-768" y="-384" width="1536" height="2304" fill="#b4d6dc"/>
 <defs>
 <pattern id="atlas-mist" width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><rect width="26" height="26" fill="#fff3da" opacity=".38"/><path d="M0 0V26" stroke="#fff6dc" strokeWidth="6" opacity=".38"/></pattern>
 <pattern id="atlas-trees" width="84" height="74" patternUnits="userSpaceOnUse"><path fill="#224d37" d="M16 12l-9 17h18z M34 21l-7 14h14z M66 50l-7 14h14z"/></pattern>
 <pattern id="atlas-peaks" width="110" height="80" patternUnits="userSpaceOnUse"><path d="M9 52L34 16 56 52M46 37L60 23 81 52" fill="none" stroke="#543d2b" strokeWidth="6"/></pattern>
 </defs>
 {[...regions].reverse().map(r=>{
 const [x,z,right,bottom]=r.bounds,box={x,y:z,width:right-x,height:bottom-z}
 const texture=['pine','forest'].includes(r.id)?'trees':['snow','mountains','canyon'].includes(r.id)?'peaks':null
 return <g key={r.id}>
 <rect {...box} fill={r.color} stroke="#816742" strokeWidth={scale}/>
 {texture&&scale>.6&&<rect {...box} fill={'url(#atlas-'+texture+')'} opacity=".24"/>}
 {!known(r.id)&&<rect {...box} fill="url(#atlas-mist)"/>}
 </g>})}
 <g pointerEvents="none">
 <rect x="-768" y="1860" width="1536" height="60" fill="#659fab"/><path d={riverPath} fill="#659fab"/><circle cx="134" cy="786" r="32" fill="#75acbf"/>
 <path d={highwayPath} fill="none" stroke="#926745" strokeWidth={8+scale*1.4}/>
 <path d={highwayPath} fill="none" stroke="#ffdda1" strokeWidth={5+scale}/>
 {BRIDGES.map(p=><rect key={p.name} x={p.x-4} y={p.z-width(p.x)-8} width="8" height={2*width(p.x)+16} fill="#ffe0a3" stroke="#906642"/>)}
 <circle cx="0" cy="0" r="100"  stroke="#477648" strokeWidth="17" fill="none" opacity=".65"/>
 {Array.from({length:9},(_,i)=><rect key={i} x={-108+i%3*72} y={-100+Math.floor(i/3)*72} width="72" height="72" fill="none" stroke="#79663d"/>)}
 <rect x="-3.1" y="-10.75" width="6.2" height="5.1" fill="#955934"/>
 {CITY_STREETS.map((r,i)=><rect key={i} x={r.x-r.w/2} y={r.z-r.d/2} width={r.w} height={r.d} fill="#fff1ce"/>)}
 {buildings.map(b=><rect key={b.id} x={b.x-b.width/2} y={b.z-b.depth/2} width={b.width} height={b.depth} fill="#ae6240" rx="1"/>)}
 </g>
 {view.span>400&&scale>.8&&regions.map(r=>{
 const [left,top,right,bottom]=r.bounds
 const x=(left+right)/2,y=({forest:-244,river:610,meadow:1120} as Record<string,number>)[r.id]??(top+bottom)/2
 const core=r.id==='city'||r.id==='ranch'
 const offset=core?(r.id==='city'?80:-70):0
 return <g key={r.id} transform={'translate('+x+' '+y+') scale('+scale+')'} pointerEvents="none">
 {core&&<path d={'M0 0h'+offset} stroke="#775330" strokeWidth="1.5"/>}
 <text x={offset} y="4" textAnchor="middle" fontWeight="bold" fill="#392f21" stroke="#fff4d7" strokeWidth="3.5" paintOrder="stroke" fontSize={core?14:Math.max(9,Math.min(13,65/scale))}>{r.name}</text>
 </g>})}
 {markers.map((m,i)=>!hidden.includes(m.kind)&&(view.span<=400||scale<=.75||m.kind==='Bridge'||m.kind==='Landmark'||m.name===selected?.name)&&<g key={i} data-pin={i} transform={point(m)} style={{cursor:'pointer'}}><title>{m.name}</title><circle r={Math.max(5,Math.min(11,6/scale))} fill={selected?.name===m.name?'#ffbc55':'#ffefc7'} stroke="#64422c" strokeWidth="1.5"/><text dy=".34em" fill="#773921" fontSize={Math.max(8,Math.min(14,9/scale))} textAnchor="middle">{symbols[m.kind]}</text></g>)}
 {s.waypoint&&<g pointerEvents="none" transform={point(s.waypoint)}><circle r="15" fill="none" stroke="#cc521e" strokeWidth="4"/></g>}
 <g transform={point(f)} pointerEvents="none"><circle className="pulse" r="18" fill="#fff8dd"/><path d="M0 13L-9 -10L0 -6L9 -10Z" fill="#007575" stroke="white" strokeWidth="2" transform={'rotate('+(-f.yaw*180/Math.PI)+')'}/></g>
 </svg>
 <div className="compass">N<br/>✥</div><div className="atlas-nav"><button onClick={()=>zoom(.68)}>+</button><button onClick={()=>zoom(1.5)}>−</button><button onClick={()=>V({x:f.x,z:f.z,span:195})}>Locate me</button><button onClick={()=>V(tab==='City'?city:world)}>Fit</button><span><i style={{width:bar/scale}}/>{bar} m</span></div>
 </section>
 <aside ref={panel}><input aria-label="Find a place or district" placeholder="Find a place or district" value={search} onChange={e=>Q(e.target.value)}/>
 {selected&&<article><strong>{selected.name}</strong><p>{selected.description}</p>
 {chosen&&selected.kind==='Region'&&<p>{chosen.sound} · {chosen.resource}<br/>{chosen.animals.map(a=><span key={a}>♞ ? </span>)}</p>}
 <button onClick={()=>game.changeMap({waypoint:selected})}>Set waypoint</button></article>}
 {s.waypoint&&<button onClick={()=>game.changeMap({waypoint:null})}>Clear · {s.waypoint.name}</button>}
 <details open={tab==='Legend'}><summary>Legend & filters</summary>{Object.entries(symbols).map(([k,c])=><label key={k}><input type="checkbox" checked={!hidden.includes(k)} onChange={()=>H(hidden.includes(k)?hidden.filter(t=>t!==k):[...hidden,k])}/> {c} {k}</label>)}</details>
 <details><summary>Map settings</summary><MapOptions game={game}/></details>
 {lines.map((m,i)=><button key={i} onClick={()=>choose(m)}>{symbols[m.kind]||'❖'} {m.name}</button>)}
 </aside></main>}</div>
}
export function Navigator({game}:{game:RanchGame}){
 const canvas=useRef<HTMLCanvasElement>(null),[zoom,Z]=useState(1),f=game.mapFocus,s=game.travel
 const x=Math.round(f.x),z=Math.round(f.z),yaw=Math.round(f.yaw*22)/22,p=s.waypoint
 useEffect(()=>{
 const ctx=canvas.current?.getContext('2d');if(!ctx)return
 ctx.setTransform(zoom,0,0,zoom,90-x*zoom,90-z*zoom)
 ctx.fillStyle='#efe0ba';ctx.fillRect(x-200,z-200,400,400)
 for(const r of [...regions].reverse()){
  const [l,t,right,bottom]=r.bounds;ctx.fillStyle=r.color;ctx.fillRect(l,t,right-l,bottom-t)
 }
 ctx.fillStyle='#609aac';ctx.fill(new Path2D(riverPath));ctx.fillRect(-768,1860,1536,60)
 ctx.beginPath();ctx.arc(134,786,32,0,2*Math.PI);ctx.fill()
 ctx.lineWidth=8;ctx.strokeStyle='#ffe1a8';ctx.stroke(new Path2D(highwayPath))
 ctx.fillStyle='#ffe1a8'
 for(const p of BRIDGES)ctx.fillRect(p.x-4,p.z-width(p.x)-8,8,width(p.x)*2+16)
 for(const a of CITY_STREETS)ctx.fillRect(a.x-a.w/2,a.z-a.d/2,a.w,a.d)
 ctx.fillStyle='#99512d';for(const a of buildings)ctx.fillRect(a.x-a.width/2,a.z-a.depth/2,a.width,a.depth)
 ctx.fillRect(-3.1,-10.75,6.2,5.1);ctx.lineWidth=1/zoom;ctx.strokeStyle='#69453188'
 for(let i=0;i<9;i++)ctx.strokeRect(-108+i%3*72,-100+Math.floor(i/3)*72,72,72)
 if(p){ctx.fillStyle='#ff6a24';ctx.fillRect(p.x-4,p.z-4,8,8)}
 ctx.setTransform(1,0,0,1,90,90);ctx.rotate(-yaw);ctx.fillStyle='#07585a';ctx.beginPath();ctx.moveTo(0,12);ctx.lineTo(-9,-9);ctx.lineTo(9,-9);ctx.fill()
 },[x,z,yaw,p,zoom,s.minimap])
 return <>{s.minimap&&<button data-ui-interactive="true" className="mini-map" title="Toggle map zoom" onClick={()=>Z(zoom===1?2:1)}><canvas width="180" height="180" ref={canvas}/><span>N · {zoom}×</span></button>}
 {p&&<div className="atlas-bearing"><b style={{display:'inline-block',transform:'rotate('+(Math.atan2(p.x-x,z-p.z)+game.mapYaw)+'rad)'}}>↑</b> {p.name} · {Math.round(Math.hypot(x-p.x,z-p.z))} m</div>}</>
}

