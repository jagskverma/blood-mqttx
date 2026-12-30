// Independent reference output. Node's JSON.stringify and Buffer match the
// upstream JSON contract. The Blood encoder and MQTT library are not used.
import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const d='.lab/limit/'
const records=fs.readFileSync(d+'hsl.txt','utf8').trimEnd().split('\n').map(line=>{
 const i=line.indexOf(' {"')
 assert(i>0)
 const topic=line.slice(0,i),payload=line.slice(i+1)
 const {tst}=Object.values(JSON.parse(payload))[0], at=Date.parse(tst)
 assert(topic.startsWith('/hfp/')&&!/[+#]/.test(topic)&&Number.isSafeInteger(at))
 return {topic,payload,at,line}
})
assert.equal(records.length,77428)
// Event time is distinct from the unknown MQTT arrival time. Include
// empty seconds within this route's span when reporting its event rate.
const seconds=records.map(r=>Math.floor(r.at/1000)).sort((a,b)=>a-b)
const first=seconds[0],last=seconds.at(-1)
const bins=new Array(last-first+1).fill(0)
for(const t of seconds) bins[t-first]++
bins.sort((a,b)=>a-b)
const rank=q=>bins[Math.ceil(bins.length*q)-1]
const profile={firstUTC:new Date(first*1000),lastUTC:new Date(last*1000),seconds:bins.length,
  activeSeconds:bins.filter(n=>n>0).length,events:seconds.length,mean:seconds.length/bins.length,
  p50:rank(0.50),p95:rank(0.95),p99:rank(0.99),max:rank(1)}
fs.writeFileSync('evidence/limit/event-rate.json',JSON.stringify(profile,null,2)+'\n')
const timed=records.slice(0,records.findIndex(r=>r.at-records[0].at>=30000))
fs.writeFileSync(d+'timed.txt',timed.map(r=>r.line+'\n').join(''))
const meta={}
for(const [name,rows] of [['timed',timed],['hsl',records]]){
 const schedule=[],marks=[],tt=[],all=new Set()
 const files=['standard','rust'].map(variant=>fs.openSync(d+name+'-'+variant+'.json','w'))
 const ids=fs.openSync(d+name+'-witness','w')
 let bytes=0,trace=42,wire=0,late=0,tb=0,then=0
 for(const {topic,payload,at} of rows){
   const raw=Buffer.from(payload),length=2+Buffer.byteLength(topic)+raw.length
   assert(length>=128&&length<16384)
   wire+=length+3; trace+=length+18; all.add(topic);tt.push(raw.length);tb+=Buffer.byteLength(topic)
   let offset=1000*(at-rows[0].at)
   if(offset<then){late++;offset=then}
   then=offset
   schedule.push({at:offset,end:wire})
   const head={cmd:'publish',retain:false,qos:0,dup:false}
   let width=0
   for(const [i,fields] of [{length,topic},{topic,length}].entries()){
     const packet={...head,...fields,payload:raw}
     const chunk=Buffer.from(JSON.stringify({topic,payload,packet},null,2)+'\n')
     if(i)assert.equal(width,chunk.length)
     width=chunk.length
     assert.equal(fs.writeSync(files[i],chunk),width)
   }
   bytes+=width
   marks.push(bytes)
   fs.writeSync(ids,topic+'|'+payload+'\n')
 }
 for(const f of [...files,ids])fs.closeSync(f)
 if(name==='timed'){fs.writeFileSync(d+'schedule.json',JSON.stringify(schedule));fs.writeFileSync(d+'timed-marks.json',JSON.stringify(marks))}
 tt.sort((a,b)=>a-b)
 meta[name]={n:rows.length,bytes,trace,wire,late,topics:all.size,topicBytes:tb,payloadBytes:tt.reduce((a,b)=>a+b,0),min:tt[0],median:tt[Math.floor(tt.length/2)],max:tt.at(-1),first:new Date(rows[0].at),last:new Date(rows.at(-1).at)}
}
for(const [name,n] of [['tiny',1000000],['warm',10000]]){
 const counts=Array.from({length:n/1000},(_,i)=>(i+1)*1000)
 const digits=m=>Array.from({length:String(m).length},(_,i)=>m-10**i+1).reduce((a,b)=>a+b)
 const json=m=>306*m+13*(digits(m)-m)+2*Math.ceil(m/10000)
 meta[name]={n,bytes:json(n),trace:42+33*n+digits(n)+Math.ceil(n/10000),wire:17*n+digits(n)+Math.ceil(n/10000)}
 fs.writeFileSync(d+name+'-marks.json',JSON.stringify(counts.map(json)))
}
for(const name of ['tiny','pub','warm','hsl','timed']){
 execFileSync(d+'feed',['prepare',name],{stdio:'inherit'})
 assert.equal(fs.statSync(d+name+'.raw').size,meta[name==='pub'?'tiny':name].wire)
}
fs.writeFileSync('evidence/limit/data.json',JSON.stringify(meta,null,2)+'\n')
