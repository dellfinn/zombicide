import test from 'node:test'
import assert from 'node:assert/strict'
import {fitZoom} from './framing.ts'

test('enquadra mapas largos e altos em ambas as orientações',()=>{
  for(const [w,h] of [[390,844],[1440,800],[844,390]]){
    for(const [width,depth] of [[4,12],[12,12],[20,8]]){
      const k=fitZoom(w,h,width,depth)
      assert.ok(k>0 && width*k<w && depth*k<h)
    }
  }
})
