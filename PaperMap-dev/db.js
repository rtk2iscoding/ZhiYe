let ready
function connect(){
 return ready??=new Promise((resolve,reject)=>{
 const r=indexedDB.open('papermap',1)
 r.onupgradeneeded=()=>r.result.createObjectStore('maps')
 r.onsuccess=()=>resolve(r.result)
 r.onerror=()=>{ready=undefined;reject(r.error)}
 })
}
export async function update(key,fn){
 const db=await connect()
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('maps','readwrite'),s=tx.objectStore('maps'),q=s.get(key)
  let result
  q.onsuccess=()=>{
   try{
    result=fn(q.result||{key,rows:[],edits:{},history:{}})
    if(result)s.put(result,key);else s.delete(key)
   }catch(e){tx.abort();reject(e)}
  }
  tx.oncomplete=()=>resolve(result)
  tx.onabort=()=>reject(tx.error||Error('保存中断'))
 })
}
