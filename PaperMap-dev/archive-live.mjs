import {chromium} from 'playwright'
import path from 'node:path'
import assert from 'node:assert/strict'
const extension=path.resolve('../PaperMap')
const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,args:['--disable-extensions-except='+extension,'--load-extension='+extension]})
try{
 const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:8000})
 const base='chrome-extension://'+new URL(sw.url()).host
 const chat=ctx.pages()[0],p=await ctx.newPage()
 await p.setViewportSize({width:390,height:720})
 await p.goto(base+'/panel.html');await chat.bringToFront()
 await chat.goto('https://chatgpt.com/share/6b1bf82e-51a4-83ec-9302-7d3997fc619d',{waitUntil:'domcontentloaded',timeout:45000})
 await chat.getByText('下载 PaperMap-Chrome-v0.1.zip',{exact:true}).waitFor({timeout:25000})
 await p.locator('.quote').filter({hasText:'那你帮我做一个'}).first().waitFor({timeout:15000})
 const read=()=>chat.evaluate(()=>[scrollY,...Array.from(document.querySelectorAll('*')).filter(e=>e.scrollTop>0).map(e=>e.scrollTop)])
 const before=await read()
 await p.getByText('提示词',{exact:true}).click()
 await p.locator('input[type=search]').fill('聊论文')
 const match=p.locator('article .full').filter({hasText:'那你帮我做一个'})
 await match.waitFor({timeout:5500})
 assert.deepEqual(await read(),before)
 console.log('LIVE PASS',before,await match.innerText())
 await p.screenshot({path:'../screenshots/真实分享页检索.png'})
 await p.locator('input[type=search]').fill('记忆库')
 if(!await p.locator('article .full').count()){
  await chat.evaluate(()=>{
   window.samples=[]
   document.addEventListener('scroll',()=>{window.samples.push([scrollY,document.querySelector('main')?.innerText.slice(0,50),[...document.querySelectorAll('[data-conversation-transcript]>li')].filter(x=>x.innerText.trim()).map(x=>[x.dataset.messageRole,x.innerText.slice(0,10)])])},{capture:true})
  })
  await p.getByText('补载更早消息',{exact:true}).click()
  await p.getByText('停止查找',{exact:true}).waitFor({state:'hidden',timeout:18000})
 }
 console.log('samples',await chat.evaluate(()=>window.samples?.map(x=>x[0]).slice(0,45)))
 console.log('state',(await p.locator('body').innerText()).slice(0,350))
 console.log('earliest',await p.locator('article .full').allTextContents(),await read())
}finally{await ctx.close()}
