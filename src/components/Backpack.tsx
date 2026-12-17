import React,{memo,useEffect,useRef,useState} from 'react';
import {Backpack as Bag,Search,X,ArrowDownWideNarrow,ChevronsRight,Scissors,Leaf} from 'lucide-react';
import {ItemIcon} from './Icons';
import {ITEMS} from '../game/items';
import {CROPS,CROP_IDS} from '../game/crops';
import type {HudSnapshot,ItemStack,CropId} from '../game/config';
import {categoryOf,type BagCommand,type ContainerKind,type SlotRef,type SortOrder} from '../game/inventory';
import './backpack.css';

type Props={hud:HudSnapshot;kind:ContainerKind;organize:(c:BagCommand)=>string;equip:(i:number)=>void;seed:(id:CropId)=>void;close:()=>void};
type Picked=SlotRef & {expected:ItemStack;half:boolean};
type Gesture={id:number;x:number;y:number;source:Picked;drag:boolean;timer?:number;held?:boolean};
const Artwork=memo(ItemIcon);
const same=(a:SlotRef|null,b:SlotRef)=>a?.kind===b.kind&&a.index===b.index;
const names={inventory:'Ranch Backpack',shipping:'Shipping Box',chest:'Storage Chest',trailer:'Vehicle Cargo'};
const orders={name:'Name',category:'Category',quantity:'Quantity',value:'Sale price'};
const hot=9;

export function Backpack({hud,kind,organize,equip,seed,close}:Props){
  const [query,search]=useState(''),[category,filter]=useState('');
  const [order,sort]=useState<SortOrder>('name');
  const [picked,pick]=useState<Picked|null>(null);
  const [hover,inspect]=useState<SlotRef|null>(null);
  const [notice,announce]=useState('');
  const [leaving,leave]=useState(false);
  const [dragging,drag]=useState<Picked|null>(null);
  const gesture=useRef<Gesture|null>(null),ghost=useRef<HTMLDivElement>(null);
  const drop=useRef<HTMLElement|null>(null);
  const timer=useRef<number>(0),panel=useRef<HTMLDivElement>(null);
  const bag=hud.slots,extra=kind==='chest'?hud.chestSlots:kind==='shipping'?hud.shippingSlots:kind==='trailer'?hud.trailerSlots:[];
  const title=kind==='trailer'?hud.trailerModalTitle||names.trailer:names[kind];
  const used=bag.filter(Boolean).length;
  const slots=[...bag,...extra];
  const types=Array.from(new Set(slots.flatMap(s=>s?[categoryOf(s.itemId)]:[]))).sort();
  const seeds=CROP_IDS.filter(id=>bag.some(s=>s?.itemId===CROPS[id].seedItemId));
  const at=(r:SlotRef|null)=>r?(r.kind==='inventory'?bag:extra)[r.index]:null;
  const selected=at(picked);
  const info=at(hover)||selected||bag[hud.selectedSlot],def=info&&ITEMS[info.itemId];
  const matches=(s:ItemStack)=> (!category||categoryOf(s.itemId)===category)&&ITEMS[s.itemId].name.toLowerCase().includes(query.trim().toLowerCase());
  const feedback=(s:string)=>{
    announce(s);window.clearTimeout(timer.current);timer.current=window.setTimeout(()=>announce(''),1800);
  };
  const reset=()=>{
    window.clearTimeout(gesture.current?.timer);gesture.current=null;
    drop.current?.classList.remove('over');drop.current=null;drag(null);
  };
  useEffect(()=>{
    const previous=document.activeElement;
    panel.current?.focus({preventScroll:true});
    const blur=()=>{reset();pick(null)};
    window.addEventListener('blur',blur);
    return ()=>{
      window.clearTimeout(timer.current);window.clearTimeout(gesture.current?.timer);
      window.removeEventListener('blur',blur);
      if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});
    };
  },[]);
  useEffect(()=>{
    if(!leaving)return;
    const id=setTimeout(close,100);return ()=>clearTimeout(id);
  },[leaving,close]);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      const typing=e.target instanceof HTMLInputElement;
      if(e.key==='Tab'||(!typing&&e.code===hud.settings.controls.keybinds.inventory)){
        e.stopImmediatePropagation();e.preventDefault();reset();leave(true);return;
      }
      if(e.key==='Escape'){
        e.preventDefault();e.stopImmediatePropagation();
        if(picked||gesture.current){reset();pick(null)}else leave(true);
      }else if(typing||e.target instanceof HTMLSelectElement){
        e.stopImmediatePropagation();
      }else if(/^[1-9]$/.test(e.key)){
        e.preventDefault();e.stopImmediatePropagation();
        reset();pick(null);inspect(null);equip(Number(e.key)-1);
      }
    };
    window.addEventListener('keydown',key,true);
    return ()=>window.removeEventListener('keydown',key,true);
  },[picked,equip,hud.settings.controls.keybinds.inventory]);

  function take(r:SlotRef,half=false){
    const s=at(r);
    if(!s)return;
    if(half&&s.count<2){feedback('Only one in this slot');return}
    pick({...r,expected:{...s},half});inspect(null);
  }
  function send(source:Picked,to:SlotRef,quick=false){
    const message=organize({action:quick?'quick':source.half?'half':'move',from:source,to,expected:source.expected});
    feedback(message);pick(null);inspect(null);
  }
  function quick(r:SlotRef){
    const s=at(r);
    if(s)send({...r,half:false,expected:{...s}},{kind:r.kind==='inventory'?kind:'inventory',index:0},true);
  }
  function activate(r:SlotRef,shift:boolean){
    if(shift){quick(r);return}
    if(picked){
      if(same(picked,r))pick(null);else send(picked,r);
      return;
    }
    if(kind!=='inventory'){quick(r);return}
    if(r.index<hot)equip(r.index);
    take(r);
  }
  function start(e:React.PointerEvent<HTMLButtonElement>,r:SlotRef){
    if(e.button!==0||!e.isPrimary||gesture.current)return;
    const s=at(r);
    if(!s)return;
    const g:Gesture={source:{...r,expected:{...s},half:same(picked,r)&&!!picked?.half},id:e.pointerId,x:e.clientX,y:e.clientY,drag:false};
    gesture.current=g;
    e.currentTarget.setPointerCapture(e.pointerId);
    if(e.pointerType==='touch'&&s.count>1)g.timer=window.setTimeout(()=>{
      if(gesture.current===g&&!g.drag){g.held=true;g.source.half=true;take(r,true)}
    },450);
  }
  function move(e:React.PointerEvent){
    const g=gesture.current;
    if(!g||g.id!==e.pointerId)return;
    if(!g.drag){
      if(Math.hypot(g.x-e.clientX,g.y-e.clientY)<6)return;
      window.clearTimeout(g.timer);g.drag=true;drag(g.source);pick(null);inspect(g.source);
    }
    if(ghost.current)ghost.current.style.transform='translate3d('+e.clientX+'px,'+e.clientY+'px,0)';
    const target=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-bag-slot]')??null;
    if(target!==drop.current){drop.current?.classList.remove('over');target?.classList.add('over');drop.current=target}
  }
  const suppress=useRef(false);
  function release(e:React.PointerEvent){
    const g=gesture.current;
    if(!g||g.id!==e.pointerId)return;
    suppress.current=!!(g.drag||g.held);
    if(g.drag){
      const el=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-bag-slot]');
      if(el&&panel.current?.contains(el))send(g.source,{kind:el.dataset.kind as ContainerKind,index:Number(el.dataset.index)});
      else {feedback('Move cancelled');pick(null)}
    }
    reset();
  }
  function grid(list:(ItemStack|null)[],k:ContainerKind,offset=0,bar=false){
    return <div className={'pack-grid'+(bar?' pack-bar':'')}>{list.map((stack,n)=>{
      const index=offset+n,r={kind:k,index},equipped=bar&&index===hud.selectedSlot;
      const label=stack?ITEMS[stack.itemId].name+' ×'+stack.count:'Empty';
      return <button key={index} type="button" data-bag-slot="" data-kind={k} data-index={index}
        data-testid={'slot-'+k+'-'+index} aria-label={label+' · '+(bar?'Hotbar':names[k])+' '+(index+1)}
        aria-pressed={same(picked,r)} aria-current={equipped?'true':undefined}
        className={'pack-slot'+(equipped?' equipped':'')+(same(picked,r)?' chosen':'')+(stack&&!matches(stack)?' muted':'')}
        onPointerEnter={e=>{if(!gesture.current&&e.pointerType!=='touch')inspect(r)}}
        onPointerLeave={()=>{if(!gesture.current)inspect(null)}} onFocus={()=>inspect(r)} onBlur={()=>inspect(null)}
        onPointerDown={e=>{suppress.current=false;start(e,r)}} onPointerUp={release} onPointerCancel={reset}
        onLostPointerCapture={()=>{if(gesture.current)reset()}}
        onContextMenu={e=>{e.preventDefault();if(!gesture.current)take(r,true)}}
        onClick={e=>{if(!suppress.current||e.detail===0)activate(r,e.shiftKey);suppress.current=false}}>
        {bar&&<small>{index+1}</small>}
        {stack&&<span className="pack-art" key={stack.itemId+'-'+stack.count}><Artwork kind={stack.itemId} className="pack-icon"/>{stack.count>1&&<b>{stack.count}</b>}</span>}
      </button>
    })}</div>
  }
  return <div className={'pack-shade'+(leaving?' closing':'')} data-ui-interactive="true" data-testid={'modal-'+kind}
    onPointerDown={e=>{if(e.target===e.currentTarget&&!gesture.current)leave(true)}} onPointerMove={move} onContextMenu={e=>e.preventDefault()}>
    <div className="pack" role="dialog" aria-label={title} aria-modal="true" ref={panel} tabIndex={-1}>
      <header><Bag size={25}/><h2>{title}</h2><strong className={used===bag.length?'full':''}>{used} / {bag.length}{used===bag.length?' full':''}</strong>
        <button aria-label="Close Inventory" onClick={()=>leave(true)}><X size={19}/></button></header>
      <div className="pack-tools">
        <label><Search size={16}/><input type="search" placeholder="Find an item" aria-label="Search items" value={query} onChange={e=>search(e.target.value)}/></label>
        <select aria-label="Category" value={category} onChange={e=>filter(e.target.value)}><option value="">All items</option>
          {Array.from(new Set([...types,...(category?[category]:[])])).map(t=><option key={t}>{t}</option>)}</select>
        <select aria-label="Sort by" value={order} onChange={e=>sort(e.target.value as SortOrder)}>
          {Object.entries(orders).map(([value,text])=><option key={value} value={value}>{text}</option>)}</select>
        <button className="sort" title="Sort backpack without moving hotbar items" onClick={()=>{pick(null);feedback(organize({action:'sort',kind:'inventory',order}))}}><ArrowDownWideNarrow size={16}/> Sort</button>
      </div>
      <div className="pack-info" role="status">
        {info&&def?<><Artwork kind={info.itemId} className="pack-big"/>
          <div><strong>{def.name} ×{info.count}</strong> <span>{categoryOf(info.itemId)}{def.sellPrice>0?' · $'+def.sellPrice+' each':''}</span><p>{def.description}</p></div>
        </>:<><Leaf/><div><strong>Ready for the day</strong><p>Choose an item to see its details here.</p></div></>}
      </div>
      <div className="pack-scroll">
        {kind!=='inventory'&&<section>
          <div className="pack-caption"><h3>{kind==='shipping'?'Morning sale · 6 AM':kind==='chest'?'Chest':'Cargo'} · {extra.filter(Boolean).length}/{extra.length}</h3>
            {kind==='shipping'&&<b data-testid="shipping-pending-total">${extra.reduce((sum,s)=>sum+(s?ITEMS[s.itemId].sellPrice*s.count:0),0)}</b>}
            <button onClick={()=>{pick(null);feedback(organize({action:'sort',kind,order}))}}>Sort {kind==='trailer'?'cargo':kind==='shipping'?'box':'chest'}</button>
          </div>{grid(extra,kind)}
        </section>}
        <section>
          <div className="pack-caption"><h3>Backpack</h3>
            {(query||category)&&<button onClick={()=>{search('');filter('')}}>{slots.filter(s=>s&&matches(s)).length} matches ×</button>}
            {seeds.length>0&&<label><Leaf size={14}/><select value={hud.selectedSeedId} aria-label="Active seed" onChange={e=>{pick(null);seed(e.target.value as CropId)}}>
              {!seeds.includes(hud.selectedSeedId)&&<option value={hud.selectedSeedId}>Select seed</option>}
              {seeds.map(id=><option key={id} value={id}>{CROPS[id].name} ×{bag.reduce((sum,s)=>sum+(s?.itemId===CROPS[id].seedItemId?s.count:0),0)}</option>)}
            </select></label>}
          </div>{grid(bag.slice(hot),'inventory',hot)}
        </section>
      </div>
      <section className="pack-quick"><div className="pack-caption"><h3>Hotbar</h3><span>Keys 1–9</span></div>
        {grid(bag.slice(0,hot),'inventory',0,true)}
      </section>
      <footer aria-live="polite">{picked&&selected?<><span>{picked.half?'Place '+Math.floor(selected.count/2):'Pick a destination'}</span>
        {!picked.half&&selected.count>1&&<button onClick={()=>take(picked,true)}><Scissors size={13}/>Split</button>}
        <button onClick={()=>quick(picked)}><ChevronsRight size={15}/>Move all</button>
        <button onClick={()=>pick(null)}>Cancel</button></>:notice||<><span className="pack-mouse">{kind==='inventory'?'Drag to move · Shift-click to transfer':'Click to transfer · Drag to move'} · Right-click to split</span>
        <span className="pack-touch">{kind==='inventory'?'Tap two slots to move':'Tap to transfer'} · Hold to split</span></>}</footer>
    </div>
    <div ref={ghost} className="pack-ghost" hidden={!dragging}>{dragging&&<Artwork kind={dragging.expected.itemId} className="pack-icon"/>}</div>
  </div>
}
