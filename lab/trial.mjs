// Platform adapter. Runs one Electron/AppKit pair member under the same
// process-tree sampler. Workload and order come from the Blood runner.
import {spawn,execFileSync} from 'node:child_process'
import * as fs from 'node:fs'
import {resolve} from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'
import {createInterface} from 'node:readline'
import {attach} from './cdp.mjs'
import {loadavg} from 'node:os'
const [name,kind,rate,probeN,filters,...ends]=process.argv.slice(2)
if(!/^[a-z0-9-]+$/.test(name)||!['x','s'].includes(kind)||!ends.length)throw Error('bad trial')
const check=process.env.CHECK_ONLY==="1",port=check?28874:28873,cdp=check?19235:19234
const X=kind==='x', n=+ends.at(-1), base=resolve('.lab/'+name), home=base+'/MQTTX-profile'
const stamp=()=>Date.now(), bin=X?'.lab/orig/MQTTX.app':process.env.BASE_APP||'Sounding.app'
const mosq='.lab/mosquitto-2.0.22/', root=resolve(bin+'/Contents/MacOS/'+(X?'MQTTX':'Sounding'))
fs.mkdirSync(base)
if(X)fs.cpSync('.lab/MQTTX-seed',home,{recursive:true})
else {fs.mkdirSync(home);fs.copyFileSync('lab/profiles.json',home+'/profiles.json')}
if(check){
 if(X)execFileSync("sqlite3",[home+"/MQTTX.db","update ConnectionEntity set port=28874"])
 else fs.writeFileSync(home+"/profiles.json",fs.readFileSync("lab/profiles.json","utf8").replace("28873","28874"))
 fs.writeFileSync(base+"/broker.conf",fs.readFileSync("lab/broker.conf","utf8").replace("28873","28874"))
}
function bytes(dir){
 if(check)return 0
 let total=0
 for(const f of fs.readdirSync(dir,{withFileTypes:true})){
  if(f.isDirectory())total+=bytes(dir+'/'+f.name)
  if(f.isFile())try{total+=fs.statSync(f.parentPath+'/'+f.name).size}catch{}
 }
 return total
}
const data={gap:+process.env.GAP||0,poll:+process.env.PROBE_MS||1,traces:[],memory:[],sendUS:[],observed:[],name,kind,rate:+rate,n,load:loadavg(),installed:bytes(bin),initial:bytes(home),rss:[],display:[],filter:[],stages:[],reconnects:[],sent:[],visible:[],lag:[]}
let broker,sub,app,c,sampler,tail='',received=0,phase='startup',log=''
const save=()=>!check&&fs.writeFileSync('evidence/'+name+'.json',JSON.stringify(data)+'\n')
async function until(test,label,limit=15000,interval=16){
 const t=stamp()
 while(stamp()-t<limit){
  if(await test())return
  if(app?.exitCode!=null)throw Error('app exited '+app.exitCode)
  await sleep(interval)
 }
 throw Error('timeout '+label+' '+tail)
}
function startSampler(){
 sampler=spawn('.lab/sampler',[app.pid,broker.pid,sub.pid,process.pid].map(String))
 createInterface({input:sampler.stderr}).on('line',line=>{
  const [when,...fields]=line.split(' ').map(Number)
  if(fields.length!==9||!fields.every(Number.isFinite))throw Error('sampler '+line)
  data.rss.push([when-start,phase,...fields])
  if(fields[0]+fields[1]>5000000){save();app.kill()}
 })
}
const lastRow='[...document.querySelectorAll(".msg-left-item .left-payload")].at(-1)?.innerText||""'
async function observe(){
 if(X)tail=await c.run(lastRow)
 const id=tail.trim().match(/P[01]-(\d+)$/)
 if(id && +id[1]>(data.visible.at(-1)?.[0]??0))data.visible.push([+id[1],stamp()])
}
async function visible(text){
 await observe()
 return tail.trim().endsWith(text)&&tail.includes('plant/')
}
async function send(first,last,speed){
 const p=spawn('.lab/stream',[],{env:{...process.env,FIRST:String(first),LAST:String(last),RATE:String(speed)}})
 let sent=0
 createInterface({input:p.stderr}).on('line',line=>{
  if(line.startsWith('SENT ')){const [,i,t,us]=line.split(' ');sent=+t;if(+i<=+probeN)data.sendUS.push(+us);data.sent.push([+i,+t])}
 })
 await new Promise((ok,no)=>p.on('close',code=>code===0?ok():no(Error('publisher '+code))))
 return sent
}
async function stop(p){
 if(!p||p.exitCode!=null||p.signalCode)return
 p.kill()
 for(let i=0;i<40&&p.exitCode==null&&!p.signalCode;i++)await sleep(50)
 if(p.exitCode==null&&!p.signalCode)p.kill('SIGKILL')
}
let start=0
try {
 let conf=check?base+'/broker.conf':'lab/broker.conf'
 data.queue=+rate===0 && n===1000000 && !process.env.SMALL_QUEUE ? 1200000 : 200000
 if(data.queue!==200000){
   fs.writeFileSync(base+'/burst.conf',fs.readFileSync(conf,'utf8').replace('max_queued_messages 200000','max_queued_messages '+data.queue))
   conf=base+'/burst.conf'
 }
 if(process.env.NO_NAGLE){
   fs.writeFileSync(base+'/fast.conf','set_tcp_nodelay true\n'+fs.readFileSync(conf))
   conf=base+'/fast.conf'
 }
 broker=spawn(mosq+'src/mosquitto',['-c',conf])
 broker.stderr.on('data',b=>{log+=b;fs.appendFileSync(base+'/broker.log',b)})
 await until(()=>log.includes('running'),'broker',2000)
 sub=spawn(mosq+'client/mosquitto_sub',['-h','127.0.0.1','-p',String(port),'-t','plant/#','-i','witness','-C',String(n),'-F','%t|%p'],{stdio:['ignore',fs.openSync(base+'/witness','w'),'inherit']})
 await until(()=>log.includes('as witness'),'witness')
 start=stamp()
 app=spawn(root,X?['--user-data-dir='+home,'--remote-debugging-port='+cdp,'--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost']:[],{env:{...process.env,HOME:home,SOUNDING_HOME:home,SOUNDING_TRIAL:'loopback'},stdio:['ignore','ignore',X?'ignore':'pipe']})
 let ready=false
 if(!X)createInterface({input:app.stderr}).on('line',line=>{
  if(line.startsWith('MEM '))data.memory.push(line)
  if(line.startsWith('LAT '))data.traces.push(line.split(' ').slice(1).map(Number))
  if(line.startsWith('COUNT ')&&phase==='probe')data.observed.push([stamp(),line])
  if(line==='READY')ready=true
  if(line.startsWith('COUNT ')){tail=line;received=+line.split(' ')[1]}
 })
 if(!check)startSampler()
 if(X){
  await until(async()=>{try{c=await attach(cdp);return !!c}catch{return false}},'devtools')
  const connect='[...document.querySelectorAll("button")].find(b=>b.innerText.trim()=="Connect" && b.offsetWidth>0)'
  await until(()=>c.run('!!'+connect+' && document.body.innerText.includes("plant/#")'),'connect button')
  data.startup=stamp()-start
  await c.run(connect+'.click()')
 }else{
  await until(()=>ready,'native ready')
  data.startup=stamp()-start
 }
 await until(()=>log.includes('as desk '),'connected')
 phase='idle';await sleep(1300)
 data.before=bytes(home)
 phase='probe'
 for(let i=1;i<=+probeN;i++){
  let sent=await send(i,i,0)
  await until(()=>visible('P'+i%2+'-'+i),'probe '+i,8000,data.poll)
  data.display.push(stamp()-sent)
  if(data.gap)await sleep(data.gap)
 }
 let first=+probeN+1
 for(const end of ends.map(Number)){
  phase='stream'
  const t=stamp()
  let sampling=false
  const monitor=setInterval(async()=>{
   if(sampling)return
   sampling=true
   try{await observe()}finally{sampling=false}
  },50)
  let sent
  try{sent=await send(first,end,rate)}finally{clearInterval(monitor)}
  while(sampling)await sleep(5)
  let shown=true
  try{await until(()=>visible('P0-'+end),'tail '+end,45000,50)}catch{shown=false}
  const duration=stamp()-t
  let savedMs=null, savedRows=null
  if(+rate===0 && shown && !log.includes('Outgoing messages are being dropped')){
    if(X){
      const q='select coalesce(max(rowid),0) from MessageEntity'
      const deadline=stamp()+90000
      while(stamp()<deadline){
        try{savedRows=+execFileSync('sqlite3',['-readonly',home+'/MQTTX.db',q],{stdio:['ignore','pipe','ignore']})}catch{}
        if(savedRows>=end+data.stages.length){savedMs=stamp()-t;break}
        await sleep(50)
      }
    } else {
      savedRows=received
      if(received>=end+data.stages.length)savedMs=duration
    }
  }
  data.stages.push({first,end,duration,savedMs,savedRows,sent:sent-t,shown,tail,received:X?undefined:received})
  console.log(name,end,check?"QA":duration,shown,tail.slice(-50))
  save()
  if(end!==n){
   phase='reconnect';await sleep(1100)
   const count=log.split('as desk ').length
   const then=stamp()
   await send(0,0,0)
   await until(()=>log.split('as desk ').length>=count+2,'rejoin',16000)
   const id=end-Math.floor((end-1)%10000)
   await until(()=>visible('P1-'+id),'retained '+id,15000)
   data.reconnects.push([end,stamp()-then,tail])
  }
  first=end+1
 }
 phase='drain';await sleep(1900)
 if(X){
  const sql='select count(*) from MessageEntity'
  let prior=-1, stable=0
  await until(()=>{
   let count
   try{count=+execFileSync('sqlite3',['-readonly',home+'/MQTTX.db',sql])}catch{return false}
   stable=count===prior?stable+1:0;prior=count
   data.saved=count
   return count>=n+ends.length-1||stable>=10
  },'database',120000,500)
  await c.run('document.querySelector(".el-dropdown-menu .icon-search").parentElement.click()')
  await until(()=>c.run('document.querySelector("#searchTopic").offsetWidth>0'),'search')
 }
 data.drain=stamp()-start
 phase='filter'
 for(let i=0;i<+filters;i++){
  const topic='plant/'+(i%2?'blue':'gold')
  const t=stamp()
  if(X)await c.run('(()=>{const el=document.querySelector("#searchTopic");el.value="'+topic+'";el.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector(".search-btn").click()})()')
  else fs.writeFileSync(home+'/query',topic)
  await until(async()=>{
   if(X)tail=await c.run(lastRow)
   return tail.includes(topic)
  },'filter '+topic,30000,data.poll)
  data.filter.push(stamp()-t)
  await sleep(80)
 }
 phase='steady';await sleep(1200)
 if(!X && process.env.SOUNDING_TRACE){
   fs.writeFileSync(base+'/footprint',execFileSync('footprint',['-p',String(app.pid)]))
 }
 for(const [id,when] of data.sent){
  if(id%1000!==0)continue
  const frame=data.visible.find(([v])=>v>=id)
  if(frame)data.lag.push(frame[1]-when)
 }
 data.after=bytes(home)
 data.capture=fs.statSync(home+(X?'/MQTTX.db':'/session.st')).size
 data.loadEnd=loadavg()
 if(!check&&(!data.rss.length||!data.rss.some(row=>row[2]>0)||X&&!data.rss.some(row=>row[3]>0)))throw Error('no RSS or tree data')
 data.brokerDrops=log.includes('Outgoing messages are being dropped')
 data.ok=true
} finally {
 await stop(sampler)
 save()
 c?.close()
 await stop(app);await stop(sub);await stop(broker)
}
