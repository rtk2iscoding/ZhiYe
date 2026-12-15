import React,{useState,useEffect,useLayoutEffect,useRef} from 'react'
import {ReactFlow,Background,Controls,ControlButton,Handle,Position} from '@xyflow/react'
import {validMove} from './turns'
function Grip({data,node,group}){
 const {card,editable,cards,move,report}=data
 const drag=useRef(null)
 function clear(){
  drag.current?.hover?.classList.remove('drop-target')
  drag.current=null
 }
 function targetAt(e){
  const el=document.elementFromPoint(e.clientX,e.clientY)
  return {card:el?.closest('[data-turn]'),blank:el?.matches('.react-flow__pane,.map,main.turn-outline')}
 }
 function start(e){
  if(e.button!==0)return
  e.stopPropagation()
  if(!editable){report('当前会话暂时无法保存移动');return}
  try{
   e.currentTarget.setPointerCapture(e.pointerId)
   drag.current={x:e.clientX,y:e.clientY}
  }catch{report('无法开始拖拽，请重新按住抓手')}
 }
 function hover(e){
  if(!drag.current)return
  const {card:hit}=targetAt(e)
  drag.current.hover?.classList.remove('drop-target')
  if(hit&&validMove(cards,card.id,hit.dataset.turn)){
   hit.classList.add('drop-target');drag.current.hover=hit
  }
 }
 function finish(e){
  const state=drag.current
  if(!state)return
  const {card:hit,blank}=targetAt(e)
  clear()
  if(Math.hypot(e.clientX-state.x,e.clientY-state.y)<4)return
  if(!hit&&!blank){report('请拖到目标卡片或图内空白处');return}
  const to=hit?.dataset.turn??null
  if(to!==null&&!validMove(cards,card.id,to)){report('不能拖到自身或自己的子分支');return}
  move(card.id,to,node?.uid,group?.members)
 }
 return <span className={'nodrag nopan grip'+(node?' line-grip':'')} aria-label={node?'移动此条原文':'移动整张卡片'}
  title={node?'拖动此条原文':'拖动整张卡片，放到空白处设为主分支'} onPointerDown={start} onPointerMove={hover} onPointerUp={finish}
  onPointerCancel={()=>{clear();report('拖拽已取消，可重新移动')}} onLostPointerCapture={clear}>⠿</span>
}
function Card({data,outline=false}){
 const {card,jump,rename,remove,toggle,collapsed,count,editable}=data
 return <div className={'turn-card'+(outline?' outline-turn':'')} data-turn={card.id}>
 {!outline&&<Handle type="target" position={Position.Top}/>}
 <div className="turn-tools"><Grip data={data}/>
 {count>0&&<button className="nodrag" aria-expanded={!collapsed} onClick={toggle}>{collapsed?'展开':'收起'} · {count}</button>}</div>
 {card.questions.map(n=><IndexLine key={n.uid} data={data} node={n}/>)}
 {card.groups.map(g=><React.Fragment key={g.key}>
 <IndexLine data={data} node={g.node} group={g}/>
 {data.openIndexes.has(g.key)&&<div className="sentence-index nodrag nopan nowheel" aria-label="原文句子索引">
 {g.entries.map(entry=><button key={entry.start} onClick={()=>jump(entry)}>{entry.quote}</button>)}
 </div>}
 </React.Fragment>)}
 {!outline&&<Handle type="source" position={Position.Bottom}/>}</div>
}
function IndexLine({data,node:n,group}){
 const {jump,editable,rename,remove,openIndexes,toggleIndex}=data
 return <div className="turn-line">
 <Grip data={data} node={n} group={group}/><button className="nodrag turn-jump" data-source={n.uid} title={n.fullText} onClick={()=>jump(group?.target||n)}><i>{group?'答':'问'}</i><span className="turn-title">{group?.label||n.label}</span>{n.pendingTopic&&<small>待确认</small>}</button>
 {group?.entries.length>1&&<button className="nodrag" aria-expanded={openIndexes.has(group.key)} title="原文句子索引" onClick={()=>toggleIndex(group.key)}>{group.entries.length}句</button>}
 <button className="nodrag" disabled={!editable} title="编辑节点" onClick={()=>rename(n)}>⋯</button>
 {group&&<button className="nodrag" disabled={!editable} title="删除此回答" onClick={()=>remove(n)}>×</button>}
 </div>
}
const types={turn:Card}
export default function TurnMap({tree,branch,fold,toggle,jump,rename,remove,move,report,editable,active,focus,query,outline}){
 const [canvas,init]=useState(null)
 const [openIndexes,setIndexes]=useState(()=>new Set())
 function toggleIndex(key){setIndexes(old=>{const next=new Set(old);if(next.has(key))next.delete(key);else next.add(key);return next})}
 const mapElement=useRef(null),outlineElement=useRef(null),foldAnchor=useRef(null)
 const {cards,owner}=tree,children=new Map(),vertices=[],edges=[]
 const matches=new Set(),included=new Set()
 const term=query.trim().toLowerCase()
 for(const card of cards.values()){
  if(!children.has(card.parent))children.set(card.parent,[])
  children.get(card.parent).push(card)
  if(!term)continue
  const hit=node=>(node.label+' '+(node.quote||'')).toLowerCase().includes(term)
  if(card.questions.some(hit)||card.groups.some(g=>hit(g)||g.entries.some(e=>e.quote.toLowerCase().includes(term)))){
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
  // Supply the initial geometry when a saved view remounts, before ResizeObserver fires.
  const indexHeight=card.groups.filter(g=>openIndexes.has(g.key)).length*168
  const width=286,height=45+46*(card.questions.length+card.groups.length)+indexHeight
  const handles=[{type:'target',position:Position.Top,x:width/2-3,y:-3,width:6,height:6},
   {type:'source',position:Position.Bottom,x:width/2-3,y:height-3,width:6,height:6}]
  const v={id:card.id,type:'turn',width,height,handles,position:{x:0,y:0},className:[matches.has(card.id)?'match':'',branch===card.id?'current-branch':''].join(' '),data:{card,cards,openIndexes,toggleIndex,jump,rename,remove,move,report,editable,collapsed,count:kids.length,toggle:event=>toggleAt(card.id,event.currentTarget)}}
  vertices.push(v);depths.push(depth)
  heights[depth]=Math.max(heights[depth]||0,height+24)
  const xs=shown.map(child=>place(child,depth+1))
  v.position.x=xs.length?(xs[0]+xs.at(-1))/2:column++*312
  if(card.parent)edges.push({id:'e'+card.id,source:card.parent,target:card.id,type:'smoothstep'})
  return v.position.x
 }
 for(const root of children.get(undefined)||[])if(!term||included.has(root.id))place(root,0)
 const ys=[0]
 for(const h of heights)ys.push(ys.at(-1)+h+58)
 vertices.forEach((v,i)=>v.position.y=ys[depths[i]])
 function fitMap(){
  if(!canvas||!mapElement.current||!vertices.length)return
  const box=mapElement.current
  const left=Math.min(...vertices.map(v=>v.position.x)),right=Math.max(...vertices.map(v=>v.position.x+v.width))
  const bottom=Math.max(...vertices.map(v=>v.position.y+v.height))
  const zoom=Math.max(.15,Math.min(1,(box.clientWidth-32)/(right-left),(box.clientHeight-32)/bottom))
  canvas.setViewport({zoom,x:(box.clientWidth-(right-left)*zoom)/2-left*zoom,y:(box.clientHeight-bottom*zoom)/2})
 }
 function toggleAt(id,button){
  const rect=button.closest('[data-turn]').getBoundingClientRect()
  foldAnchor.current={id,outline,folded:!fold.includes(id),x:rect.left,y:rect.top}
  toggle(id)
 }
 useLayoutEffect(()=>{
  const a=foldAnchor.current
  if(!a||a.outline!==outline||fold.includes(a.id)!==a.folded)return
  foldAnchor.current=null
  if(outline){
   const box=outlineElement.current
   const card=box?.querySelector('[data-turn="'+CSS.escape(a.id)+'"]')
   if(!card)return
   const desired=box.scrollTop+card.getBoundingClientRect().top-a.y
   const extra=desired-(box.scrollHeight-box.clientHeight)
   if(extra>0)box.style.paddingBottom=(parseFloat(getComputedStyle(box).paddingBottom)+Math.ceil(extra))+'px'
   box.scrollTop=desired
  }else if(canvas&&mapElement.current){
   const vertex=vertices.find(v=>v.id===a.id)
   if(!vertex)return
   const rect=mapElement.current.getBoundingClientRect(),{zoom}=canvas.getViewport()
   // The measured card is inside the node's one-pixel border.
   canvas.setViewport({zoom,x:a.x-rect.left-(vertex.position.x+1)*zoom,y:a.y-rect.top-(vertex.position.y+1)*zoom})
  }
 },[fold,outline,canvas])
 useEffect(()=>{
  if(!canvas)return
  const target=vertices.find(v=>v.id===(term?[...matches][0]:focus?current:vertices[0]?.id))
  if(!target)return
  const width=mapElement.current?.clientWidth||360
  const zoom=term||focus? .82 : Math.min(.88,Math.max(.45,(width-24)/Math.max(286,column*312-26)))
  const x=term||focus?(width-286*zoom)/2-target.position.x*zoom:Math.min(12,(width-286*zoom)/2-target.position.x*zoom)
  canvas.setViewport({x,y:16-target.position.y*zoom,zoom})

 },[canvas,focus,query,vertices.length===0])
 if(!vertices.length)return <main><article>{term?'没有匹配的问答':'等待聊天消息…'}</article></main>
 if(outline)return <main ref={outlineElement} className="turn-outline">{vertices.map((v,i)=><div key={v.id} style={{marginLeft:Math.min(depths[i],5)*10}}><Card data={v.data} outline/></div>)}</main>
 return <div ref={mapElement} className="map"><ReactFlow onInit={init} nodes={vertices} edges={edges} nodeTypes={types} nodesConnectable={false} nodesDraggable={false} defaultViewport={{x:12,y:16,zoom:.82}} minZoom={.15} maxZoom={2} zoomOnScroll panOnScroll={false} preventScrolling><Background/><Controls showInteractive={false} showFitView={false}><ControlButton title="适应视图" aria-label="适应视图" onClick={fitMap}>⛶</ControlButton></Controls></ReactFlow></div>
}
