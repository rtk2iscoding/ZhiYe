(()=>{
const selector='[data-message-author-role="user"],[data-message-author-role="assistant"],[data-content-search-unit-key$=":user"],[data-content-search-unit-key$=":assistant"]'
let dirty=true,last='',rows=[],rev=0,changed=0
const session=crypto.randomUUID()
let scanCache=null,cachePath=''
new MutationObserver(changes=>{
 if(!changes.some(c=>c.type!=='attributes'||!['class','style'].includes(c.attributeName)||c.target.closest(selector)))return
 scanCache=null;dirty=true;changed=Date.now()
}).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['data-message-id','data-message-author-role','data-content-search-unit-key','data-turn-id','data-message-key','class','style']})
function extract(el,readBold){
 const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
 const parts=[],headings=[],listStarts=[],listItems=new Set(),boldRanges=[],weights=new WeakMap();let text='',n,prev
 while(n=walker.nextNode()){
  const p=n.parentElement
  if(!parts.length&&/^(?:Worked for|Thought for|用时|已思考)\s*[0-9分秒小时ms. ]+$/i.test(n.data.trim()))continue
  if(!n.length||p.closest('button,script,style,svg,[aria-hidden=true],.sr-only,[hidden]')||!p.getClientRects().length)continue
  const block=p.closest('li,p,h1,h2,h3,h4,h5,h6,pre,td,div')
  if(prev&&block!==prev)text+='\n'
  if(block!==prev&&block?.matches('h1,h2,h3,h4,h5,h6'))headings.push(text.length)
  if(readBold){
   const item=p.closest('ol > li')
   if(item&&!listItems.has(item)){listItems.add(item);listStarts.push(text.length)}
   if(!weights.has(p))weights.set(p,Number(getComputedStyle(p).fontWeight)>=600)
   if(weights.get(p)){
    const last=boldRanges.at(-1)
    if(last&&last[1]===text.length)last[1]+=n.length
    else boldRanges.push([text.length,text.length+n.length])
   }
  }
  prev=block;parts.push({n,start:text.length});text+=n.data
 }
 return {text,parts,headings,boldRanges,listStarts}
}
function scan(){
 if(scanCache&&cachePath===location.pathname)return scanCache
 const seen=new Map(),out=[]
 const items=document.querySelectorAll(selector)
 const fallback=!items.length
 for(const e of fallback?document.querySelectorAll('[data-conversation-transcript] > li'):items){
  if(e.parentElement.closest(selector)||!e.getClientRects().length)continue
  const unit=e.dataset.contentSearchUnitKey
  const assistant=e.querySelector('[data-assistant-markdown]')
  const role=e.dataset.messageAuthorRole||unit?.split(':').pop()||(assistant?'assistant':e.dataset.messageRole||'user')
  if(!['user','assistant'].includes(role))continue
  const el=assistant||e.querySelector('[data-markdown-text-style="assistant-message"],.markdown')||e
  const {text,parts,headings,boldRanges,listStarts}=extract(el,role==='assistant')
  if(!text.trim())continue
  let id=e.closest('[data-message-id]')?.dataset.messageId||unit||e.dataset.turnId||e.dataset.messageKey||(fallback&&e.id)
  if(!id){
   let h=2166136261
   for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619)
   id='text:'+role+':'+h
  }
  const i=seen.get(id)||0;seen.set(id,i+1)
  out.push({id:i?id+'#'+i:id,role,text,parts,...(listStarts.length?{listStarts}:{}),...(headings.length?{headings}:{}),...(boldRanges.length?{boldRanges}:{})})
 }
 cachePath=location.pathname;scanCache=out
 return out
}
function jump(q){
 const list=scan()
 let row=list.find(r=>r.id===q.id)
 if(!row){
  const normalize=text=>text.replace(/\s+/g,' ').trim()
  const saved=normalize(q.text),quote=normalize(q.quote)
  const context=normalize(q.text.slice(Math.max(0,q.start-50),q.start+q.quote.length+50))
  const exact=[],partial=[]
  for(const candidate of list){
   if(q.role&&candidate.role!==q.role)continue
   const live=normalize(candidate.text)
   if(live===saved)exact.push(candidate)
   else if(context.length>=24&&live.includes(context)&&live.includes(quote))partial.push(candidate)
  }
  const matches=exact.length?exact:partial
  if(matches.length>1)return 'ambiguous'
  row=matches[0]
 }
 if(!row)return 'missing'
 let start=q.start,end=start+q.quote.length
 if(row.text.slice(start,end)!==q.quote){
  // Map a whitespace-tolerant literal match back to offsets in the rendered DOM.
  const escaped=q.quote.trim().split(/\s+/).map(word=>word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('\\s*')
  if(!escaped)return 'changed'
  const hits=[...row.text.matchAll(new RegExp(escaped,'g'))]
  if(hits.length!==1)return hits.length?'ambiguous':'changed'
  start=hits[0].index;end=start+hits[0][0].length
 }
 if(q.id.startsWith('text:')&&list.filter(r=>r.text===q.text&&r.role===row.role).length>1)return 'ambiguous'
 const a=row.parts.find(p=>p.start+p.n.length>start),b=row.parts.find(p=>p.start+p.n.length>=end)
 if(!a||!b)return 'missing'
 const range=new Range()
 range.setStart(a.n,start-a.start);range.setEnd(b.n,end-b.start)
 const s=getSelection();s.removeAllRanges();s.addRange(range)
 a.n.parentElement.scrollIntoView({block:'center',behavior:'instant'})
 const rect=range.getClientRects()[0]
 if(rect){
  const box=scroller(),bounds=box===document.scrollingElement?{top:0,bottom:innerHeight}:box.getBoundingClientRect()
  const y=(Math.max(0,bounds.top)+Math.min(innerHeight,bounds.bottom))/2
  box.scrollBy({top:rect.top-y,behavior:'instant'})
 }
 if(CSS.highlights){const highlight=new Highlight(range);CSS.highlights.set('papermap',highlight);setTimeout(()=>{if(CSS.highlights.get('papermap')===highlight)CSS.highlights.delete('papermap')},3500)}
 return 'ok'
}
// Walk the visible transcript only. Never switch branches or edit chat messages.
let job=0
function scroller(){
 let el=document.querySelector('[data-conversation-transcript]')||document.querySelector(selector)||document.querySelector('main')
 for(;el;el=el.parentElement){
  if(el.scrollHeight>el.clientHeight+4&&/auto|scroll/.test(getComputedStyle(el).overflowY))return el
 }
 return document.scrollingElement
}
async function earlier(m){
 const token=++job,box=scroller(),original=box.scrollTop
 if(m.target){
  const id=CSS.escape(m.target.id)
  const placeholder=document.querySelector('[data-message-id="'+id+'"],[data-content-search-unit-key="'+id+'"],[id="'+id+'"]')
  if(placeholder?.getClientRects().length)placeholder.scrollIntoView({block:'center',behavior:'instant'})
 }
 const anchor=scan().find(r=>r.parts[0].n.parentElement.getBoundingClientRect().bottom>0)
 const top=anchor?.parts[0].n.parentElement.getBoundingClientRect().top
 const batches=[]
 let stable=0,previous='',result='missing',cursor=original
 // Capture messages briefly mounted before the page re-anchors at the bottom.
 let found=false
 function capture(){
  if(token!==job||location.pathname!==m.key||document.querySelector('[data-testid="stop-button"],[data-is-streaming="true"]'))return
  const batch=scan().map(({parts,...r})=>r)
  const signature=JSON.stringify(batch)
  if(signature!==previous&&batch.length){batches.push(batch);previous=signature;stable=0}
  if(!m.target&&m.query&&batch.some(r=>r.role==='user'&&r.text.toLowerCase().includes(m.query)))found=true
 }
 const watch=new MutationObserver(()=>{scanCache=null;capture()})
 watch.observe(document.querySelector('main')||document.body,{childList:true,subtree:true})
 try{
  // Retry once after delayed rendering. Keep a single cancellation token for both passes.
  for(let pass=0;pass<(m.target?2:1);pass++){
   if(pass){
    if(token!==job||location.pathname!==m.key)return {result:'cancel'}
    box.scrollTo({top:original,behavior:'instant'})
    await new Promise(resolve=>setTimeout(resolve,250))
    cursor=original;stable=0
   }
   for(let step=0;step<32;step++){
   if(token!==job||location.pathname!==m.key)return {result:'cancel'}
   if(document.querySelector('[data-testid="stop-button"],[data-is-streaming="true"]'))break
   capture()
   if(m.target){
    result=jump(m.target)
    if(result!=='missing')break
   }else if(found){result='found';break}
   // Some virtual lists re-anchor the viewport after every step.
   const stepSize=Math.max(300,box.clientHeight*.86)
   const bottom=Math.max(0,box.scrollHeight-box.clientHeight)
   const atEnd=m.target?.down?cursor>=bottom-1:cursor<=1
   if(atEnd&&++stable>=5)break
   cursor=m.target?.down
    ? Math.min(bottom,Math.max(cursor,box.scrollTop)+stepSize)
    : Math.max(0,Math.min(cursor,box.scrollTop)-stepSize)
   box.scrollTo({top:cursor,behavior:'instant'})
   await new Promise(resolve=>setTimeout(resolve,pass===0?100:240))
   }
   if(result!=='missing')break
  }
  if(token!==job||location.pathname!==m.key)return {result:'cancel'}
  if(m.target&&result==='missing')result=jump(m.target)
 }finally{
  watch.disconnect()
  if(location.pathname===m.key&&result!=='ok'){
   box.scrollTo({top:original,behavior:'instant'})
   const el=anchor?.parts[0].n.parentElement
   if(batches.length>1&&el?.isConnected)box.scrollTop+=el.getBoundingClientRect().top-top
  }
  dirty=true
 }
 return {result,batches}
}
chrome.runtime.onMessage.addListener((m,_,reply)=>{
 const key=location.pathname
 if(m.type==='cancel'){job++;reply(true);return}
 if(m.type==='earlier'){
  if(key!==m.key){reply({result:'cancel'});return}
  earlier(m).then(reply,()=>reply({result:'error'}));return true
 }
 if(m.type==='jump'){reply(key===m.key?jump(m):'missing');return}
 if(m.type!=='read')return
 if(document.querySelector('[data-testid="stop-button"],[data-is-streaming="true"]')||Date.now()-changed<450&&Date.now()-lastScan<3500){reply({key,waiting:true});return}
 if(dirty||last!==key){
  const next=scan().map(({parts,...r})=>r)
  if(last!==key||JSON.stringify(next)!==JSON.stringify(rows))rev++
  rows=next;dirty=false;last=key;lastScan=Date.now()
 }
 const stamp=session+':'+rev
 reply({key,title:document.title,stamp,rows:m.stamp===stamp?null:rows})
})
let lastScan=0
})()
