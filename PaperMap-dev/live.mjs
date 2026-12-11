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
 const p=await ctx.newPage()
 p.on('pageerror',e=>console.error(e.message));p.on('console',m=>{if(m.type()==='error')console.error(m.text())})
 await p.setViewportSize({width:380,height:750})
 await p.goto(base+'/panel.html');await chat.bringToFront()
 p.setDefaultTimeout(5500)
 const click=s=>p.getByText(s,{exact:true}).click()
 const expect=async s=>p.getByText(s,{exact:true}).first().waitFor()

 await chat.goto('https://chatgpt.com/share/6b1bf82e-51a4-83ec-9302-7d3997fc619d',{waitUntil:'domcontentloaded',timeout:40000})
 await chat.getByText('下载 PaperMap-Chrome-v0.1.zip',{exact:true}).waitFor({timeout:30000})

 const q=p.locator('.quote').filter({hasText:'那你帮我做一个'})
 await q.waitFor({timeout:15000})
 await q.click()
 await expect('已选中原句')
 const selected=await chat.evaluate(()=>getSelection().toString())
 assert.match(selected,/那你帮我做一个/)
 console.log('LIVE selected',selected)
 await p.screenshot({path:'../screenshots/枝页-实测.png'})
 await chat.locator('[data-conversation-transcript] > li').first().evaluate(el=>el.scrollIntoView({block:'start'})).catch(()=>{})
 try{await p.locator('.quote').filter({hasText:'这个要怎么实现'}).first().waitFor({timeout:10000})}catch{}
 console.log((await p.locator('body').innerText()).slice(0,650))
 assert.doesNotMatch(await p.locator('main').innerText(),/Worked for/)
}finally{await ctx.close()}
