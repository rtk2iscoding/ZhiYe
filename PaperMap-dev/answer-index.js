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
// Entries retain offsets into the original message even when a card contains
// only one of its topics. Count the window inside the topic, in source order.
function openingClaim(entries,row){
 if(!Array.isArray(row?.boldRanges))return
 const window=[]
 let paragraphs=0,previousEnd=-1
 for(const entry of entries.slice(0,3)){
  if(previousEnd<0||row.text.slice(previousEnd,entry.start).includes('\n'))paragraphs++
  if(paragraphs>2)break
  window.push(entry)
  previousEnd=entry.start+entry.quote.length
 }
 for(const range of row.boldRanges){
  if(!Array.isArray(range))continue
  const [from,to]=range
  if(!Number.isInteger(from)||!Number.isInteger(to)||to<=from)continue
  const raw=row.text.slice(from,to),text=raw.trim(),start=from+raw.indexOf(text),end=start+text.length
  const at=offset=>window.find(e=>offset>=e.start&&offset<e.start+e.quote.length)
  const first=at(start),last=at(end-1)
  if(!first||!last)continue
  const prefix=row.text.slice(first.start,start).trim()
  if(prefix&&!/^(?:(?:它|其|这(?:个方向)?)?(?:最大|主要|核心)?的?(?:优势|好处|观点|结论|重点|建议|理由)|总结|简言之|我的建议)(?:在于|是)?[：:]$/.test(prefix))continue
  const rest=row.text.slice(end,last.start+last.quote.length).trim()
  if(isClaim(text,rest))return {label:text,target:{...first,start,quote:text}}
 }
}
function isClaim(text,rest){
 if([...text.replace(/[^\p{L}\p{N}]/gu,'')].length<10)return false
 if(rest&&!/^[。！？!?.，,；;：:]/.test(rest))return false
 if(/^[，,]?\s*(是|为|属于|指的是|is\b|are\b)/i.test(rest))return false
 if(/^[A-Za-z][^。！？!?]*[（(][^（）()]+[）)][。.]?$/.test(text)||/^《[^》]+》[。.]?$/.test(text))return false
 const bare=text.replace(/[。.!?！？]$/,'')
 if(/^[\p{Script=Han}·]{4,}(?:大学|研究院|研究所|委员会|有限公司|出版社|国际电影节)$/u.test(bare))return false
 const englishPredicate=/\b(?:is|are|can|should|must|will|helps?|shows?|improves?)\b/i
 if(/^[A-Z][A-Za-z’' -]+$/.test(bare)&&!englishPredicate.test(bare)&&bare.split(/\s+/).every(w=>/^[A-Z]/.test(w)||/^(of|in|and|the|to|for|with|through)$/.test(w)))return false
 return /[。！？.!?]$|[，,]|(?:是|应|要|能|会|可|建议|需要|有助|通过|体现|表达|表现|影响|决定|更|让|使|研究|说明|反映|保留|揭示|呈现|形成|改变|增强|采用|突出|取决于|意味着)/.test(text)||englishPredicate.test(text)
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
  if(node.headingLabel&&!group.section){
   const chars=Array.from(node.headingLabel)
   group.label=chars.length>20?chars.slice(0,19).join('')+'…':node.headingLabel
   group.section=true
  }
  if(doc.titles?.[node.uid]?.quote===node.quote||doc.edits?.[node.uid]?.quote===node.quote&&doc.edits[node.uid].label){group.node=node;group.label=node.label;group.renamed=true}
  group.members.push(node.uid)
  group.entries.push(...indexPassage(node))
 }
 for(const group of groups.values()){
  if(group.renamed||group.section)continue
  const row=rows.get(group.node.id),first=group.entries[0]
  const isHeading=row?.headings?.includes(first?.start)
  const claim=openingClaim(isHeading?group.entries.slice(1):group.entries,row)
  if(claim){group.label=claim.label;group.target=claim.target}
 }
 return [...groups.values()]
}
