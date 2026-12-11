import React,{useState} from 'react'
export function Copy({text}){
 const [label,set]=useState('复制全文')
 async function copy(){
  try{await navigator.clipboard.writeText(text);set('已复制')}
  catch{set('请选中文本复制')}
  setTimeout(()=>set('复制全文'),1800)
 }
 return <button onClick={copy}>{label}</button>
}
function Match({text,term}){
 const at=term?text.toLowerCase().indexOf(term):-1
 if(at<0)return text
 return <>{text.slice(0,at)}<mark>{text.slice(at,at+term.length)}</mark>{text.slice(at+term.length)}</>
}
export function Archive({doc,query,history,locate,loaded,waiting}){
 const term=query.trim().toLowerCase()
 const results=[]
 let index=0
 for(const r of doc.rows){
  if(r.role!=='user')continue
  index++
  const versions=doc.history[r.id]||[]
  const entries=history?versions:[r]
  entries.forEach((item,i)=>{
   if(item.text.toLowerCase().includes(term))results.push({item,index,version:history?versions.length-i:0,current:r})
  })
 }
 return <main className="archive" key={query}>
 <small>{results.length} 条匹配 · {history?'每条提示词最多保留 10 个旧版本':'按对话顺序排列'}</small>
 {!results.length&&<article>{history?'未找到旧版本。仅能显示采集过的修改记录。':'本地没有匹配的提示词。可以补载更早消息。'}</article>}
 {results.map(({item,index,version,current})=><article key={JSON.stringify([item.id,version])}>
 <small>提问 {index}　{version?'前 '+version+' 版':loaded.has(item.id)?'页面已加载':'本地存档'}</small>
 <div className="full"><Match text={item.text} term={term}/></div>
 {version>0&&<details><summary>查看当前版本</summary><div className="full">{current.text}</div></details>}
 <footer><Copy text={item.text}/>{!version&&<button disabled={waiting} onClick={()=>locate(item)}>定位原文</button>}</footer>
 </article>)}
 </main>
}
