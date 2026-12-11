import {chromium} from 'playwright'
import path from 'node:path'
import assert from 'node:assert/strict'
const extension=path.resolve('../PaperMap')
const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,args:['--disable-extensions-except='+extension,'--load-extension='+extension]})
try{
 const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:8000})
 const base='chrome-extension://'+new URL(sw.url()).host
 const chat=ctx.pages()[0],p=await ctx.newPage()
 const messages=['先做第一版。','第一版草稿。','修改标题。','新标题。','另外，补充研究方法。','增加访谈。','切换到第二版。','第二版草稿。','优化结尾。','突出研究意义。','回到第一版。','接着完善访谈问题。']
 const html=messages.map((s,i)=>'<div data-message-id="m'+i+'" data-message-author-role="'+(i%2?'assistant':'user')+'">'+s+'</div>').join('')
 await ctx.route('https://chatgpt.com/**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><title>两版论文提纲</title><main>'+html+'</main>'}))
 await chat.goto('https://chatgpt.com/c/branches')
 await p.setViewportSize({width:400,height:850})
 const open=async()=>{await p.goto(base+'/panel.html');await chat.bringToFront()}
 await open()
 p.setDefaultTimeout(9000)
 const click=s=>p.getByText(s,{exact:true}).first().click()
 const bar=s=>p.locator('.branchbar strong').filter({hasText:s}).waitFor()
 const add=async (id,text)=>chat.evaluate(([id,text])=>{
 const e=document.createElement('div');e.dataset.messageId=id;e.dataset.messageAuthorRole='user';e.textContent=text;document.querySelector('main').append(e)
 },[id,text])
 await bar('V1 · 接着完善访谈问题')
 const edge=async(child,parent)=>p.waitForFunction(([c,a])=>document.querySelector('.react-flow__edge[data-id="e'+c+'"]')?.getAttribute('aria-label')?.includes('from '+a+' to '+c),[child,parent])
 await edge('m2','m0');await edge('m4','m2');await edge('m8','m6');await edge('m10','m4')
 await click('V2');await bar('V2 · 突出研究意义')
 await p.reload();await chat.bringToFront();await bar('V2 · 突出研究意义')
 await add('m12','增加案例分析。');await bar('V2 · 增加案例分析')
 await edge('m12','m8')
 await p.locator('.react-flow__edge').nth(4).waitFor({state:'attached'})
 assert.equal(await p.locator('.react-flow__edge').count(),5)
 await click('大纲');await p.getByRole('button',{name:'问 · 修改标题。',exact:true}).click()
 await click('从此处继续');await bar('V1 · 修改标题')
 await add('m13','标题要更简短。');await bar('V1 · 标题要更简短')
 await click('脑图');await edge('m13','m2')
 await add('m14','切换到第二版。');await bar('V2 · 切换到第二版')
 await edge('m14','m12')
 await click('大纲')
 await p.locator('.outline-turn div').filter({hasText:'优化结尾'}).getByText('⋯',{exact:true}).click()
 await p.locator('aside select').first().selectOption({value:''})
 await p.locator('aside input').nth(1).fill('3')
 await click('保存')
 await click('V3')
 await bar('V3 · 增加案例分析')
 console.log('PASS Chrome version chain, V2 button + reload, 11 edges, manual fork, switch back')
}finally{await ctx.close()}
