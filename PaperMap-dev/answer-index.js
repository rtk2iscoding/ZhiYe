// Sentence offsets always refer to the captured message, even for repeated text.
const segmenter=new Intl.Segmenter(undefined,{granularity:'sentence'})
function indexPassage(node){
 const text=node.splitAnswer?node.quote:node.fullText
 const offset=node.splitAnswer?node.start:0
 const entries=[]
 for(const line of text.matchAll(/[^\n]+/g)){
  for(const {segment,index} of segmenter.segment(line[0])){
   const quote=segment.trim()
   if(!quote)continue
   const start=offset+line.index+index+segment.indexOf(quote)
   entries.push({id:node.id,uid:node.uid,start,quote})
  }
 }
 return entries
}
// An opening claim may end just before unbolded punctuation. A bold keyword
// embedded in ordinary prose is not an opening summary.
function openingClaim(entry,row){
 if(!entry||!Array.isArray(row?.boldRanges))return
 const end=entry.start+entry.quote.length
 for(const range of row.boldRanges){
  if(!Array.isArray(range))continue
  const [from,to]=range
  if(!Number.isInteger(from)||!Number.isInteger(to)||from>=end||to<=entry.start)continue
  const start=Math.max(entry.start,from),stop=Math.min(end,to)
  const prefix=row.text.slice(entry.start,start).trim()
  if(prefix&&!/^(?:结论|总结|核心观点|我的建议|简言之)[：:]$/.test(prefix))continue
  const text=row.text.slice(start,stop).trim()
  const rest=row.text.slice(stop,end).trim()
  if(!text||/^[^。！？!?]{1,8}[：:]$/.test(text))continue
  if(rest&&!/^[。！？!?.，,；;：:]/.test(rest))continue
  if(rest.length>1&&[...text].length<6)continue
  const chars=[...text]
  return {label:chars.length>20?chars.slice(0,19).join('')+'…':text,
   target:{...entry,start:start+row.text.slice(start,stop).indexOf(text),quote:text}}
 }
}
export function answerGroups(card,doc,rows){
 const groups=new Map()
 for(const node of card.answers){
  const key=JSON.stringify([card.id,node.id,node.answerTopic||''])
  let group=groups.get(key)
  if(!group){
   group={key,node,label:node.label,entries:[],members:[]}
   groups.set(key,group)
   if(node.answerTopic){
    const chars=Array.from(node.answerTopic)
    group.label=chars.length>20?chars.slice(0,19).join('')+'…':node.answerTopic
   }
  }
  if(doc.titles?.[node.uid]?.quote===node.quote||doc.edits?.[node.uid]?.quote===node.quote&&doc.edits[node.uid].label){group.node=node;group.label=node.label;group.renamed=true}
  group.members.push(node.uid)
  group.entries.push(...indexPassage(node))
 }
 for(const group of groups.values()){
  if(group.renamed)continue
  const row=rows.get(group.node.id),first=group.entries[0]
  const isHeading=row?.headings?.includes(first?.start)
  const claim=(isHeading&&openingClaim(group.entries[1],row))||openingClaim(first,row)
  if(claim){group.label=claim.label;group.target=claim.target}
 }
 return [...groups.values()]
}
