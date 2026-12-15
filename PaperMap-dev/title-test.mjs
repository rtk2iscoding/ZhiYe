import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import path from 'node:path'
const extension=path.resolve('../PaperMap')
const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,args:['--disable-extensions-except='+extension,'--load-extension='+extension]})
try{
 const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker')
 const chat=ctx.pages()[0],panel=await ctx.newPage()
 const opening='可以从以下方面分析。'
 const answers=['短句通过缩短节奏制造紧张感。','省略号通过停顿表现人物的犹豫。']
 const rows=['怎么处理紧张场面？',opening+answers[0],'怎样表现犹豫？',opening+answers[1]]
 const html=rows.map((s,i)=>'<p data-message-id="m'+i+'" data-message-author-role="'+(i%2?'assistant':'user')+'">'+s+'</p>').join('')
 await ctx.route('https://chatgpt.com/**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><main>'+html+'</main>'}))
 await chat.goto('https://chatgpt.com/c/title-test')
 await panel.goto(new URL('panel.html',worker.url()).href);await chat.bringToFront()
 const replies=panel.locator('.turn-jump').filter({hasText:/^答/})
 await replies.nth(1).waitFor()
 const labels=await replies.allTextContents()
 for(const [i,a] of answers.entries())assert.ok(labels[i].includes(a))
 assert.equal(await replies.nth(1).getAttribute('title'),opening+answers[1])
 const style=await replies.nth(1).locator('.turn-title').evaluate(el=>[getComputedStyle(el).whiteSpace,getComputedStyle(el).textOverflow])
 assert.deepEqual(style,['nowrap','ellipsis'])
 const target=panel.locator('.turn-line').filter({hasText:answers[1]})
 await target.getByTitle('编辑节点').click()
 await panel.getByLabel('节点标题').fill('用标点翻译犹豫语气')
 await panel.getByText('保存',{exact:true}).click()
 await panel.getByText('用标点翻译犹豫语气',{exact:false}).first().waitFor()
 await panel.reload();await chat.bringToFront()
 await panel.locator('.turn-jump').nth(3).waitFor()
 await panel.getByPlaceholder('搜索原句或标题').fill('翻译犹豫')
 assert.equal(await panel.locator('.react-flow__node.match').count(),1)
 await panel.locator('.turn-title').filter({hasText:'用标点翻译犹豫语气'}).click()
 await chat.waitForFunction(()=>getSelection().anchorNode?.parentElement.closest('[data-message-id]')?.dataset.messageId==='m3')
 const location=await chat.evaluate(()=>{
  const range=[...CSS.highlights.get('papermap')][0]
  return [range.toString(),range.startContainer.parentElement.closest('[data-message-id]').dataset.messageId,range.startOffset]
 })
 assert.deepEqual(location,[opening,'m3',0])
 await panel.getByPlaceholder('搜索原句或标题').fill('')
 await chat.evaluate(()=>{
  const reply=document.querySelector('[data-message-id=m1]')
  reply.innerHTML='<strong>停顿表达恐惧</strong>。后续材料比较了同一句台词在不同场景中的处理。'
  const renamed=document.querySelector('[data-message-id=m3]')
  const bold=document.createElement('b');bold.textContent=renamed.textContent;renamed.replaceChildren(bold)
 })
 const summary=panel.locator('[data-turn="m0"] .turn-title').getByText('停顿表达恐惧',{exact:true})
 await summary.waitFor()
 await summary.click()
 await chat.waitForFunction(()=>getSelection().toString()==='停顿表达恐惧')
 await panel.locator('[data-turn="m2"] .turn-title').filter({hasText:'用标点翻译犹豫语气'}).waitFor()
 await chat.evaluate(()=>{
  document.querySelector('[data-message-id=m1]').innerHTML='在这里，<strong>停顿</strong>只是其中一种线索。'
 })
 await panel.locator('[data-turn="m0"] .turn-title').filter({hasText:'只是其中一种线索'}).waitFor()
 console.log('PASS single opening claim, manual title precedence, inline keyword fallback')
 console.log('PASS',labels,'renamed and found after reload; exact original highlight',location)
}finally{await ctx.close()}
