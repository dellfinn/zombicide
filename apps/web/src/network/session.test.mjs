import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createHost} from '../../../server/server.ts'
import {connectRoom} from './session.ts'

test('C05: sincroniza movimento, isola salas e trata reconexão como novo assento', {timeout:10000},async t=>{
  const host=createHost()
  host.http.listen(0,'127.0.0.1')
  await once(host.http,'listening')
  const url='http://127.0.0.1:'+host.http.address().port
  const rooms=[]
  t.after(async()=>{rooms.forEach(r=>r.close());await host.io.close()})
  function open(name){
    let view
    const listeners=new Set()
    const room=connectRoom(name,v=>{view=v;listeners.forEach(fn=>fn())},url)
    rooms.push(room)
    return {...room,read:()=>view,until:predicate=>new Promise(resolve=>{
      function check(){
        if(predicate(view)){listeners.delete(check);resolve(view)}
      }
      listeners.add(check)
      check()
    })}
  }
  const a=open('alpha')
  const {id}=await a.until(v=>v?.state)
  const b=open('alpha'),c=open('beta')
  await Promise.all([a,b,c].map(r=>r.until(v=>v?.state?.players.length===(r===c?1:2))))
  const rev=a.read().state.revision
  assert.equal(b.send({type:'end'},rev),false)
  assert.equal(a.send({type:'move',to:'z8'},rev),true)
  await a.until(v=>v.error&&!v.pending)
  assert.equal(a.read().state.revision,rev)
  assert.equal(a.send({type:'move',to:'z1'},rev),true)
  assert.equal(a.send({type:'move',to:'z1'},rev),false)
  await Promise.all([a,b].map(r=>r.until(v=>v.state?.revision===rev+1)))
  assert.equal(a.read().state.navigation.entities[id].zoneId,'z1')
  assert.deepEqual(a.read().state,b.read().state)
  assert.equal(c.read().state.players.length,1)
  assert.equal(a.send({type:'end'},rev),false)
  a.reconnect()
  await a.until(v=>v.state&&v.id!==id)
  assert.equal(a.read().state.active,b.read().id)
})
