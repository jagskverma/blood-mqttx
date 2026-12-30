import {setTimeout as sleep} from 'node:timers/promises'
export async function attach(port){
 const pages=await (await fetch('http://127.0.0.1:'+port+'/json')).json()
 const page=pages.find(p=>p.url.startsWith('app://'))
 const ws=new WebSocket(page.webSocketDebuggerUrl)
 await new Promise(r=>ws.onopen=r)
 let id=0
 const pending=new Map()
 ws.onmessage=e=>{const m=JSON.parse(e.data);pending.get(m.id)?.(m.result);pending.delete(m.id)}
 function send(method,params={}){ws.send(JSON.stringify({id:++id,method,params}));return new Promise(r=>pending.set(id,r))}
 async function run(expression){
  const x=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
  if(x.exceptionDetails)throw Error(x.exceptionDetails.exception?.description)
  return x.result.value
 }
 return {run,send,close:()=>ws.close()}
}
if(process.argv[1]?.endsWith('/cdp.mjs')){
 const c=await attach(+process.argv[2])
 console.log(await c.run(process.argv[3]||'document.body.innerText'))
 c.close()
}
