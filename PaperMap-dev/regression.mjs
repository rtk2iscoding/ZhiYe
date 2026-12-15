import {build,merge} from './logic.js'
import assert from 'node:assert/strict'
const start={rows:[],history:{},edits:{}}
const row=(text,i)=>({id:String(i),text,role:'user'})
const make=q=>build({...start,rows:['检测率差异。','另外，地区收入。',q].map(row)})
for(const s of ['我不想放弃这个方向。','如果数据不够怎么办？','不要放弃。'])assert.notEqual(make(s).at(-1).kind,'搁置')
const parked=make('第一个方向先放下。')
assert.equal(parked[0].parked,true)
assert.equal(parked[2].parent,parked[0].uid)
assert.equal(make('另一个角度是样本偏差。').at(-1).kind,'思路')
const rows=Array.from({length:180},(_,i)=>i%2?{...row('回复。',i),role:'assistant'}:row('另外，变量'+i+'。',i))
let d=merge(start,rows)
for(const part of [rows.slice(-20),[],rows.slice(0,80),rows]){
 d=merge(d,part);assert.deepEqual(d.rows,rows);assert.equal(build(d).filter(n=>!n.parent).length,90)
}
assert.deepEqual(merge(merge(start,rows.slice(-20)),rows).rows,rows)
d=merge(d,[row('改过的原文。',0)])
assert.equal(d.history['0'][0].text,rows[0].text)
console.log('PASS negation, conditional, ordinal, branch, 180→20→0→80→180, backfill, edit history')
import {restoreMap,backfill} from './logic.js'
const prior=merge(start,[row('旧版',1)])
const changed=merge(prior,[row('新版',1)])
const restored=restoreMap(start,JSON.parse(JSON.stringify(changed)),{})
assert.equal(restored.history['1'][0].text,'旧版')
assert.deepEqual(backfill(merge(start,rows.slice(160)),[rows.slice(80,160),rows.slice(0,90)]).rows,rows)
let v=prior
for(let i=0;i<14;i++)v=merge(v,[row(String(i),1)])
assert.equal(v.history['1'].length,10)
console.log('PASS version import, disjoint backfill, version retention')
import {route} from './logic.js'
const convo=['先做第一版。','第一版初稿。','修改标题。','新标题。','另外，补充研究方法。','增加访谈。','切换到第二版。','第二版初稿。','换个角度写结尾。','新结尾。','回到第一版。','继续访谈。','比较一下第二版。','对比结果。','不要切换到第二版。','保持不变。','切换到第二版。','沿用结尾。','再改一下。'].map((text,i)=>({...row(text,i),role:i%2?'assistant':'user'}))
const project={...start,rows:convo}
const routed=route(project)
const N=routed.nodes
assert.deepEqual(N.map(n=>n.version),'1111112222111111222'.split(''))
assert.deepEqual(N.map(n=>n.parent),[-1,0,1,2,3,4,-1,6,7,8,5,10,11,12,13,14,9,16,17].map(i=>N[i]?.uid))
const manual={...project,continueAfter:{18:{uid:N[3].uid,quote:N[3].quote}}}
const more=merge(manual,[row('新分支。',19),row('继续修改。',20)])
assert.equal(build(more)[19].parent,N[3].uid)
assert.equal(build(more)[20].parent,build(more)[19].uid)
assert.deepEqual(build(restoreMap(start,JSON.parse(JSON.stringify(more)),{})),build(more))
assert.equal(build(merge(start,['写个开头。','切换到第二版。','回到第一版。'].map(row)))[2].parent,N[0].uid)
console.log('PASS independent version paths, comparisons, negation, manual anchor, backup restore')
const bilingual=['Psychological Suspense and Implicit Meanings（心理悬念与隐含意义）','Emotionally Charged Dialogue（强烈情绪对话）','Culture-specific Expressions（文化特定表达）']
const flattened=['主题用哪些比较好','五、推荐组合 '+bilingual.join(' 分析建议：…… '),...bilingual.flatMap(h=>[h.split('（')[0]+'怎么写','展开讨论。'])]
const tree=build({...start,rows:flattened.map((text,i)=>({...row(text,i),role:i%2?'assistant':'user'}))})
for(const i of [2,4,6])assert.equal(tree[i].topicSource,tree[0].uid)
console.log('PASS flattened bilingual topics share source')
import {addOptions} from './topics.js'
import {LocalTopicClassifier} from './local-classifier.js'
const aliases=[]
addOptions(aliases,tree[0],'1. 停顿又称语流中断\n2. 语流中断')
assert.equal(aliases[0].options.length,1)
const cold=new LocalTopicClassifier()
cold.learn(aliases[0].options[0],'语流中断体现紧张')
assert.equal(cold.predict('语流中断',tree[0]).weak,true)
const nestedRows=['字幕怎么研究？','1. 语言形式\n2. 人物情绪','先谈语言形式。','1. 停顿时长\n2. 句尾音调','先谈停顿时长。','停顿记录用毫秒。','怎么做稳健性检查？','重新设定阈值。','回到人物情绪。','标注情绪极性。','比较人物情绪与停顿时长。','保留对照组。','先不要切到停顿时长。','继续记录。','另外语言形式和人物情绪都要展开。','分别说明。','回到停顿时长。','停顿时长按秒记录。人物情绪按极性编码。'].map((text,i)=>({id:'s'+i,text,role:i%2?'assistant':'user'}))
const nested=route({rows:nestedRows,edits:{}}).nodes
const segment=(i,k=0)=>nested.filter(n=>n.id==='s'+i)[k]
for(const [child,parent] of [[2,0],[4,2],[6,5],[8,0],[10,9],[12,11],[14,13],[16,7]])assert.equal(segment(child).parent,segment(parent).uid)
assert.ok(segment(14).pendingTopic)
assert.equal(segment(17).parent,segment(16).uid)
assert.equal(segment(17,1).parent,segment(15).uid)
assert.equal(nestedRows[17].text.slice(segment(17,1).start),segment(17,1).quote)

const longTitle=build({...start,rows:[row('回到论文设计，读者识别语气强度所用的线索应该如何进行说明？',0),{id:'a',role:'assistant',text:'当然可以。语气强度可以通过角色措辞以及语音停顿和重音的位置综合判断。'}]})
assert.match(longTitle[0].label,/^读者识别语气强度/)
assert.ok([...longTitle[0].label].length<=20)
assert.equal([...longTitle[1].label].length,20)
assert.ok(longTitle[1].label.endsWith('…'))

import {turnTree} from './turns.js'
function displayAnswer(text,bold=[],extra={}){
 const boldRanges=bold.map(s=>[text.indexOf(s),text.indexOf(s)+s.length])
 const doc={...start,...extra,rows:[row('谈谈研究方向。',0),{id:'a',role:'assistant',text,boldRanges}]}
 const {cards}=turnTree(build(doc),doc)
 return [...cards.values()].flatMap(c=>c.groups)
}
const verdict='译者需要结合人物关系判断台词中的情绪。'
for(const lead of ['它最大的优势是：','结论：','核心观点是：']){
 const text='这个方向有讨论空间。\n'+lead+verdict+'\n建议优先收集约 12-15 个例子。'
 assert.equal(displayAnswer(text,[verdict])[0].target.quote,verdict)
}
for(const prefix of ['先看背景。\n再看条件。\n','先看背景。再看条件。举一个例子。','说明中间提到']){
 const text=prefix+verdict
 const g=displayAnswer(text,[verdict])[0]
 assert.equal(g.target,undefined)
 assert.equal(g.label,displayAnswer(text)[0].label)
}
for(const word of ['短术语','Translation of Emotional Shifts in Character Relationships','人物关系中不同情绪变化的翻译']){
 const text=word+' 是一个值得探索的方向。'
 assert.equal(displayAnswer(text,[word])[0].target,undefined)
}
for(const name of ['International Association of Translation Studies。','中国电影艺术与文化研究院。']){
 const result=displayAnswer(name+'\n建议从人物语气入手。',[name])[0]
 assert.equal(result.target,undefined)
}
const numbered=['Ambiguity in Dialogue（台词的模糊性）','Implicit Threats and Hidden Intentions（隐性威胁与隐藏意图）','Suspense through Information Withholding（信息留白与悬念）']
const introduction='一、这一部分具体可以写什么？\n我建议分成三个分析角度。'
for(const style of ['arabic','chinese','bold']){
 const headings=numbered.map((s,i)=>style==='arabic'?(i+1)+'. '+s:style==='chinese'?'一二三'[i]+'、'+s:s)
 const text=[introduction,...headings.map(h=>h+'\n这里分析台词如何暗示人物关系。\n分析重点：\n逐例对比两种字幕。')].join('\n')
 const groups=displayAnswer(text,style==='bold'?headings:[])
 assert.equal(groups.length,4)
 assert.ok(groups[0].entries.some(e=>e.quote==='我建议分成三个分析角度。'))
 for(const [i,h] of headings.entries()){
  assert.equal(groups[i+1].label,numbered[i].slice(0,19)+'…')
  assert.equal(groups[i+1].node.quote,h)
 }
}
for(const text of ['1. Affection\n爱意\n2. Obsession\n执念','1. 第一种方法\n2. 第二种方法','1. 话题标题\n这是一段完整的解释正文。'])assert.equal(displayAnswer(text).length,1)
console.log('PASS bold-claim window, exact text, term rejection, rarity fallback, three heading formats, introduction and list guards')
