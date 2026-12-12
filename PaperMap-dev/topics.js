// Read alternatives from the full message, including lists below the displayed first sentence.
function clean(value){
 return value.replace(/[*_#`「」“”]/g,'').trim()
}
function terms(value){
 const title=clean(value).split(/[:：。！？!?]/)[0].trim()
 return title.length<=85&&title.length>0?title:''
}
export function optionsIn(text){
 const names=[]
 // Inline markup, table cells and nested spans can flatten an entire list into one DOM line.
 for(const match of text.matchAll(/([A-Z][A-Za-z’'–-]*(?:[ \t]+[A-Za-z][A-Za-z’'–-]*){1,9})\s*[（(]([\u3400-\u9fff][^()（）\n]{0,34})[）)]/g)){
  names.push(match[1]+'（'+match[2]+'）')
 }
 for(const line of text.split(/\n|[；;]/)){
  const entry=line.match(/^\s*(?:[-*•]|(?:\d+|[A-Z])[.)、）]|第[一二三四五六]个方向[：:])\s*(.+)/)
  const heading=line.match(/^\s*(?:#{1,5}\s+|\*\*)(.+?)(?:\*\*|$)/)
  const bilingual=line.match(/^\s*([A-Za-z][A-Za-z ’'&–-]{2,75}[（(][^（）()]{2,35}[）)])/)
  if(!entry&&!heading&&bilingual)names.push(terms(bilingual[1]))
  if(entry||heading)names.push(terms((entry||heading)[1]))
 }
 if(names.filter(Boolean).length<2){
  for(const m of text.matchAll(/\*\*([^*\n]+)\*\*/g))names.push(terms(m[1]))
  const inlineText=text.replace(/^.*(?:提出了?|提供了?|分别是|包括|分为)\s*/,'包括')
  const inline=inlineText.match(/(?:方向|话题|选项|方面|角度|主题|分支|包括|分为|分别是|可以从|提出了?|提供了?|探讨|讨论|有)[：:\s]*(?:分别是|分别为|包括|是|有|为)?[：:\s]*([^。！？\n]+)/)
  if(inline){
   const parts=inline[1].split(/、|，|,|以及|和|与|或/)
   if(parts.length>=2&&!/[?？]/.test(inline[1])&&!/如何|怎么|哪些/.test(inline[1]))names.push(...parts.map(part=>terms(part.replace(/(?:这)?两个(?:方向|话题|选项).*$/,''))))
  }
 }
 if(!names.some(Boolean)){
  const single=text.match(/(?:一个|首选|唯一)(?:方向|话题|选项)[为是：:\s]+([^。！？\n]+)/)
  if(single)names.push(terms(single[1]))
 }
 const result=[...new Set(names.filter(Boolean))]
 return result
}
function normalize(text){return clean(text).toLowerCase().replace(/\s+/g,' ')}
function mentions(text,label){
 if(/^[a-z0-9 ]+$/i.test(label))return new RegExp('(?<![a-z0-9])'+label+'(?![a-z0-9])','i').test(text)
 return text.includes(label)
}
export function matchOption(groups,quote,version,root){
 const text=normalize(quote)
 for(let i=groups.length-1;i>=0;i--){
  const g=groups[i]
  if(g.owner.version!==version||g.owner.root!==root)continue
  const hits=g.options.filter(o=>o.aliases.some(name=>mentions(text,name)))
  if(hits.length>1)return {ambiguous:true,choices:hits.map(o=>o.aliases[0])}
  if(hits.length)return hits[0]
  const ordinal=text.match(/第([一二三四五六七八九]|\d+)(?:个|条|种)?(?:方向|选项|话题|角度|方面)/)
  if(ordinal)return g.options[(Number(ordinal[1])||'一二三四五六七八九'.indexOf(ordinal[1])+1)-1]
 }
}
export function addOptions(groups,owner,text){
 const names=optionsIn(text)
 if(!names.length)return
 const options=names.map(name=>{
  const full=normalize(name)
  const bare=full.replace(/^(?:方向|话题|选项|方面|角度)\s*/,'').trim()
  const bilingual=bare.match(/^(?:[\d.\\]+\s*)?([a-z][a-z ’'&–-]+?)\s*[（(]([^（）()]+)[）)]/i)
  const aliases=[full,bare,...bare.split(/(?:又称|亦称|又名|也称|即称)/).map(s=>s.trim()),...(bilingual?[bilingual[1].trim(),bilingual[2].trim()]:[])]
  return {aliases:[...new Set(aliases.filter(Boolean))],source:owner,tip:null}
 })
 const distinct=[]
 for(const option of options){
  const prior=distinct.find(p=>p.aliases.some(alias=>option.aliases.includes(alias)))
  if(prior)prior.aliases=[...new Set([...prior.aliases,...option.aliases])]
  else distinct.push(option)
 }
 if(distinct.length)groups.push({owner,options:distinct})
}

// Treat a heading as a section only when followed by explanatory prose. A bare
// vocabulary list or a sequence of suggested directions is still one answer.
export function answerSections(parts,owner,headingOffsets){
 if(!owner)return new Map()
 const semantic=new Set(Array.isArray(headingOffsets)?headingOffsets:[])
 const headers=[]
 let section
 for(const [index,part] of parts.entries()){
  const text=part[0].trim()
  const match=text.match(/^(?:#{1,6}\s+|(?:[一二三四五六七八九十]+、|\d+[.)、])\s*|\*\*)([^。！？!?：:\n]{2,48}?)(?:\*\*)?[：:]?$/)
  if(match||semantic.has(part.index)){
   section={index,name:match?match[1].trim():text,body:false}
   headers.push(section)
  }else if(section&&text.length>=8)section.body=true
 }
 const groups=[],valid=headers.filter(h=>h.body)
 addOptions(groups,owner,valid.map(h=>'# '+h.name).join('\n'))
 const group=groups[0]
 if(!group||group.options.length<2)return new Map()
 return new Map(valid.map(h=>[h.index,matchOption(groups,h.name,owner.version,owner.root)]).filter(([,o])=>o?.source))
}
