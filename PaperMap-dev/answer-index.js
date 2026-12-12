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
export function answerGroups(card,doc){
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
  if(doc.titles?.[node.uid]?.quote===node.quote){group.node=node;group.label=node.label}
  group.members.push(node.uid)
  group.entries.push(...indexPassage(node))
 }
 return [...groups.values()]
}
