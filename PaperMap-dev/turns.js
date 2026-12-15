import {answerGroups} from './answer-index.js'
// A visible card owns a user message and the assistant messages that follow it.
export function turnTree(nodes,doc){
 const rows=new Map(doc.rows.map(r=>[r.id,r]))
 const cards=new Map(),owner=new Map()
 let lastQuestion
 for(const n of nodes){
  const user=rows.get(n.id)?.role==='user'
  const fixed=doc.edits[n.uid]?.quote===n.quote
  let id=lastQuestion||n.id
  if(user)id=n.id
  else if(fixed||n.splitAnswer)id=!fixed&&n.topicSource?n.uid:owner.get(n.parent)||n.uid
  if(user)lastQuestion=id
  if(!cards.has(id))cards.set(id,{id,parent:owner.get(n.parent),questions:[],answers:[]})
  const card=cards.get(id)
  owner.set(n.uid,id)
  if(user)card.questions.push(n)
  else if(!doc.removedAnswers?.[n.id])card.answers.push(n)
 }
 const byUid=new Map(nodes.map(n=>[n.uid,n]))
 // Materialize detached cards before moving their remaining passages into them.
 const moves=Object.entries(doc.lineMoves||{}).sort((a,b)=>Number(b[1]===null)-Number(a[1]===null))
 for(const [uid,to] of moves){
  const node=byUid.get(uid),source=cards.get(owner.get(uid))
  if(!node||!source)continue
  const field=source.questions.includes(node)?'questions':'answers'
  if(!source[field].includes(node))continue
  let target=cards.get(to)
  if(to===null){
   target={id:uid,parent:undefined,questions:[],answers:[]}
   cards.set(uid,target)
  }
  if(!target||target===source)continue
  source[field]=source[field].filter(n=>n!==node)
  target[field].push(node);owner.set(uid,target.id)
 }
 for(const card of cards.values()){
  if(!card.questions.length&&!card.answers.length){
   for(const child of cards.values())if(child.parent===card.id)child.parent=card.parent
   cards.delete(card.id)
  }
 }
 // Apply saved moves together. A later move may rely on an earlier detachment.
 for(const [from,to] of Object.entries(doc.branchParents||{})){
  if(cards.has(from)&&(to===null||cards.has(to)))cards.get(from).parent=to??undefined
 }
 const checked=new Set()
 for(const card of cards.values()){
  const path=new Set()
  let node=card
  while(node&&!checked.has(node.id)){
   if(path.has(node.id)){node.parent=undefined;break}
   path.add(node.id);node=cards.get(node.parent)
  }
  for(const id of path)checked.add(id)
 }
 for(const card of cards.values())card.groups=answerGroups(card,doc,rows)
 return {cards,owner}
}
export function validMove(cards,from,to){
 if(!cards.has(from)||!cards.has(to))return false
 for(let id=to;id!=null;id=cards.get(id)?.parent)if(id===from)return false
 return true
}

export function branchState(tree,doc,active){
 const {cards,owner}=tree
 const roots=new Set([...cards.values()].filter(c=>!c.parent||c.questions.some(n=>n.topicSource)).map(c=>c.id))
 for(const id of [doc.mainBranch,doc.currentBranch,...(doc.branchRoots||[])])if(cards.has(id))roots.add(id)
 const main=cards.has(doc.mainBranch)?doc.mainBranch:[...roots][0]
 const tips=new Map(),membership=new Map(),visible=new Map()
 for(const card of cards.values()){
  let root=card
  while(root.parent&&!roots.has(root.id)&&!membership.has(root.id))root=cards.get(root.parent)
  membership.set(card.id,membership.get(root.id)||root.id)
  for(const n of [...card.questions,...card.answers])visible.set(n.uid,n)
 }
 for(const [uid,id] of owner){
  if(visible.has(uid))tips.set(membership.get(id),visible.get(uid))
 }
 return {roots:[...roots],main,current:membership.get(owner.get(active?.uid))||main,tips}
}
