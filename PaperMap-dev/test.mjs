import {chromium} from 'playwright'
import path from 'node:path'
import assert from 'node:assert/strict'
import {build,merge} from './logic.js'
const extension=path.resolve('../PaperMap')
const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,args:['--disable-extensions-except='+extension,'--load-extension='+extension]})
try{
 const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:6000})
 const base=new URL(sw.url()).origin.replace('null','chrome-extension://'+new URL(sw.url()).host)
 console.log('Chrome',ctx.browser()?.version(),sw.url(),await sw.evaluate(()=>chrome.sidePanel.getPanelBehavior()))
 const chat=ctx.pages()[0]
 const html='<main><div data-content-search-unit-key="A:0:user">检测率差异。重复句。重复句。</div><div data-content-search-unit-key="A:2:assistant"><p data-markdown-text-style="assistant-message">第一段<strong>回复</strong>。</p></div><div data-message-id="B" data-message-author-role="user">另外，研究地区收入。</div><div data-message-id="C" data-message-author-role="user">第一个方向先放下。</div></main>'
 await ctx.route('https://chatgpt.com/**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><title>检测率与地区差异</title>'+html}))
 await chat.goto('https://chatgpt.com/c/test')
 const p=await ctx.newPage()
 p.on('pageerror',e=>console.error(e.message));p.on('console',m=>{if(m.type()==='error')console.error(m.text())})
 await p.setViewportSize({width:380,height:750})
 await p.goto(base+'/panel.html');await chat.bringToFront()
 p.setDefaultTimeout(5500)
 const click=s=>p.getByText(s,{exact:true}).click()
 const expect=async s=>p.getByText(s,{exact:true}).first().waitFor()
 try{
 await expect('4 / 4 条消息')
 console.log(await p.locator('body').innerText())
 await p.locator('.turn-jump').nth(2).click()
 await expect('已选中原句')
 assert.deepEqual(await chat.evaluate(()=>[getSelection().anchorOffset,getSelection().toString()]),[10,'重复句。'])
 await p.locator('.turn-jump').nth(3).click()
 assert.equal(await chat.evaluate(()=>getSelection().toString()),'第一段回复。')
 await p.getByTitle('编辑节点').nth(2).click()
 await p.locator('aside input').fill('案例二');await click('保存');await p.locator('aside').waitFor({state:'hidden'})
 await p.reload();await chat.bringToFront();await expect('4 / 4 条消息')
 await p.locator('.turn-jump').filter({hasText:'案例二'}).waitFor()
 await p.locator('.react-flow__node').first().waitFor();console.log('graph nodes',await p.locator('.react-flow__node').count());assert.equal(await p.locator('.react-flow__node').count(),3)
 await p.locator('.react-flow__node').first().locator('.turn-jump').first().click();await expect('已选中原句')
 await chat.waitForFunction(()=>getSelection().toString()==='检测率差异。',null,{timeout:3500})
 assert.equal(await p.locator('.cached,.full').count(),0)
 
 await click('大纲')
 await chat.evaluate(()=>document.querySelector('main').firstElementChild.remove())
 await expect('3 / 4 条消息')
 await p.locator('.outline-turn .turn-jump').first().click();await p.getByText('未找到原文，查找已结束',{exact:true}).waitFor({timeout:12000})
 assert.equal(await p.locator('.cached,.full').count(),0)
 await chat.evaluate(()=>document.querySelector('main').insertAdjacentHTML('beforeend','<div data-message-id="D" data-message-author-role="user">回到第一个方向。</div>'))
 await expect('4 / 5 条消息')
 await chat.goto('https://chatgpt.com/share/second');await expect('4 / 4 条消息')
 assert.doesNotMatch(await p.locator('#root').innerText(),/案例二/)
 await click('管理');const dl=p.waitForEvent('download');await click('导出 JSON');console.log('backup',(await dl).suggestedFilename())
 const download=await dl
 p.on('dialog',d=>d.accept())
 await click('清除本地记录');await expect('已清除并暂停采集');await click('继续采集');await expect('4 / 4 条消息')
 await p.locator('#file').setInputFiles(await download.path())
 await expect('已保存到本机')
 await chat.evaluate(()=>document.querySelector('main').innerHTML=Array.from({length:180},(_,i)=>'<div data-message-id="long'+i+'" data-message-author-role="'+(i%2?'assistant':'user')+'">另外，研究变量'+i+'。</div>').join(''))
 await expect('180 / 184 条消息')
 await p.reload();await chat.bringToFront();await expect('180 / 184 条消息')
 await p.getByText('大纲',{exact:true}).click()
 await chat.evaluate(()=>Array.from(document.querySelectorAll('main div')).slice(0,160).forEach(e=>e.remove()))
 await expect('20 / 184 条消息')
 await chat.evaluate(()=>{
  const main=document.querySelector('main')
  main.style.cssText='height:350px;overflow:auto'
  for(const e of main.children)e.style.height='80px'
  main.scrollTop=1100
  window.attempts=0;window.positions=[]
  main.addEventListener('scroll',()=>{
   window.positions.push(main.scrollTop)
   if(main.scrollTop===0&&++window.attempts===2&&!main.querySelector('[data-message-id="long0"]')){
    main.insertAdjacentHTML('afterbegin','<div data-message-id="long0" data-message-author-role="user">另外，研究变量0。</div>')
   }
  })
 })
 await p.locator('.outline-turn .turn-jump').filter({hasText:'另外，研究变量0。'}).click()
 await chat.waitForFunction(()=>getSelection().toString()==='另外，研究变量0。',null,{timeout:12000})
 assert.equal(await p.locator('.cached,.full').count(),0)
 assert.equal(await chat.evaluate(()=>CSS.highlights.has('papermap')),true)
 assert.equal(await chat.evaluate(()=>window.attempts),2)
 const positions=await chat.evaluate(()=>window.positions)
 console.log('Scroll trace:',positions)
 assert.ok(positions.some((v,i)=>i>0&&v>0&&v<positions[i-1]))
 await p.getByText('停止查找',{exact:true}).waitFor({state:'hidden'})
 // Start both searches at the same middle node. Keep slot heights while unmounting the targets.
 const middle=()=>p.locator('.outline-turn .turn-jump').filter({hasText:'另外，研究变量170。'}).click()
 for(const [target,sign] of [[163,-1],[177,1]]){
  await middle()
  await chat.waitForFunction(()=>getSelection().toString()==='另外，研究变量170。')
  const before=await chat.evaluate(({target,sign})=>{
   const box=document.querySelector('main'),slot=box.querySelector('[data-message-id="long'+target+'"]')
   const text=slot.textContent,role=slot.dataset.messageAuthorRole,start=box.scrollTop
   slot.removeAttribute('data-message-author-role');slot.textContent=''
   window.directionTrace=[]
   function mount(){
    const delta=box.scrollTop-start
    window.directionTrace.push(delta)
    if(delta*sign<100)return
    slot.dataset.messageAuthorRole=role;slot.textContent=text
    box.removeEventListener('scroll',mount)
   }
   box.addEventListener('scroll',mount)
   return start
  },{target,sign})
  const quote='另外，研究变量'+target+'。'
  await p.locator('.outline-turn .turn-jump').filter({hasText:quote}).click()
  await chat.waitForFunction(quote=>getSelection().toString()===quote,quote,{timeout:12000})
  const state=await chat.evaluate(()=>{
   const rect=getSelection().getRangeAt(0).getBoundingClientRect(),box=document.querySelector('main')
   const bounds=box.getBoundingClientRect()
   return {y:box.scrollTop,visible:rect.top>=bounds.top&&rect.bottom<=bounds.bottom,marked:[...CSS.highlights.get('papermap')][0].toString(),trace:window.directionTrace}
  })
  assert.ok((state.y-before)*sign>0&&state.visible)
  assert.equal(state.marked,quote)
  assert.equal(Math.sign(state.trace.find(v=>v!==0)),sign)
  console.log('PASS from 170 to',target,before,'->',state.y,quote)
  await p.getByText('停止查找',{exact:true}).waitFor({state:'hidden'})
 }
 console.log('PASS direct graph, automatic scroll + highlight, missing message without preview')
 console.log('PASS Chrome long chat, isolation, clear, resume')
 if(process.env.LIVE){
  await ctx.unrouteAll()
  try{
   await chat.goto('https://chatgpt.com/share/6b1bf82e-51a4-83ec-9302-7d3997fc619d',{waitUntil:'domcontentloaded',timeout:25000})
   await chat.getByText('下载 PaperMap-Chrome-v0.1.zip',{exact:true}).waitFor({timeout:20000})
   await p.getByText('8 / 8 条消息',{exact:true}).waitFor({timeout:9000})
   await p.locator('.outline-turn .turn-jump').first().locator('.turn-jump').first().click();await expect('已选中原句')
   console.log('LIVE PASS',await chat.evaluate(()=>getSelection().toString().slice(0,30)))
  }catch(err){console.log('LIVE unavailable',err.message.slice(0,160),await chat.title(),(await p.locator('body').innerText()).slice(0,140))}
 }
 }catch(e){console.error(await p.locator('body').innerText());throw e}
}finally{await ctx.close()}
