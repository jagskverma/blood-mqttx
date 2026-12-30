// Full byte checks on repeated pre-encoded files. Use bounded memory and
// leave any failed file intact. Each pass must also have the right size.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
for(const tag of process.argv.slice(2)){
  assert(/^[a-z0-9]+$/.test(tag))
  const path='.lab/perf/'+tag+'.json', ref='.lab/limit/hsl-standard.json'
  const n=tag==='io'?20:4, bytes=fs.statSync(ref).size
  assert.equal(fs.statSync(path).size,n*bytes)
  const actual=fs.openSync(path,'r'),expected=fs.openSync(ref,'r')
  const a=Buffer.allocUnsafe(1024*1024),b=Buffer.allocUnsafe(a.length)
  const sha=createHash('sha256')
  for(let pass=0;pass<n;pass++){
    for(let at=0;at<bytes;){
       const len=Math.min(bytes-at,a.length)
       assert.equal(fs.readSync(expected,b,0,len,at),len)
       assert.equal(fs.readSync(actual,a,0,len,null),len)
       assert(a.subarray(0,len).equals(b.subarray(0,len)))
       sha.update(a.subarray(0,len))
       at+=len
    }
  }
  fs.closeSync(actual)
  fs.closeSync(expected)
  fs.writeFileSync('evidence/perf/'+tag+'.verified',tag+' '+n+' '+bytes+' '+sha.digest('hex')+'\n')
  console.log(tag,n,'identical copies')
}
