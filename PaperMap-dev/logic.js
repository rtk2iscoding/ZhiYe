import {LocalTopicClassifier} from './local-classifier.js'
import {assignTitles} from './titles.js'
import {addOptions,matchOption,answerSections} from './topics.js'
export function merge(doc,incoming){
 const rows=doc.rows.slice(),history={...doc.history}
 const byId=new Map(rows.map(r=>[r.id,r]))
 let pos=rows.length
 for(let i=incoming.length-1;i>=0;i--){
  const r=incoming[i],old=byId.get(r.id)
  if(old){
   pos=rows.indexOf(old)
   if(old.text!==r.text){
    history[r.id]=[...(history[r.id]||[]),old].slice(-10)
    rows[pos]=r
   }else if(r.headings||old.headings||r.boldRanges||old.boldRanges||r.listStarts||old.listStarts)rows[pos]=r
  }else rows.splice(pos,0,r)
 }
 return {...doc,rows,history}
}
const versionPattern=/(?:第\s*([一二三四五六七八九十两\d]+)\s*版|\bv\s*(\d+(?:\.\d+)*)\b|版本\s*(\d+(?:\.\d+)*))/i
function versionOf(text){
 const m=text.match(versionPattern)
 if(!m)return ''
 const v=(m[1]||m[2]||m[3]).replace('两','二')
 if(/^\d/.test(v))return v
 const digit=s=>'零一二三四五六七八九'.indexOf(s)
 const [a,b]=v.split('十')
 return String(v.includes('十')?(a?digit(a):1)*10+(b?digit(b):0):digit(a))
}
function command(q,active){
 const clause=q.split(/[，,；;：:]/).reverse().find(s=>versionPattern.test(s))||q
 const v=versionOf(clause)
 if(!v||/不切换|不想|暂不|不需要|不要|不用|先不|别切|不切|如果|除非|是否|怎么切|如何切|能否切|比较|对比|区别|[?？]|假如|比如|说[「“"]/.test(q))return ''
 const at=clause.search(versionPattern)
 const prefix=clause.slice(0,at).trim()
 if(/(?:切换|切|换|跳|转|回|返回|切回|切换回|回去|回归|转回|继续|接着|改用|启用|开始|新建|新开|另开|改|switch|go back|resume)\s*(?:到|至|讨论|做|用|to)?\s*$/i.test(prefix))return v
 if(!active&&!/对比|比较/.test(q))return v
 return ''
}
export function route(doc){
 const nodes=[],roots=[],seen=new Map(),tips=new Map()
 const groups=[],membership=new Map()
 const model=new LocalTopicClassifier()
 let active,manual=false,anchorChosen=false
 for(const r of doc.rows){
  const before=active
  let first
  const re=/[^\n。！？!?]+[。！？!?]?/g
  const parts=[...r.text.matchAll(re)]
  const mentions=r.role==='assistant'&&before?parts.map(m=>matchOption(groups,m[0],before.version,before.root)):[]
  // Repeated checklist items and option lists introduce choices; treat prose discussing
  // two previously offered topics as separate passages.
  const passages=mentions.filter((o,i)=>o?.source&&!o.aliases.includes(parts[i][0].trim().toLowerCase())&&!/^\s*(?:[-*•#]|\d+[.)、])/.test(parts[i][0]))
  const sections=r.role==='assistant'?answerSections(parts,before,r):new Map()
  if(sections.size)groups.push({owner:before,options:[...new Set(sections.values())]})
  const splitAnswer=sections.size>0||new Set(passages).size>1
  for(const [partIndex,m] of parts.entries()){
   const quote=m[0].trim()
   if(!quote||r.role==='assistant'&&/^(?:Worked for|Thought for|用时|已思考)\s*[0-9分秒小时ms. ]+$/i.test(quote))continue
   const start=m.index+m[0].indexOf(quote),uid=JSON.stringify([r.id,start])
   let option,fromModel=false,pendingTopic
   let parent=active,kind='追问',version=active?.version||''
   if(r.role==='assistant'){
    kind='回复'
    if(splitAnswer){
     const hit=sections.size?sections.get(partIndex):mentions[partIndex]
     if(hit?.source){option=hit;parent=hit.tip||hit.source}
     else if(hit?.ambiguous)pendingTopic=hit.choices.join(' / ')
    }
   }
   else{
    const target=command(quote,version)
    const neg=/不想|不要|不能|不打算|不应|不放弃|别放弃|并非|如果|假如|是否|要不要|怎么办|[?？]|don't|do not/i.test(quote)
    const park=!neg&&/先放下|先搁置|先不[做写用]|先算了|放弃|行不通|搁置|drop this|set aside/i.test(quote)
    const resume=!neg&&/重启|重新考虑|恢复|接着研究|继续研究|回到|resume/i.test(quote)
    if(target){
     if(!tips.size&&target!=='1'&&active){
      // A conversation that starts without a version is implicitly V1.
      for(const n of nodes)if(n.root===active.root)n.version='1'
      tips.set('1',active)
     }
     version=target;parent=tips.get(target);manual=false
     kind=parent?'切换':'思路'
    }else{
     const hold=/比较|对比|区别|对照(?!组)|不要|不想|暂不|先不|不用|别切|如果|假如|whether|compare|instead of|do not|don't/i.test(quote)
     if(!anchorChosen&&active&&!hold){
      const hit=matchOption(groups,quote,version,active.root)
      if(hit?.ambiguous)pendingTopic=hit.choices.join(' / ')
      else option=hit
     }
     if(!hold&&!pendingTopic&&!option&&active&&!anchorChosen&&!/比较|对比|区别|另开|另一个|换个角度|搁置|放弃/.test(quote)){
      const prediction=model.predict(quote,active)
      if(prediction?.weak)pendingTopic=prediction.topic.aliases[0]
      else option=prediction?.topic
      fromModel=!!option
     }
     if(option)parent=option.tip||option.source
     else if(!pendingTopic&&!hold&&!version&&!manual&&!membership.has(active?.uid)){
      const ord=quote.match(/第([一二三四五六七八九十]|\d+)(?:个|条|种)?(?:方向|方案|思路|分支|点)/)
      const ref=ord&&roots[(Number(ord[1])||'一二三四五六七八九十'.indexOf(ord[1])+1)-1]
      if(ref)parent=ref
      else if(!park&&!resume&&/另一个|换个角度|另一方面|也可能|有没有可能|如果改|换成|另外|what if|another angle/i.test(quote))parent=null
     }
     kind=parent?(park?'搁置':resume?'恢复':'追问'):'思路'
    }
   }
   const fix=doc.edits[uid]
   if(fix?.quote===quote&&/^\d+(?:\.\d+)*$/.test(fix.branch||'')){
    version=fix.branch;parent=undefined;kind='思路';manual=true
   }else if(fix?.quote===quote&&(!fix.parent||seen.has(fix.parent))){
    parent=seen.get(fix.parent);kind=parent?fix.kind:'思路'
    version=parent?.version??(fix.parent?'':versionOf(quote))
    manual=true
   }
   if(fix?.quote===quote)option=undefined
   anchorChosen=false
   if(!parent&&kind!=='回复')kind='思路'
   const node={uid,id:r.id,start,quote,kind,parent:parent?.uid,version,root:parent?.root||uid,label:fix?.quote===quote&&fix.label||quote,depth:parent?parent.depth+1:0}
   if(splitAnswer)node.splitAnswer=true
   if(sections.get(partIndex)?.headingLabel)node.headingLabel=sections.get(partIndex).headingLabel
   if(pendingTopic&&!fix)node.pendingTopic=pendingTopic
   nodes.push(node);seen.set(uid,node)
   if(option&&!option.tip)node.topicSource=option.source.uid
   if(fromModel&&option)node.modelTopic=option.aliases[0]
   first??=node
   const topic=option||membership.get(parent?.uid)
   if(topic){
    if(splitAnswer)node.answerTopic=topic.aliases[0]
    membership.set(uid,topic)
    topic.tip=node
   }
   if(fix?.quote===quote)option=undefined
   anchorChosen=false
   if(!parent&&kind==='思路')roots.push(node)
   if(parent&&(kind==='搁置'||kind==='恢复'))seen.get(parent.root).parked=kind==='搁置'
   active=node
   if(version)tips.set(version,node)
   if(r.role==='assistant'&&!splitAnswer)break
  }
  if(first){
   const owner=r.role==='assistant'&&before&&first.parent===before.uid?before:first
   if(!splitAnswer)model.learn(membership.get(first.uid),r.text)
   if(!splitAnswer)addOptions(groups,owner,r.text)
  }
  // A manual selection is a boundary after a message, never a rewrite of earlier turns.
  const pick=doc.continueAfter?.[r.id]
  const anchor=seen.get(pick?.uid)
  if(anchor&&anchor.quote===pick.quote){
   active=anchor;manual=true;anchorChosen=true
   if(active.version)tips.set(active.version,active)
  }
 }
 assignTitles(nodes,doc)
 return {nodes,tips,active}
}
export const build=doc=>route(doc).nodes
// An older viewport can have no overlap with the messages already stored.
export function backfill(doc,batches){
 for(const batch of batches){
  const ids=new Set(doc.rows.map(r=>r.id))
  if(batch.some(r=>ids.has(r.id)))doc=merge(doc,batch)
  else doc={...doc,rows:[...batch,...doc.rows]}
 }
 return doc
}
export function restoreMap(old,d,edits){
 const history={...old.history}
 for(const r of d.rows){
  const versions=d.history?.[r.id]??[]
  if(!Array.isArray(versions)||versions.some(v=>v?.id!==r.id||v.role!==r.role||typeof v.text!=='string'))throw Error('历史版本格式有误')
  const kept=history[r.id]||[]
  history[r.id]=[...versions.filter(v=>!kept.some(k=>k.text===v.text)),...kept].slice(-10)
 }
 const titles=Object.fromEntries(Object.entries(d.titles||{}).filter(([,v])=>typeof v?.quote==='string'&&typeof v.label==='string'))
 const picks=Object.fromEntries(Object.entries(d.continueAfter||{}).filter(([,v])=>typeof v?.uid==='string'&&typeof v.quote==='string'))
 const removedAnswers=Object.fromEntries(Object.entries(d.removedAnswers||{}).filter(([,v])=>v===true))
 const branchParents=Object.fromEntries(Object.entries(d.branchParents||{}).filter(([,v])=>v===null||typeof v==='string'))
 const lineMoves=Object.fromEntries(Object.entries(d.lineMoves||{}).filter(([,v])=>v===null||typeof v==='string'))
 const branchState={}
 if(d.ui&&['map','outline',undefined].includes(d.ui.mode)&&['思路图','提示词','历史版本',undefined].includes(d.ui.tab)){
  branchState.ui={mode:d.ui.mode,tab:d.ui.tab}
 }
 for(const key of ['mainBranch','currentBranch'])if(typeof d[key]==='string')branchState[key]=d[key]
 if(Array.isArray(d.branchRoots))branchState.branchRoots=d.branchRoots.filter(k=>typeof k==='string')
 return {...branchState,...merge({...old,history,rows:d.rows},old.rows),lineMoves:{...lineMoves,...old.lineMoves},removedAnswers:{...removedAnswers,...old.removedAnswers},branchParents:{...branchParents,...old.branchParents},mapFold:old.mapFold??(Array.isArray(d.mapFold)?d.mapFold.filter(v=>typeof v==='string'):[]),titles:{...titles,...old.titles},continueAfter:{...picks,...old.continueAfter},edits:{...edits,...old.edits}}
}
