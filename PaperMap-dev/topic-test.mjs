import {chromium} from 'playwright'
import path from 'node:path'
import assert from 'node:assert/strict'
import {build} from './logic.js'
const texts=['主话题 A：怎样分析恐怖电影字幕？','可以从两个方向展开。\n1. 心理描写：角色的内心变化\n2. 情绪表达：台词的情感强度','先聊心理描写。','先看角色的措辞。','能举个例子吗？','举一个回避回答的例子。','另外，如何标注？','可以按句标注。','现在展开情绪表达。','看语气的强弱。','具体怎么比较？','比较两组译文。','回到心理描写。','继续细化标注。']
const messages=texts.map((text,i)=>({id:'m'+i,role:i%2?'assistant':'user',text}))
const expected=[null,0,0,2,3,4,5,6,0,8,9,10,7,12]
function check(rows,parents){
 const nodes=build({rows,edits:{}})
 assert.deepEqual(nodes.map(n=>n.parent),parents.map(i=>i===null?undefined:nodes[i].uid))
}
check(messages,expected)
check(['主话题 A 提出 B 和 C 两个方向。','先聊 B。','具体呢？','现在聊 C。','继续。','回到 B。'].map((text,i)=>({id:String(i),role:'user',text})),[null,0,1,0,3,2])
const extension=path.resolve('../PaperMap')
const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,args:['--disable-extensions-except='+extension,'--load-extension='+extension]})
try{
 const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker')
 const chat=ctx.pages()[0], panel=await ctx.newPage()
 await ctx.route('https://chatgpt.com/**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><main></main>'}))
 await chat.goto('https://chatgpt.com/c/topic-test')
 await panel.goto(new URL('panel.html',sw.url()).href)
 await chat.bringToFront()
 for(const batch of [messages.slice(0,8),messages.slice(8,12),messages.slice(12)]){
  await chat.evaluate(batch=>{for(const r of batch){
   const div=document.createElement('div');div.dataset.messageId=r.id;div.dataset.messageAuthorRole=r.role
   div.style.whiteSpace='pre-wrap';div.textContent=r.text;document.querySelector('main').append(div)
  }},batch)
  const last=batch.at(-1)
  await panel.locator('.quote').filter({hasText:last.text}).first().waitFor()
 }
 await panel.reload();await chat.bringToFront()
 await panel.getByText('脑图',{exact:true}).click()
 const edges=panel.locator('.react-flow__edge')
 await edges.nth(expected.length-2).waitFor({state:'attached'})
 const key=i=>encodeURIComponent(JSON.stringify(['m'+i,0]))
 for(let i=1;i<expected.length;i++){
  const element=panel.locator('[data-id="'+('e'+key(i))+'"]')
  // React Flow exposes source and target in its accessible edge label.
  const label=await element.getAttribute('aria-label')
  assert.ok(label?.includes(key(expected[i]))&&label.includes(key(i)),label)
 }
 console.log('PASS Chrome rendered all 13 expected edges after incremental capture and reload: B and C share A; B resumes at m7')
}finally{await ctx.close()}
