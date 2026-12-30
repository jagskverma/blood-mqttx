// Only process supervision and raw pipes. All MQTT and timing endpoints
// are native binaries, including the standard stdout clients.
import fs from 'node:fs'
import {spawn,spawnSync} from 'node:child_process'
import {createInterface} from 'node:readline'
import {setTimeout as sleep} from 'node:timers/promises'
import {loadavg} from 'node:os'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const [id,route,source,kind,repeat='1']=process.argv.slice(2)
assert(/^[a-z0-9-]+$/.test(id))
const rep=Number(repeat), real=['timed','hsl'].includes(source), live=source==='timed', dir='.lab/limit/', base=dir+id+'/', out='evidence/limit/'+id
const meta=JSON.parse(fs.readFileSync('evidence/limit/data.json'))[source], total=meta.n*rep
const direct=route==='direct', drain=route.startsWith('drain'), original=route.includes('orig'), witness=route.endsWith('w')
const root=dir+'feed', home=resolve(base+'home')
const data={id,route,source,kind,rep,total,load:loadavg(),ok:false,events:[],clients:[]}
const env={...process.env,HOME:home,NO_COLOR:'1'}
delete env.TOKIO_WORKER_THREADS
delete env.LIMIT_BATCH
delete env.LIMIT_LOCAL
delete env.PROBE_MODE
delete env.PROBE_INLINE
fs.mkdirSync(base)
fs.mkdirSync(home)
const dest=home+'/session.st'
const kids=[]
let err='',finished=false,logs=''
function child(bin,args=[],options={},onLine=()=>{}){
 const p=spawn(bin,args,{env,stdio:['pipe','ignore','pipe'],...options})
 kids.push(p)
 p.on('error',e=>err=e.message)
 lines(p,onLine)
 return p
}
function lines(p,fn){createInterface({input:p.stderr}).on('line',fn)}
async function until(test,note,limit=15000){
 const due=Date.now()+limit
 while(!test()){
   if(err)throw Error(err)
   if(Date.now()>due)throw Error('timeout '+note)
   await sleep(2)
 }
 if(err)throw Error(err)
}
async function stop(p){
 if(p.exitCode!==null||p.signalCode)return
 p.kill()
 for(let i=0;i<25&&p.exitCode===null&&!p.signalCode;i++)await sleep(10)
 if(p.exitCode===null&&!p.signalCode)p.kill('SIGKILL')
}
function meter(p){
 const res=spawnSync(root,['meter',String(p.pid)],{encoding:'utf8'})
 if(res.status!==0)throw Error('meter '+p.pid+' '+res.stderr)
 const [tag,userNS,systemNS,unixCalls,switches,threads,rss,physical,high]=res.stderr.trim().split(' ').map(Number)
 return {userNS,systemNS,unixCalls,switches,threads,rss,physical,high}
}
function input(s){
 const [tag,v]=s.split(' ')
 if(tag==='LISTEN')data.listening=true
 else if(tag==='READY')data.ready=true
 else if(tag==='DRAIN')data.drain=+v
 else if(tag==='BEGIN')data.begin=+v
 else if(tag==='SENT')data.sent=+v
 else if(tag==='TX')data.events.push(+v)
 else if(s.length&&!finished)err='feed '+s
}
const targets=[]
let broker,peer,sender,ref
const map={stable:'.lab/cli/mqttx-cli-macos-arm64',rust:'.lab/cli/mqttx-cli-rs-macos-arm64',rebuilt:dir+'rebuilt',batch:dir+'diagnostic',local:dir+'diagnostic',both:dir+'diagnostic',blood:'./sounding-sub',trace:'./sounding-sub',single:dir+'unbatched/sounding-sub'}
async function client(k){
 const tcp=direct?'28875':'28873',filter=real?'/hfp/#':'plant/#',clientId=live?k:'desk'
 const trace=k==='trace',path=trace?dest:base+k+'.json'
 const probe=/^(inline|queue|wide)(serde|reuse|borrow|manual|raw)$/.exec(k)
 const native=['blood','trace','single','old','plain','oldmeter','newmeter','big'].includes(k)
 if(k==='old')map[k]='.lab/perf/old/sounding-sub'
 if(k==='big')map[k]='.lab/perf/big/sounding-sub'
 if(k==='plain')map[k]='.lab/perf/plain/sounding-sub'
 if(k==='oldmeter'||k==='newmeter')map[k]='.lab/perf/'+k+'/sounding-sub'
 const a=native?['127.0.0.1',tcp,filter,'1',clientId,...(trace?['--trace',path]:[])]:
    ['sub','-h','127.0.0.1','-p',tcp,'-t',filter,'-q','1','-V','3.1.1','-i',clientId,'--output-mode','clean']
 const mode={...env}
 if(probe){
   map[k]=probe[1]==='wide'?'.lab/perf/large':'.lab/perf/probe'
   mode.PROBE_MODE=probe[2]
   mode.LIMIT_BATCH=String(total)
   if(probe[1]!=='queue')mode.PROBE_INLINE='1'
 }
 if(k==='batch'||k==='both')mode.LIMIT_BATCH=String(total)
 if(k==='local'||k==='both')mode.LIMIT_LOCAL='1'
 const fd=trace?'ignore':fs.openSync(path,'wx')
 const r={k,marks:[],command:[map[k],...a],rss:[]}
 data.clients.push(r)
 const p=child(map[k],a,{env:mode,stdio:['ignore',fd,'pipe']},s=>{
   if(s.startsWith('STAGES ')){
      const [,encode_ns,write_ns,writes]=s.split(' ').map(Number)
      r.stages={encode_ns,write_ns,writes}
   }
   if(s)fs.appendFileSync(base+k+'.log',s+'\n')
 })
 if(!trace)fs.closeSync(fd)
 p.on('exit',()=>{if(!finished)err='client exited '+k})
 await until(()=>direct?data.ready:logs.includes(': '+clientId+' 1 '+filter),'subscribe '+k)
 const marks=base+k+'-marks'
 // Topic, pipe separator, unescaped payload and newline. MQTT remaining
 // length uses one octet for the small cases and two on the HSL archive.
 const plain=k==='plain'||probe?.[2]==='raw'
 const needed=plain?meta.wire-(real?3:2)*meta.n:trace?meta.trace:meta.bytes
 const thresholds=live?JSON.parse(fs.readFileSync(dir+'timed-marks.json')):Array.from({length:rep},(_,i)=>needed*(i+1))
 fs.writeFileSync(marks,JSON.stringify(thresholds))
 let ready=false
 const watch=child(root,['observe',path,marks,source],{},s=>{
   const [tag,i,at]=s.split(' ')
   if(tag==='READY')ready=true
   else if(tag==='MARK')r.marks[+i]=+at
   else if(!finished)err='monitor '+s
 })
 await until(()=>ready,'watcher')
 child('.lab/sampler',[p.pid,broker?.pid||0,ref?.pid||0,process.pid].map(String),{},s=>{
  const row=s.split(' ').map(Number)
  if(row.length===10)r.rss.push(row)
  if(row[1]+row[2]>3000000)err='memory limit'
 })
 targets.push({r,p,path,thresholds})
}
try{
 if(direct||drain){
   peer=child(root,[drain?'drain':'direct',drain?'pub':source,repeat],{},input)
   await until(()=>data.listening,'stand-in')
 }else{
   broker=child('.lab/mosquitto-2.0.22/src/mosquitto',['-c','lab/headless.conf'],{},s=>{
     logs+=s+'\n'
     if(s.includes('Outgoing messages are being dropped'))err='broker drop'
   })
   await until(()=>logs.includes('running'),'mosquitto')
   if(witness){
      const fd=fs.openSync(base+'witness','wx')
      ref=child('.lab/mosquitto-2.0.22/client/mosquitto_sub',['-h','127.0.0.1','-p','28873','-t',real?'/hfp/#':'plant/#','-i','witness','-C',String(total),'-F','%t|%p'],{stdio:['ignore',fd,'pipe']})
      fs.closeSync(fd)
      await until(()=>logs.includes('witness 0 '),'witness')
   }
 }
 if(!drain)for(const k of live?(kind==='pair'?['old','blood']:['stable','rust','blood']): [kind])await client(k)
 if(!original){
    if(!direct)sender=child(root,[drain?'standalone':'mosq',source==='tiny'?'pub':source,repeat],{},input)
    await until(()=>data.ready,'source')
 }
 await sleep(300)
 for(const {r,p} of targets)r.before=meter(p)
 if(broker)data.server0=meter(broker)
 if(original){
    data.begin=Date.now()*1000
    sender=child('.lab/stream',[],{env:{...env,FIRST:'1',LAST:String(total),RATE:'0',...(drain?{CHECK_ONLY:'1'}:{})}},s=>{
       const [tag,id,ms,us]=s.split(' ')
       if(tag==='SENT' && +id===total)data.sent=+us
    })
 }else (direct?peer:sender).stdin.write('1')
 await until(()=>data.sent&&(drain?data.drain:targets.every(t=>t.r.marks.length===t.thresholds.length)),'completion',100000)
 for(const {r,p,path,thresholds} of targets){
    r.after=meter(p)
    r.bytes=fs.statSync(path).size
    assert.equal(r.bytes,thresholds.at(-1))
    r.complete=r.marks.at(-1)-data.begin
    if(live){
       assert.equal(data.events.length,total)
       r.delay=r.marks.map((t,i)=>t-data.events[i])
    }
 }
 if(broker)data.server1=meter(broker)
 if(witness)await until(()=>ref.exitCode===0,'witness finished')
 if(kind.endsWith('meter'))await until(()=>targets[0].r.stages?.writes>0,'stage counters')
 await sleep(150)
 if(drain)data.complete=data.drain-data.begin
 data.loadEnd=loadavg()
 data.ok=true
 console.log(id,route,source,kind,total,'sent',data.sent-data.begin,'complete',data.complete||data.clients[0].complete)
}finally{
 finished=true
 for(const p of kids.reverse())await stop(p)
 fs.writeFileSync(out+'.json',JSON.stringify(data)+'\n')
 if(logs)fs.writeFileSync(out+'.log',logs)
}
