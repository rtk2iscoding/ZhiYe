import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {route} from './logic.js'
const corpus=JSON.parse(readFileSync(new URL('./thesis-corpus.json',import.meta.url)))
const rows=corpus.flatMap((t,i)=>['q','a'].map((role)=>({id:role+i,role:role==='q'?'user':'assistant',text:t[role]})))
const {nodes}=route({rows,edits:{}})
const byId=new Map(nodes.map(n=>[n.id,n])),byUid=new Map(nodes.map(n=>[n.uid,n]))
const last=new Map(),first=new Map()
let parents=0,topics=0,titles=0
for(const [i,t] of corpus.entries()){
 for(const role of ['q','a']){
  const node=byId.get(role+i)
  assert.ok([...node.label].length<=20,node.label)
  const parent=role==='a'?'q'+i:last.get(t.topic)??(i?'q0':undefined)
  parents+=Number(byUid.get(node.parent)?.id===parent)
  titles+=Number(node.label.includes(t[role+'key']))
  if(i&&!first.has(t.topic))first.set(t.topic,'q'+i)
  let ancestor=node
  while(ancestor&&![...first.values()].includes(ancestor.id))ancestor=byUid.get(ancestor.parent)
  topics+=Number(i?ancestor?.id===first.get(t.topic):!ancestor)
 }
 last.set(t.topic,'a'+i)
}
const n=rows.length
console.log(`${corpus.length} turns, ${n} nodes: topic ${topics}/${n}, title ${titles}/${n}, parent ${parents}/${n}`)
assert.ok(topics/n>=.90&&titles===n&&parents/n>=.95)
