// Compare files in bounded chunks outside timed trials. Keep SHA-256s for
// every checked artifact, including the independent reference subscriber.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
const d='.lab/limit/', evidence='evidence/limit/'
const prefix=process.argv[2]
const chunk=1024*1024
function digest(path,reference,repeats){
 const a=fs.openSync(path,'r'),b=reference&&fs.openSync(reference,'r')
 const size=fs.fstatSync(a).size, len=reference?fs.fstatSync(b).size:size
 assert(size>0&&size===len*repeats)
 const hash=createHash('sha256')
 const src=Buffer.allocUnsafe(chunk),dst=Buffer.allocUnsafe(chunk)
 for(let pos=0;pos<size;){
   const n=Math.min(chunk,len-pos%len)
   assert.equal(fs.readSync(a,src,0,n,pos),n)
   const part=src.subarray(0,n)
   if(reference){
     assert.equal(fs.readSync(b,dst,0,n,pos%len),n)
     assert(part.equals(dst.subarray(0,n)),'mismatch at block '+pos+' in '+path)
   }
   hash.update(part)
   pos+=n
 }
 fs.closeSync(a)
 if(reference)fs.closeSync(b)
 return hash.digest('hex')
}
function witness(source){
 const dest=d+source+'-witness'
 if(source==='warm'||source==='tiny'){
    if(!fs.existsSync(dest)){
       const fd=fs.openSync(dest,'wx')
       let buf=''
       for(let i=1;i<=(source==='warm'?10000:1000000);i++){
          const id=i%10000===9999?i-1:i
          const topic=i%10000===1?'state':id%2?'gold':'blue'
          buf+='plant/'+topic+'|P'+id%2+'-'+id+'\n'
          if(i%10000===0){fs.writeSync(fd,buf);buf=''}
       }
       fs.closeSync(fd)
    }
 }
 return dest
}
const ids=fs.readdirSync(evidence).filter(s=>s.startsWith(prefix+'-')&&s.endsWith('.json')).sort()
const report=[]
for(const f of ids){
 const x=JSON.parse(fs.readFileSync(evidence+f)),base=d+x.id+'/'
 assert(x.ok,x.id)
 const hashes={}
 if(x.route.startsWith('drain'))assert(x.drain>x.begin)
 if(x.route.endsWith('w'))hashes.witness=digest(base+'witness',witness(x.source),1)
 for(const r of x.clients){
   assert(r.complete>0)
   if(r.k==='trace'){
     const path=base+'home/session.st'
     execFileSync(d+'check',[d+x.source+'.raw',path,String(x.total)])
     hashes.trace=digest(path,null,1)
   }else if(['plain','queueraw','inlineraw','wideraw'].includes(r.k)){
     hashes[r.k]=digest(base+r.k+'.json',witness(x.source),x.rep)
   }else{
     const style=['stable','blood','single','old','oldmeter','newmeter','big'].includes(r.k)?'standard':'rust'
     const reference=['hsl','timed'].includes(x.source)?d+x.source+'-'+style+'.json':
      '.lab/cli/expected-'+(style==='standard'?'stable':style)+'-'+(x.total/x.rep)+'.json'
     hashes[r.k]=digest(base+r.k+'.json',reference,x.rep)
   }
 }
 report.push({id:x.id,n:x.total,hashes})
 console.log('verified',x.id,x.total)
}
const follow=ids.some(f=>f.endsWith('-extended.json'))
assert.equal(ids.length,process.argv[3]?Number(process.argv[3]):follow?15:76)
fs.writeFileSync(evidence+prefix+'.verified.json',JSON.stringify(report,null,2)+'\n')
