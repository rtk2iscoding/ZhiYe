// A visible card owns a user message and the assistant messages that follow it.
export function turnTree(nodes,doc){
 const roles=new Map(doc.rows.map(r=>[r.id,r.role]))
 const cards=new Map(),owner=new Map()
 let lastQuestion
 for(const n of nodes){
  const user=roles.get(n.id)==='user'
  const id=user?n.id:n.splitAnswer&&n.topicSource?n.uid:(n.splitAnswer&&owner.get(n.parent))||lastQuestion||n.id
  if(user)lastQuestion=id
  if(!cards.has(id))cards.set(id,{id,parent:owner.get(n.parent),questions:[],answers:[]})
  const card=cards.get(id)
  owner.set(n.uid,id)
  if(user)card.questions.push(n)
  else if(!doc.removedAnswers?.[n.id])card.answers.push(n)
 }
 for(const card of cards.values()){
  if(!card.questions.length&&!card.answers.length){
   for(const child of cards.values())if(child.parent===card.id)child.parent=card.parent
   cards.delete(card.id)
  }
 }
 for(const [from,to] of Object.entries(doc.branchParents||{})){
  if(validMove(cards,from,to))cards.get(from).parent=to
 }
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
 const tips=new Map(),membership=new Map()
 for(const card of cards.values()){
  let root=card
  while(root.parent&&!roots.has(root.id))root=cards.get(root.parent)
  membership.set(card.id,root.id)
  const tip=[...card.questions,...card.answers].at(-1)
  if(tip)tips.set(root.id,tip)
 }
 return {roots:[...roots],main,current:membership.get(owner.get(active?.uid))||main,tips}
}
