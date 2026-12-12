import {chromium} from 'playwright'
import path from 'node:path'
import assert from 'node:assert/strict'
const dir=path.resolve('../PaperMap')
const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,args:['--disable-extensions-except='+dir,'--load-extension='+dir]})
try{
 const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker')
 const chat=ctx.pages()[0],p=await ctx.newPage()
 await p.addInitScript(()=>{
  // A real side panel keeps the conversation tab active throughout interaction.
  const query=chrome.tabs.query.bind(chrome.tabs)
  chrome.tabs.query=async filter=>filter.active?query({currentWindow:true,url:'https://chatgpt.com/*'}):query(filter)
 })
 const text=['A 有哪些研究方向？','两个方向：心理描写和情绪表达。','先聊心理描写。','用停顿表达犹豫。','如何标注？','标注停顿时长。','转到情绪表达。','对比情绪强度。']
 await ctx.route('https://chatgpt.com/**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><main>'+text.map((s,i)=>'<div data-message-id="m'+i+'" data-message-author-role="'+(i%2?'assistant':'user')+'">'+s+'</div>').join('')+'</main>'}))
 await chat.goto('https://chatgpt.com/c/map')
 await p.setViewportSize({width:850,height:1100})
 await p.goto(new URL('panel.html',worker.url()).href);await p.bringToFront()
 const card=id=>p.locator('[data-turn="'+id+'"]')
 const edge=async(child,parent)=>{
  const e=p.locator('.react-flow__edge[data-id="e'+child+'"]')
  await p.waitForFunction(([child,parent])=>document.querySelector('.react-flow__edge[data-id="e'+child+'"]')?.getAttribute('aria-label')?.includes('from '+parent+' to '+child),[child,parent],{timeout:5000})
 }
 const count=async n=>p.waitForFunction(n=>document.querySelectorAll('.turn-card').length===n,n,{timeout:7000})
 await count(4)
 await edge('m2','m0');await edge('m6','m0');await edge('m4','m2')
 const coords=await p.locator('.react-flow__node').evaluateAll(es=>Object.fromEntries(es.map(e=>{const m=new DOMMatrix(getComputedStyle(e).transform);return [e.dataset.id,[m.e,m.f]]})))
 assert.equal(coords.m2[1],coords.m6[1]);assert.ok(coords.m0[1]<coords.m2[1]&&coords.m2[1]<coords.m4[1])
 assert.notEqual(coords.m2[0],coords.m6[0])
 async function stableFold(id){
  const c=card(id),before=await c.boundingBox()
  for(const name of [/收起/,/展开/]){
   await c.getByRole('button',{name}).click()
   await c.getByRole('button',{name:name.source==='收起'?/展开/:/收起/}).waitFor()
   await p.waitForFunction(([id,x,y])=>{
    const r=document.querySelector('[data-turn="'+id+'"]').getBoundingClientRect()
    return Math.abs(r.x-x)<=1&&Math.abs(r.y-y)<=1
   },[id,before.x,before.y],{timeout:2000})
  }
 }
 await stableFold('m0')
 await p.getByText('大纲',{exact:true}).click();await p.locator('.turn-outline').waitFor()
 await p.locator('.turn-outline').evaluate(e=>{e.style.maxHeight='230px';e.scrollTop=115})
 assert.ok(await p.locator('.turn-outline').evaluate(e=>e.scrollTop)>0)
 await stableFold('m2')
 await p.getByText('脑图',{exact:true}).click();await edge('m4','m2')
 console.log('PASS fold/unfold anchor within 1 CSS pixel in map and scrolled outline')
 await card('m2').getByText('用停顿表达犹豫。',{exact:false}).click()
 await chat.waitForFunction(()=>getSelection().toString()==='用停顿表达犹豫。')
 await card('m2').getByText('先聊心理描写。',{exact:false}).click()
 await chat.waitForFunction(()=>getSelection().toString()==='先聊心理描写。')
 await card('m2').getByRole('button',{name:/收起/}).click();await count(3)
 await p.reload();await p.bringToFront();await count(3)
 await card('m2').getByRole('button',{name:/展开/}).click();await count(4)
 await card('m4').locator('.turn-tools .grip').dragTo(card('m6'));await edge('m4','m6')
 await card('m6').locator('.turn-tools .grip').dragTo(card('m4'));await edge('m4','m6')
 p.on('dialog',d=>d.accept())
 await card('m6').getByTitle('删除此回答').click()
 await card('m6').getByTitle('删除此回答').waitFor({state:'hidden'})
 await p.reload();await p.bringToFront();await count(4);await edge('m4','m6')
 assert.equal(await card('m6').locator('.turn-jump').count(),1)
 assert.equal(await chat.getByText(text[7],{exact:true}).count(),1)
 await p.getByText('全部收起',{exact:true}).click();await count(1)
 await p.getByText('全部展开',{exact:true}).click();await count(4)
 await card('m6').getByRole('button',{name:/收起/}).click();await count(3)
 await card('m2').locator('.turn-tools .grip').dragTo(card('m6'))
 await edge('m2','m6');await count(4)
 await card('m6').locator('.turn-tools .grip').dragTo(card('m2'))
 await p.getByRole('status').filter({hasText:'自己的子分支'}).waitFor()
 await p.getByText('大纲',{exact:true}).click()
 await card('m2').locator('.line-grip').last().dragTo(card('m4'))
 await card('m4').getByTitle('用停顿表达犹豫。',{exact:true}).waitFor()
 await p.getByText('脑图',{exact:true}).click()
 await p.locator('.react-flow__pane').waitFor()
 await card('m4').locator('.turn-tools .grip').dragTo(p.locator('.react-flow__pane'),{targetPosition:{x:10,y:10}})
 await p.waitForFunction(()=>document.querySelector('[aria-label="当前分支"] option:checked')?.value==='m4')
 await p.reload();await p.bringToFront();await count(4)
 assert.equal(await p.locator('.react-flow__edge[data-id="em4"]').count(),0)
 await card('m4').getByTitle('用停顿表达犹豫。',{exact:true}).waitFor()
 console.log('PASS 8 messages → 4 cards; vertical siblings; both anchors; fold persists; drag persisted; cycle rejected; deletion persisted; source and descendants retained')
}finally{await ctx.close()}
