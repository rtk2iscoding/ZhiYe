import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import {build} from './logic.js'
// Optional local transcript for reproducing a specific conversation without shipping it.
const headings=['Psychological Suspense and Implicit Meanings（心理悬念与隐含意义）','Emotionally Charged Dialogue（强烈情绪对话）','Culture-specific Expressions（文化特定表达）']
const rows=process.argv[2]?JSON.parse(readFileSync(process.argv[2],'utf8')):
 ['讨论字幕','可以讨论译法。','主题用哪些比较好',headings.join('\n'),...headings.flatMap(h=>[h.split('（')[0]+'怎么写',h+'可以通过影片中的具体翻译实例展开说明。'])].map((text,i)=>({id:'m'+i,text,role:i%2?'assistant':'user'}))
const normalized=rows.map(r=>({...r,text:r.text.replace(/\\([*!.])/g,'$1').replace(/[*#]/g,'').replace(/^\d+\. /gm,'')}))
const graph=build({rows:normalized,edits:{}})
for(const i of [4,6,8])assert.equal(graph.find(n=>n.id===rows[i].id).parent,graph.find(n=>n.id===rows[2].id).uid)
const extension=path.resolve('../PaperMap')
const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,args:['--disable-extensions-except='+extension,'--load-extension='+extension]})
try{
 const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker')
 const chat=ctx.pages()[0]
 await ctx.route('https://chatgpt.com/**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><main></main>'}))
 await chat.goto('https://chatgpt.com/c/intro-test')
 await chat.evaluate(rows=>{for(const r of rows){
  const el=document.createElement('div');el.dataset.messageId=r.id;el.dataset.messageAuthorRole=r.role;el.style.whiteSpace='pre-wrap';el.textContent=r.text;document.querySelector('main').append(el)
 }},normalized)
 const panel=await ctx.newPage();await panel.goto(new URL('panel.html',sw.url()).href);await chat.bringToFront()
 await panel.locator('section .quote').nth(graph.length-1).waitFor()
 for(const i of [5,7,9]){
  const r=rows[i],idx=graph.findIndex(n=>n.id===r.id)
  // Force a React remount with a different message ID and a shifted text offset.
  await chat.evaluate(id=>{
   const el=document.querySelector('[data-message-id="'+CSS.escape(id)+'"]')
   el.dataset.messageId=id+'-new';el.prepend('  ')
  },r.id)
  const start=performance.now()
  await panel.locator('section .quote').nth(idx).click()
  await chat.waitForFunction(id=>getSelection().anchorNode?.parentElement.closest('[data-message-id]')?.dataset.messageId===id+'-new',r.id,{timeout:4000})
  assert.equal(await chat.evaluate(()=>[...CSS.highlights.get('papermap')][0].toString()),graph[idx].quote)
  console.log('PASS branch and answer',i,'click to verified highlight',Math.round(performance.now()-start),'ms')
  await chat.evaluate(id=>{document.querySelector('[data-message-id="'+CSS.escape(id+'-new')+'"]').dataset.messageId=id},r.id)
 }
 await panel.getByText('脑图',{exact:true}).click()
 const topicIds=[4,6,8].map(i=>encodeURIComponent(graph.find(n=>n.id===rows[i].id).uid))
 const source=encodeURIComponent(graph.find(n=>n.id===rows[2].id).uid)
 const coords=[]
 for(const id of topicIds){
  const edge=panel.locator('[data-id="e'+id+'"]')
  assert.ok((await edge.getAttribute('aria-label')).includes(source))
  coords.push(await panel.locator('.react-flow__node[data-id="'+id+'"]').evaluate(e=>{const m=new DOMMatrix(getComputedStyle(e).transform);return [m.e,m.f]}))
 }
 assert.equal(new Set(coords.map(c=>c[0])).size,1)
 assert.equal(new Set(coords.map(c=>c[1])).size,3)
 console.log('PASS three rendered sibling positions',coords)
 if(process.argv[2]){
  const probe='回到刚才讲人物情绪的那一点'
  const expected=graph.find(n=>n.id===rows[7].id)
  const verified=build({rows:[...normalized,{id:'implicit',role:'user',text:probe}],edits:{}}).at(-1)
  assert.equal(verified.parent,expected.uid)
  assert.match(verified.modelTopic,/emotionally charged dialogue/i)
  await chat.evaluate(text=>{
   const el=document.createElement('div')
   el.dataset.messageId='implicit';el.dataset.messageAuthorRole='user'
   el.textContent=text;document.querySelector('main').append(el)
  },probe)
  const id=encodeURIComponent(JSON.stringify(['implicit',0]))
  const rendered=panel.locator('[data-id="e'+id+'"]')
  await rendered.waitFor({state:'attached'})
  const edgeLabel=decodeURIComponent(await rendered.getAttribute('aria-label'))
  assert.ok(edgeLabel.includes(JSON.stringify([expected.id]).slice(0,-1)+','),edgeLabel)
  console.log('PASS held-out Chinese follow-up attached to the prior Emotionally Charged Dialogue reply in rendered Chrome map')
 }
}finally{await ctx.close()}
