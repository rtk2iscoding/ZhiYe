import React,{useState,useEffect,useRef} from 'react'
import {ReactFlow,Background,Controls,Handle,Position} from '@xyflow/react'
import {validMove} from './turns'
function Card({data}){
 const {card,jump,rename,remove,move,toggle,collapsed,count,editable,cards}=data
 const hovered=useRef(null)
 function clearTarget(){
  hovered.current?.classList.remove('drop-target')
  hovered.current=null
 }
 function findTarget(event){
  const target=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-turn]')
  return target&&validMove(cards,card.id,target.dataset.turn)?target:null
 }
 function startDrag(event){
  if(!editable||event.button!==0)return
  event.stopPropagation()
  event.currentTarget.setPointerCapture(event.pointerId)
 }
 function moveDrag(event){
  if(!event.currentTarget.hasPointerCapture(event.pointerId))return
  clearTarget()
  hovered.current=findTarget(event)
  hovered.current?.classList.add('drop-target')
 }
 function finishDrag(event){
  if(!event.currentTarget.hasPointerCapture(event.pointerId))return
  const target=findTarget(event)
  clearTarget()
  event.currentTarget.releasePointerCapture(event.pointerId)
  if(target)move(card.id,target.dataset.turn)
 }
 return <div className="turn-card" data-turn={card.id}>
 <Handle type="target" position={Position.Top}/>
 <div className="turn-tools"><span className="nodrag nopan grip" aria-label="拖到目标分支"
 title="拖到另一个问答节点以更改归属" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={finishDrag} onLostPointerCapture={clearTarget}>⠿</span>
 {count>0&&<button className="nodrag" aria-expanded={!collapsed} onClick={toggle}>{collapsed?'展开':'收起'} · {count}</button>}</div>
 {[...card.questions,...card.answers].map(n=><div className="turn-line" key={n.uid}>
 <button className="nodrag turn-jump" title={n.label} onClick={()=>jump(n)}><i>{card.questions.includes(n)?'问':'答'}</i>{n.label}{n.pendingTopic&&<small> · 待确认</small>}</button>
 <button className="nodrag" disabled={!editable} title="编辑节点" onClick={()=>rename(n)}>⋯</button>
 {card.answers.includes(n)&&<button className="nodrag" disabled={!editable} title="删除此回答" onClick={()=>remove(n)}>×</button>}
 </div>)}
 <Handle type="source" position={Position.Bottom}/></div>
}
const types={turn:Card}
export default function TurnMap({tree,branch,fold,toggle,jump,rename,remove,move,editable,active,focus,query,outline}){
 const [canvas,init]=useState(null)
 const mapElement=useRef(null)
 const {cards,owner}=tree,children=new Map(),vertices=[],edges=[]
 const matches=new Set(),included=new Set()
 const term=query.trim().toLowerCase()
 for(const card of cards.values()){
  if(!children.has(card.parent))children.set(card.parent,[])
  children.get(card.parent).push(card)
  if(term&&[...card.questions,...card.answers].some(n=>(n.label+' '+n.quote).toLowerCase().includes(term))){
   matches.add(card.id)
   for(let id=card.id;id!=null&&!included.has(id);id=cards.get(id)?.parent)included.add(id)
  }
 }
 const current=owner.get(active?.uid)
 // Reserve a column for each visible leaf. Row spacing follows the tallest card at that depth.
 let column=0
 const heights=[],depths=[]
 function place(card,depth){
  const kids=children.get(card.id)||[]
  const collapsed=!term&&fold.includes(card.id)
  const shown=collapsed?[]:kids.filter(c=>!term||included.has(c.id))
  const v={id:card.id,type:'turn',position:{x:0,y:0},className:[matches.has(card.id)?'match':'',branch===card.id?'current-branch':''].join(' '),data:{card,cards,jump,rename,remove,move,editable,collapsed,count:kids.length,toggle:()=>toggle(card.id)}}
  vertices.push(v);depths.push(depth)
  heights[depth]=Math.max(heights[depth]||0,66+50*(card.questions.length+card.answers.length))
  const xs=shown.map(child=>place(child,depth+1))
  v.position.x=xs.length?(xs[0]+xs.at(-1))/2:column++*234
  if(card.parent)edges.push({id:'e'+card.id,source:card.parent,target:card.id,type:'smoothstep'})
  return v.position.x
 }
 for(const root of children.get(undefined)||[])if(!term||included.has(root.id))place(root,0)
 const ys=[0]
 for(const h of heights)ys.push(ys.at(-1)+h+58)
 vertices.forEach((v,i)=>v.position.y=ys[depths[i]])
 useEffect(()=>{
  if(!canvas)return
  const target=vertices.find(v=>v.id===(term?[...matches][0]:focus?current:vertices[0]?.id))
  if(!target)return
  const width=mapElement.current?.clientWidth||360
  const zoom=term||focus? .82 : Math.min(.88,Math.max(.45,(width-24)/Math.max(208,column*234-26)))
  const x=term||focus?(width-208*zoom)/2-target.position.x*zoom:Math.min(12,(width-208*zoom)/2-target.position.x*zoom)
  canvas.setViewport({x,y:16-target.position.y*zoom,zoom})

 },[canvas,focus,query,vertices.length===0])
 if(!vertices.length)return <main><article>{term?'没有匹配的问答':'等待聊天消息…'}</article></main>
 if(outline)return <main>{vertices.map((v,i)=><div key={v.id} style={{marginLeft:Math.min(depths[i],5)*10}}><CardPlain data={v.data}/></div>)}</main>
 return <div ref={mapElement} className="map"><ReactFlow onInit={init} nodes={vertices} edges={edges} nodeTypes={types} nodesConnectable={false} nodesDraggable={false} defaultViewport={{x:12,y:16,zoom:.82}} minZoom={.08}><Background/><Controls showInteractive={false}/></ReactFlow></div>
}
function CardPlain({data}){
 const {card,jump,rename,remove,editable}=data
 return <article className="outline-turn">{data.count>0&&<button onClick={data.toggle}>{data.collapsed?'展开':'收起'}</button>}{[...card.questions,...card.answers].map(n=><div key={n.uid}><button onClick={()=>jump(n)}>{card.questions.includes(n)?'问':'答'} · {n.label}{n.pendingTopic&&<small> · 待确认</small>}</button><button disabled={!editable} onClick={()=>rename(n)}>⋯</button>{card.answers.includes(n)&&<button disabled={!editable} onClick={()=>remove(n)}>×</button>}</div>)}</article>
}
