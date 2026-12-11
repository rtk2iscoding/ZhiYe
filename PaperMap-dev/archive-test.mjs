import {chromium} from 'playwright'
import path from 'node:path'
import assert from 'node:assert/strict'
const extension=path.resolve('../PaperMap')
const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,args:['--disable-extensions-except='+extension,'--load-extension='+extension]})
try{
 const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:8000})
 const base='chrome-extension://'+new URL(sw.url()).host
 const chat=ctx.pages()[0],p=await ctx.newPage()
 p.setDefaultTimeout(10000)
 p.on('pageerror',e=>console.error(e.message))
 const first='最早的提示词：调查样本。\n请保留编号 A-091。'
 const html='<style>main{height:400px;overflow:auto}main div{height:90px;white-space:pre-wrap}</style><main>'+Array.from({length:180},(_,i)=>'<div data-message-author-role="'+(i%2?'assistant':'user')+'" data-message-id="m'+i+'">'+(i?'第'+i+'条内容。':first)+'</div>').join('')+'</main>'
 await ctx.route('https://chatgpt.com/**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><title>论文选题与样本设计</title>'+html}))
 await chat.goto('https://chatgpt.com/c/a')
 await p.setViewportSize({width:390,height:720})
 await p.goto(base+'/panel.html');await chat.bringToFront()
 const click=s=>p.getByText(s,{exact:true}).first().click()
 const see=s=>p.getByText(s,{exact:true}).first().waitFor()
 const search=s=>p.locator('input[type=search]').fill(s)
 const scroll=()=>chat.evaluate(()=>document.querySelector('main').scrollTop)
 try{
 await see('180 / 180 条消息')
 await chat.evaluate(()=>{document.querySelector('[data-message-id=m2]').textContent='修改后的版本。'})
 await p.locator('.quote').filter({hasText:'修改后的版本'}).first().waitFor()
 await chat.evaluate(()=>{const box=document.querySelector('main');[...box.children].slice(0,160).forEach(el=>el.remove());box.scrollTop=1100})
 await see('20 / 180 条消息')
 await p.reload();await chat.bringToFront();await see('20 / 180 条消息')
 const before=await scroll()
 await click('提示词');await search('a-091')
 assert.equal(await p.locator('article .full').innerText(),first)
 assert.equal(await scroll(),before)
 assert.equal(await chat.locator('[data-message-id=m0]').count(),0)
 await p.screenshot({path:'../screenshots/提示词检索.png'})
 console.log('PASS cached full prompt after reload, scroll',before,await scroll())
 await click('管理');await click('暂停采集')
 await ctx.grantPermissions(['clipboard-read','clipboard-write'])
 await p.bringToFront();await click('复制全文');await see('已复制')
 assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),first)
 await chat.bringToFront();await click('继续采集');await click('管理')
 await click('历史版本');await search('第2条')
 assert.equal(await p.locator('article .full').first().innerText(),'第2条内容。')
 await click('查看当前版本');await see('修改后的版本。')
 assert.equal(await scroll(),before)
 console.log('PASS clipboard and previous version, scroll unchanged')
 await click('提示词');await search('A-091')
 await chat.evaluate(text=>{
  const box=document.querySelector('main')
  box.addEventListener('scroll',()=>{
   if(box.scrollTop<400&&!document.getElementById('old')){
    const div=document.createElement('div')
    div.id='old';div.dataset.messageId='m0';div.dataset.messageAuthorRole='user';div.textContent=text;box.prepend(div)
   }
  })
 },first)
 await click('定位原文');await chat.waitForFunction(text=>getSelection().toString()===text,first,{timeout:15000})
 await p.getByText('停止查找',{exact:true}).waitFor({state:'hidden'})
 assert.equal(await chat.evaluate(()=>getSelection().toString()),first)
 console.log('PASS automatic locate')
 await chat.evaluate(()=>{
  const box=document.querySelector('main');box.scrollTop=1200
  box.addEventListener('scroll',()=>{
   if(box.scrollTop<300&&!document.getElementById('extra')){
    box.insertAdjacentHTML('afterbegin','<div id="extra" data-message-id="extra" data-message-author-role="user">从未缓存的蓝鲸实验</div>')
   }
  })
 })
 await search('蓝鲸');await click('补载更早消息')
 await p.locator('article .full').filter({hasText:'蓝鲸'}).waitFor()
 console.log('PASS uncached backfill')
 await chat.goto('https://chatgpt.com/c/different')
 await see('180 / 180 条消息')
 assert.doesNotMatch(await p.locator('main').innerText(),/蓝鲸/)
 console.log('PASS isolation')
 }catch(e){console.error((await p.locator('body').innerText()).slice(0,420));throw e}
}finally{await ctx.close()}
