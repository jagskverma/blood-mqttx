// Process and pipe adapter. Blood generates the packets, timestamps complete
// output records, samples the process tree and verifies the results.
import {spawn} from 'node:child_process'
import fs from 'node:fs'
import {resolve} from 'node:path'
import {loadavg} from 'node:os'
import {setTimeout as sleep} from 'node:timers/promises'
import {createInterface} from 'node:readline'
const [label,kind,total]=process.argv.slice(2), n=Number(total)
const tape=kind==='trace'||kind==='window'
const local=tape||kind==='blood'
const desktop=kind==='window'
const exe={stable:'.lab/cli/mqttx-cli-macos-arm64',rust:'.lab/cli/mqttx-cli-rs-macos-arm64',
 blood:'./sounding-sub',trace:'./sounding-sub',window:'Sounding.app/Contents/MacOS/Sounding'}[kind]
if(!exe||!/^[a-z0-9-]+$/.test(label)||![3,32,10000,100000,1000000].includes(n))throw Error('bad trial')
const dir=resolve('.lab/head-'+label), home=dir+'/MQTTX-profile'
const file=home+(tape?'/session.st':'/packets.json')
const out='evidence/headless/'+label, data={label,kind,n,load:loadavg(),rss:[],sent:[],seen:[],us:[],ok:false}
const brokerPath='.lab/mosquitto-2.0.22/', now=Date.now, trial=desktop?{SOUNDING_TRIAL:'loopback'}:{}
const env={...process.env,HOME:home,SOUNDING_HOME:home,NO_COLOR:'1',...trial}
fs.mkdirSync(dir)
fs.mkdirSync(home)
if(desktop)fs.copyFileSync('lab/profiles.json',home+'/profiles.json')
function size(dir){
 return fs.readdirSync(dir,{withFileTypes:true}).reduce((sum,f)=>sum+(f.isDirectory()?size(dir+'/'+f.name):f.isFile()?fs.statSync(dir+'/'+f.name).size:0),0)
}
const procs=[]
let phase='launch',brokerLog='',problem='',start=0,subscribed=0,tail=0
function child(path,args,opts={}){
 const p=spawn(path,args,{env,stdio:['ignore','ignore','pipe'],...opts})
 p.on('error',e=>{problem=e.message})
 procs.push(p)
 return p
}
const lines=(stream,fn)=>createInterface({input:stream}).on('line',fn)
async function wait(test,name,ms=12000){
 const deadline=now()+ms
 while(!test()){
   if(problem)throw Error(problem)
   if(now()>=deadline)throw Error('Timed out at '+name)
   await sleep(1)
 }
}
async function send(first,last){
 const p=child('.lab/stream',[],{env:{...env,FIRST:String(first),LAST:String(last),RATE:'0'}})
 lines(p.stderr,s=>{
   if(s.startsWith('SENT ')){
    const [,id,,us]=s.split(' ')
    data.sent.push([+id,+us])
   }
 })
 await new Promise((yes,no)=>p.on('close',code=>code===0?yes():no(Error('publisher '+code))))
}
async function stop(p){
 if(p.exitCode!=null||p.signalCode)return
 p.kill()
 for(let i=0;i<40&&p.exitCode==null&&!p.signalCode;i++)await sleep(25)
 if(p.exitCode==null&&!p.signalCode)p.kill('SIGKILL')
}
try{
 const broker=child(brokerPath+'src/mosquitto',['-c','lab/headless.conf'])
 lines(broker.stderr,s=>{
   brokerLog+=s+'\n'
   if(!subscribed&&s.endsWith(': desk 1 plant/#'))subscribed=now()
   if(s.includes('Outgoing messages are being dropped'))problem='broker drops'
 })
 await wait(()=>brokerLog.includes('running'),'broker',2000)
 const fd=fs.openSync(dir+'/witness','wx')
 const witness=child(brokerPath+'client/mosquitto_sub',['-h','127.0.0.1','-p','28873','-t','plant/#','-i','witness','-C',String(n),'-F','%t|%p'],{stdio:['ignore',fd,'pipe']})
 fs.closeSync(fd)
 await wait(()=>brokerLog.includes('witness 0 plant/#'),'witness',2000)
 const args=desktop?[]:local?['127.0.0.1','28873','plant/#','1','desk',...(tape?['--trace',file]:[])]:
  ['sub','-h','127.0.0.1','-p','28873','-t','plant/#','-q','1','-V','3.1.1','-i','desk','--output-mode','clean']
 data.command=[exe,...args]
 data.installed=desktop?size('Sounding.app'):fs.statSync(exe).size
 const sink=tape?'ignore':fs.openSync(file,'wx')
 start=now()
 const app=child(exe,args,{stdio:['ignore',sink,'pipe']})
 if(!tape)fs.closeSync(sink)
 lines(app.stderr,s=>{
   if(s.startsWith('COUNT ')){if(+s.split(' ')[1]===n)tail=now()}
   else fs.appendFileSync(dir+'/client.log',s+'\n')
 })
 app.on('exit',(code,sig)=>{problem='client exit '+(code??sig)})
 const sampler=child('.lab/sampler',[app.pid,broker.pid,witness.pid,process.pid].map(String))
 lines(sampler.stderr,s=>{
   const [when,...r]=s.split(' ').map(Number)
   if(r.length!==9||r[0]+r[1]>3000000){problem='memory guard';return}
   data.rss.push([when-start,phase,...r])
 })
 await wait(()=>subscribed,'subscription')
 data.startup=subscribed-start
 phase='idle'
 await sleep(900)
 data.before=size(home)
 const watcher=child('.lab/observe',[file,String(n),tape?'trace':'json'])
 lines(watcher.stderr,s=>{
   const [tag,id,time]=s.split(' ')
   if(tag==='WATCH')data.expected=+id
   if(tag==='SEEN')data.seen.push([+id,+time])
 })
 await wait(()=>data.expected,'observer')
 phase='stream'
 data.start=now()
 if(n<1000){
   for(let i=1;i<=n;i++){
     await send(i,i)
     await wait(()=>data.seen.length===i,'single packet '+i,3500)
     if(i<n)await sleep(80)
   }
 }else{
   await send(1,n)
   await wait(()=>data.seen.at(-1)?.[0]===n,'complete output',90000)
 }
 data.duration=data.seen.at(-1)[1]/1000-data.start
 data.publisher=data.sent.at(-1)[1]/1000-data.start
 if(desktop){await wait(()=>tail,'native tail'); data.renderMs=tail-data.start}
 await wait(()=>witness.exitCode===0,'witness end')
 phase='steady'
 await sleep(1100)
 data.bytes=fs.statSync(file).size
 data.growth=size(home)-data.before
 data.loadEnd=loadavg()
 data.us=data.sent.map(([id,t],i)=>{
   if(data.seen[i]?.[0]!==id)throw Error('mismatched watermark')
   return data.seen[i][1]-t
 })
 if(problem||data.expected!==data.bytes||data.us.length!==Math.min(n,n<1000?n:n/1000)||
    !data.rss.some(r=>r[1]==='idle')||!data.rss.some(r=>r[1]==='steady'))throw Error(problem||'incomplete run')
 data.ok=true
 console.log(label,n,data.startup,data.duration,data.bytes,Math.min(...data.us),Math.max(...data.us))
}finally{
 for(const p of procs.reverse())await stop(p)
 fs.writeFileSync(out+'-broker.log',brokerLog)
 fs.writeFileSync(out+'.json',JSON.stringify(data)+'\n')
}
