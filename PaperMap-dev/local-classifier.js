// Multinomial naive Bayes, fitted from previously identified branches of this chat.
const framing=/回到|刚才|之前|刚刚|那一点|那部分|那一个|的那个|的话题|接着|继续|一下|讲的|提到|说的|怎么写|怎么做|展开|具体|比如|举例|例子|为什么|能不能/g
function features(text){
 const tokens=[]
 for(const [part] of text.toLowerCase().replace(framing,' ').matchAll(/[\u3400-\u9fff]+|[a-z][a-z-]+/g)){
  if(/^[a-z]/.test(part)){tokens.push(part);continue}
  for(let i=0;i+1<part.length;i++)tokens.push(part.slice(i,i+2))
 }
 return tokens
}
export class LocalTopicClassifier{
 constructor(){this.classes=new Map()}
 learn(topic,text){
  if(!topic)return
  let counts=this.classes.get(topic)
  if(!counts){
   counts={words:new Map(),total:0}
   this.classes.set(topic,counts)
  }
  for(const token of features(text)){
   counts.words.set(token,(counts.words.get(token)||0)+1)
   counts.total++
  }
 }
 predict(quote,scope){
  const classes=[...this.classes].filter(([topic])=>topic.source.root===scope.root&&topic.source.version===scope.version)
  if(!classes.length)return
  const terms=[...new Set(features(quote))].filter(t=>classes.some(([,c])=>c.words.has(t)))
  if(!terms.length)return
  // Smooth word probabilities with the shared vocabulary; equal topic priors avoid favoring longer branches.
  const vocab=new Set()
  for(const [,c] of classes)for(const word of c.words.keys())vocab.add(word)
  const scores=classes.map(([topic,c])=>{
   const score=terms.reduce((s,t)=>s+Math.log(((c.words.get(t)||0)+1)/(c.total+vocab.size)),0)
   return {topic,score,matched:terms.filter(t=>c.words.has(t)).length}
  }).sort((a,b)=>b.score-a.score)
  const [best,second]=scores
  const weak=!second||best.matched<Math.ceil(terms.length/2)||best.score-second.score<Math.log(4)
  return {topic:best.topic,weak}
 }
}
