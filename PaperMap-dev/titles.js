// Extract a distinctive sentence from the complete reply. The original quote and
// its character offset belong to navigation and are never rewritten here.
const boilerplate=/^(?:可以从以下|以下是|下面(?:是|我|从)|当然可以|好的[，。！]|希望(?:以上|这些)|总的来说[，：]|here (?:are|is)|certainly\b)/i
function sentences(text){
 const prose=text.replace(/```[\s\S]*?(?:```|$)|\$\$[\s\S]*?\$\$/g,'\n')
 return [...new Set((prose.match(/[^。！？!?；;\n]+[。！？!?]?/g)||[])
  .map(s=>s.trim().replace(/^(?:#{1,6}\s*|[-*•]\s+|\d+[.)、]\s*)/,'').replace(/\*\*|`/g,''))
  .map(s=>s.replace(/^(?:可以从以下[^：:，,]{0,18}|以下是[^：:，,]{0,18}|当然可以|好的)[：:，,]\s*/,''))
  .filter(Boolean))]
}
function words(text){
 const lower=text.toLowerCase()
 return new Set([...(lower.match(/[a-z0-9]+/g)||[]),...Array.from(lower.matchAll(/(?=([\u3400-\u9fff]{2}))/g),m=>m[1])])
}
function compact(sentence){
 if(sentence.length<=52)return sentence
 const clauses=sentence.split(/[，,：:]/)
 const first=clauses[0].trim()
 return first.length>=10&&first.length<=52?first:first.length>52?first.slice(0,51)+'…':sentence.slice(0,51)+'…'
}
export function assignTitles(nodes,doc){
 const replies=doc.rows.filter(row=>row.role==='assistant')
 const frequency=new Map(),candidates=new Map()
 for(const r of replies){
  const parts=sentences(r.text)
  candidates.set(r.id,parts)
  for(const word of words(parts.join(' ')))frequency.set(word,(frequency.get(word)||0)+1)
 }
 function score(line){
  const tokens=words(line)
  let rarity=0
  for(const t of tokens)rarity+=Math.log((1+replies.length)/(frequency.get(t)||1))
  return rarity/Math.max(1,tokens.size)+Math.min(line.length,28)/28
   -(boilerplate.test(line)?4:0)-(line.length<5?2:0)
 }
 const summaries=new Map()
 for(const [id,parts] of candidates){
  let best='',highest=-Infinity
  for(const part of parts){
   const value=score(part)
   if(value>highest){best=part;highest=value}
  }
  if(best)summaries.set(id,compact(best))
 }
 const repliesTo=new Map(nodes.filter(n=>summaries.has(n.id)).map(n=>[n.parent,summaries.get(n.id)]))
 for(const n of nodes){
  const core=n.quote.replace(/^(?:请帮我看看|麻烦你帮我|能不能帮我|我想请问)[，,：:\s]*/,'')
  let title=n.splitAnswer?compact(n.quote):summaries.get(n.id)||compact(core||n.quote)
  const answer=repliesTo.get(n.uid)
  if(answer&&!summaries.has(n.id)&&/^(?:继续|具体呢|怎么做|举个例子|展开|为什么|可以吗|然后呢)[？?。！!]*$/.test(n.quote)){
   title=compact(n.quote+' '+answer)
  }
  const named=doc.titles?.[n.uid]
  const legacy=doc.edits[n.uid]
  n.label=named?.quote===n.quote&&named.label||legacy?.quote===n.quote&&legacy.label||title
 }
}
