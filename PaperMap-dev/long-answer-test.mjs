import assert from 'node:assert/strict'
import path from 'node:path'
import {chromium} from 'playwright'
const dir=path.resolve('../PaperMap')
const browser=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,args:['--disable-extensions-except='+dir,'--load-extension='+dir]})
try{
 const worker=browser.serviceWorkers()[0]||await browser.waitForEvent('serviceworker')
 const chat=browser.pages()[0],panel=await browser.newPage()
 await panel.addInitScript(()=>{
  const query=chrome.tabs.query.bind(chrome.tabs)
  chrome.tabs.query=filter=>filter.active?query({currentWindow:true,url:'https://chatgpt.com/*'}):query(filter)
 })
 const terms=['Affection','爱意与依赖','Obsession','执念与控制','Fear','恐惧与警惕']
 const repeat='这里需要结合上下文。'
 const prose=['分析字幕中的情绪词选择。',...terms,...Array.from({length:8},(_,i)=>'案例'+(i+1)+'中的用词影响人物关系。'),repeat,'The word changes. Read the next line.',repeat]
 const sections=[['情绪表达',[...prose]],['文化意象',['处理文化意象时需要交代背景。','按照观众熟悉程度选择译法。']],['情绪表达',['回看同一类台词的语气变化。']]]
 const html='<meta charset=utf-8><main><p data-message-id="q" data-message-author-role="user">研究方向怎么写？</p><div data-message-id="a" data-message-author-role="assistant">'+prose.map(s=>'<p>'+s+'</p>').join('')+'</div></main>'
 // The three English terms were previously offered as options. Encountering the
 // vocabulary list again inside one explanation must not open three branches.
 const prior='<p data-message-id="earlier" data-message-author-role="user">字幕中用了哪些情绪词？</p><p data-message-id="choices" data-message-author-role="assistant">1. Affection\n2. Obsession\n3. Fear</p>'
 await browser.route('https://chatgpt.com/**',r=>r.fulfill({contentType:'text/html',body:r.request().url().endsWith('/long-answer')?html.replace('<main>','<main>'+prior):html}))
 await chat.goto('https://chatgpt.com/c/long-answer')
 await panel.goto(new URL('panel.html',worker.url()).href)
 const nodes=panel.locator('[data-turn]'),index=panel.locator('.sentence-index')
 const single=panel.locator('[data-turn="q"]')
 await single.getByTitle('原文句子索引').waitFor()
 assert.equal(await nodes.count(),2)
 assert.equal(await single.locator('.turn-jump').count(),2)
 assert.equal(await index.count(),0)
 await single.getByTitle('原文句子索引').click()
 const expected=prose.flatMap(s=>s.startsWith('The word')?['The word changes.','Read the next line.']:[s])
 assert.deepEqual(await index.getByRole('button').allTextContents(),expected)
 async function verify(button,msg,quote,occurrence=0){
  await button.click()
  await chat.waitForFunction(({msg,quote,occurrence})=>{
   const el=document.querySelector('[data-message-id="'+msg+'"]')
   const range=[...(CSS.highlights.get('papermap')||[])][0]
   if(!range||range.toString()!==quote||getSelection().toString()!==quote||!el.contains(range.startContainer))return false
   const textNodes=[...el.querySelectorAll('p,h2')].filter(n=>n.textContent.includes(quote))
   return textNodes[occurrence]?.contains(range.startContainer)
  },{msg,quote,occurrence},{timeout:4000})
 }
 for(const [i,t] of expected.entries())await verify(index.getByRole('button').nth(i),'a',t,t===repeat&&i===expected.length-1?1:0)
 await single.getByTitle('原文句子索引').click()
 await chat.goto('https://chatgpt.com/c/long-sections')
 await chat.evaluate(sections=>{
  const a=document.querySelector('[data-message-id="a"]');a.replaceChildren()
  for(const [name,lines] of sections){
   const heading=document.createElement('h2');heading.textContent=name;a.append(heading)
   for(const text of lines){const p=document.createElement('p');p.textContent=text;a.append(p)}
  }
 },sections)
 await panel.waitForFunction(()=>document.querySelectorAll('[data-turn]').length===3)
 assert.equal(await index.count(),0)
 const pos=await panel.locator('.react-flow__node').evaluateAll(els=>els.map(e=>[e.dataset.id,new DOMMatrix(getComputedStyle(e).transform).f]))
 assert.ok(pos[0][1]<pos[1][1]);assert.equal(pos[1][1],pos[2][1])
 for(const [i,name] of ['情绪表达','文化意象'].entries()){
  const card=nodes.nth(i+1)
  assert.equal(await card.locator('.turn-title').innerText(),name)
  await card.getByTitle('原文句子索引').click()
  const last=i?'按照观众熟悉程度选择译法。':'回看同一类台词的语气变化。'
  await verify(card.getByRole('button',{name:last,exact:true}),'a',last)
  await card.getByTitle('原文句子索引').click()
 }
 // Change formatting without changing any text or offsets. Each topic uses its
 // own opening claim, while a later bold sentence cannot take over its title.
 await chat.evaluate(()=>{
  const lines=document.querySelectorAll('[data-message-id="a"] p')
  for(const [i,tag] of [[0,'strong'],[lines.length-3,'b'],[lines.length-1,'strong']]){
   const bold=document.createElement(tag);bold.textContent=lines[i].textContent;lines[i].replaceChildren(bold)
  }
 })
 const claims=[prose[0],sections[1][1][0]]
 for(const [i,claim] of claims.entries()){
  const card=nodes.nth(i+1)
  await card.getByText(claim,{exact:true}).waitFor()
  await verify(card.locator('.turn-jump'),'a',claim)
 }
 assert.equal(await index.count(),0)
 await panel.reload()
 await panel.getByText(claims[0],{exact:true}).waitFor()
 const angles=['Ambiguity in Dialogue（台词的模糊性）','Implicit Threats and Hidden Intentions（隐性威胁与隐藏意图）','Suspense through Information Withholding（信息留白与悬念）']
 await chat.goto('https://chatgpt.com/c/numbered-analysis')
 await chat.evaluate(angles=>{
  const a=document.querySelector('[data-message-id="a"]')
  a.innerHTML='<p>一、这一部分具体可以写什么？</p><p>我建议分成三个分析角度。</p><ol></ol>'
  for(const title of angles){
   const li=document.createElement('li')
   const heading=document.createElement('p');heading.textContent=title;li.append(heading)
   li.insertAdjacentHTML('beforeend','<p>这里解释对白、语气与叙事信息的作用。</p><p><strong>分析重点：</strong>检查译文保留的线索。</p>')
   a.querySelector('ol').append(li)
  }
 },angles)
 await panel.waitForFunction(()=>document.querySelectorAll('[data-turn]').length===4)
 for(const [i,title] of angles.entries()){
  const card=nodes.nth(i+1),jump=card.locator('.turn-jump')
  assert.equal(await jump.locator('.turn-title').textContent(),title.slice(0,19)+'…')
  await verify(jump,'a',title)
  const id=await card.getAttribute('data-turn')
  const edge=panel.locator('.react-flow__edge')
  assert.ok((await edge.evaluateAll(es=>es.map(e=>e.getAttribute('aria-label')))).some(label=>label?.includes('from q to '+id)))
 }
 await nodes.first().getByTitle('原文句子索引').click()
 await verify(nodes.first().getByRole('button',{name:'我建议分成三个分析角度。',exact:true}),'a','我建议分成三个分析角度。')
 console.log('PASS ordered DOM list: three sibling heading summaries, three source jumps and preserved introduction')
 console.log('PASS independent bold opening summaries, formatting-only recapture, exact source highlights and reload')
 console.log('PASS single topic: 1 answer title, '+expected.length+' exact selections; 3 sections → 2 sibling topics; repeated section and duplicate sentences retain their locations')
}finally{await browser.close()}
