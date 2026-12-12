import assert from 'node:assert/strict'
import path from 'node:path'
import {chromium} from 'playwright'

const dir=path.resolve('../PaperMap')
const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,args:['--disable-extensions-except='+dir,'--load-extension='+dir]})
try{
 const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker')
 const chat=ctx.pages()[0],p=await ctx.newPage()
 await ctx.route('https://chatgpt.com/**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><main></main>'}))
 await chat.goto('https://chatgpt.com/c/matrix')
 const append=rows=>chat.evaluate(rows=>{for(const [i,role,text] of rows){
  const e=document.createElement('p');e.dataset.messageId='m'+i;e.dataset.messageAuthorRole=role;e.textContent=text;document.querySelector('main').append(e)
 }},rows)
 await append(['先做第一版。','研究背景。','修改标题。','标题说明。','加入样本。','抽样细节。','切换到第二版。','第二版提纲。','展开结尾。','实践意义。','更新引用。','引文细节。'].map((s,i)=>[i,i%2?'assistant':'user',s]))
 await p.addInitScript(()=>{
  const query=chrome.tabs.query.bind(chrome.tabs)
  chrome.tabs.query=filter=>filter.active?query({currentWindow:true,url:'https://chatgpt.com/*'}):query(filter)
 })
 await p.setViewportSize({width:850,height:1000});await p.goto(new URL('panel.html',worker.url()).href)
 const click=s=>p.getByRole('button',{name:s,exact:true}).click()
 const card=id=>p.locator('[data-turn="'+id+'"]')
 const edit=async(id,line=0)=>card(id).getByTitle('编辑节点').nth(line).click()
 const accept=async()=>{await click('保存');await p.locator('aside').waitFor({state:'hidden'})}
 const savedDoc=()=>p.evaluate(async()=>{
  const request=indexedDB.open('papermap')
  const db=await new Promise((ok,fail)=>{request.onsuccess=()=>ok(request.result);request.onerror=fail})
  try{
   const read=db.transaction('maps').objectStore('maps').get('/c/matrix')
   return await new Promise((ok,fail)=>{read.onsuccess=()=>ok(read.result);read.onerror=fail})
  }finally{db.close()}
 })
 await p.getByText('12 / 12 条消息',{exact:true}).waitFor()
 await click('大纲');await p.locator('.turn-outline').waitFor();await edit('m0',1)
 await p.getByLabel('节点标题').fill('语料背景')
 await p.evaluate(()=>{
  const put=IDBObjectStore.prototype.put
  IDBObjectStore.prototype.put=function(value,...rest){
   if(Object.values(value.titles||{}).some(t=>t.label==='语料背景')){
    IDBObjectStore.prototype.put=put;throw new DOMException('模拟配额不足','QuotaExceededError')
   }
   return put.call(this,value,...rest)
  }
 })
 await click('保存');await p.getByRole('alert').waitFor()
 assert.equal((await savedDoc()).titles,undefined)
 await click('重试保存');await p.locator('aside').waitFor({state:'hidden'})
 await card('m0').locator('.turn-title').filter({hasText:'语料背景'}).waitFor()
 await click('V1');await p.locator('.branchbar strong').filter({hasText:'V1 · 抽样细节'}).waitFor();await append([[12,'user','补充结论。']]);await card('m12').waitFor()
 await edit('m8');await p.locator('aside select').first().selectOption('')
 await p.getByPlaceholder('例如 2').fill('3');await accept()
 await edit('m2');await p.locator('aside').getByText('从此处继续').click()
 await p.locator('aside').waitFor({state:'hidden'})
 await p.locator('.branchbar strong').filter({hasText:'V1 · 修改标题'}).waitFor()
 await append([[13,'user','再改题目。']]);await card('m13').waitFor()
 p.on('dialog',d=>d.accept())
 await card('m10').getByTitle('删除此回答').click()
 await card('m10').getByTitle('删除此回答').waitFor({state:'hidden'})
 await p.evaluate(()=>{
  const put=IDBObjectStore.prototype.put
  IDBObjectStore.prototype.put=function(v,...args){
   if(v.branchParents?.m4==='m6'){
    IDBObjectStore.prototype.put=put;throw Error('模拟拖拽写入失败')
   }
   return put.call(this,v,...args)
  }
 })
 await card('m4').locator('.turn-tools .grip').dragTo(card('m6'))
 await p.getByRole('alert').waitFor();assert.equal((await savedDoc()).branchParents?.m4,undefined)
 await click('重试保存');await p.getByRole('alert').waitFor({state:'hidden'})
 await card('m6').getByRole('button',{name:/收起/}).click()
 await card('m4').waitFor({state:'hidden'})
 // Fail capture once and unmount the message before retry. The captured batch must survive.
 await p.evaluate(()=>{
  const put=IDBObjectStore.prototype.put
  IDBObjectStore.prototype.put=function(v,...args){
   if(v.rows.at(-1)?.id==='m14'){
    IDBObjectStore.prototype.put=put;throw Error('模拟采集写入失败')
   }
   return put.call(this,v,...args)
  }
 })
 await append([[14,'assistant','保留采集失败时的回复。']])
 await p.getByRole('status').filter({hasText:'同步失败'}).waitFor()
 await chat.locator('[data-message-id=m14]').evaluate(e=>e.remove())
 await p.getByText('14 / 15 条消息',{exact:true}).waitFor()
 await append(Array.from({length:165},(_,k)=>[k+15,k%2?'assistant':'user','校对段落'+(k+15)+'。']))
 await p.getByText('179 / 180 条消息',{exact:true}).waitFor()
 await click('提示词');await p.getByRole('button',{name:'提示词',pressed:true}).waitFor()
 const before=await savedDoc(),uid=id=>JSON.stringify([id,0])
 assert.equal(before.titles[uid('m1')].label,'语料背景')
 assert.equal(before.branchParents.m4,'m6');assert.ok(before.mapFold.includes('m6'))
 assert.equal(before.edits[uid('m8')].branch,'3');assert.equal(before.removedAnswers.m11,true)
 assert.equal(before.continueAfter.m11.uid,uid('m5'));assert.equal(before.continueAfter.m12.uid,uid('m2'))
 await chat.evaluate(()=>[...document.querySelectorAll('main p')].slice(0,-10).forEach(e=>e.remove()))
 await p.reload();await p.getByText('10 / 180 条消息',{exact:true}).waitFor()
 const after=await savedDoc()
 for(const key of ['rows','titles','branchParents','mapFold','edits','removedAnswers','continueAfter','ui'])assert.deepEqual(after[key],before[key],key)
 await p.getByRole('button',{name:'提示词',pressed:true}).waitFor()
 await click('思路图');await p.getByText('脑图',{exact:true}).waitFor()
 await card('m0').locator('.turn-title').filter({hasText:'语料背景'}).waitFor()
 await card('m6').getByRole('button',{name:/展开/}).click();await card('m4').waitFor()
 console.log('PASS persistence matrix, retry of rejected edit and transient capture, 180 saved messages with only 10 mounted, restored outline and tab')
}finally{await ctx.close()}
