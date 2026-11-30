import test from 'node:test';
import assert from 'node:assert/strict';
import { rulerAngle, rulerProjection, nearRuler, straightPoint } from '../src/ruler.ts';
import { blank, initialCamera } from '../src/model.ts';
import { pack, unpack } from '../src/archive.ts';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
test('projeção em 30 graus preserva paralelismo e origem negativa',()=>{
  const ruler={x:-120,y:-80,angle:30,snap:false};
  for(const point of [{x:-40,y:30},{x:240,y:-70}]){
    const p=rulerProjection(point,ruler);
    near((p.y-ruler.y)/(p.x-ruler.x),Math.tan(Math.PI/6));
    near((point.x-p.x)*Math.cos(Math.PI/6)+(point.y-p.y)*Math.sin(Math.PI/6),0);
  }
});
test('tolerância de proximidade usa pixels a 50% e 200%; fora da borda não restringe',()=>{
  const ruler={x:-100,y:-100,angle:0,snap:false};
  for(const zoom of [.5,2]){
    assert.equal(nearRuler({x:0,y:-100+7/zoom},ruler,zoom),true);
    assert.equal(nearRuler({x:0,y:-100+9/zoom},ruler,zoom),false);
    assert.equal(nearRuler({x:-110,y:-100},ruler,zoom),false);
  }
});
test('giro normalizado, encaixe a15 graus e retas em oito sentidos',()=>{
  assert.equal(rulerAngle(29,true),30);assert.equal(rulerAngle(-29,true),-30);
  assert.equal(rulerAngle(390,false),30);assert.equal(rulerAngle(-390,false),-30);
  for(const [end,expected] of [[{x:100,y:8},{x:100,y:0}],[{x:4,y:100},{x:0,y:100}],
    [{x:80,y:100},{x:90,y:90}],[{x:-100,y:3},{x:-100,y:0}],[{x:-80,y:-100},{x:-90,y:-90}]]){
    const result=straightPoint({x:0,y:0},end);near(result.x,expected.x);near(result.y,expected.y);
  }
});
test('duas retas a30 graus continuam paralelas após reabrir, sem régua no arquivo',()=>{
  const ruler={x:-180,y:-60,angle:30,snap:true};
  const points=[rulerProjection({x:-120,y:10},ruler),rulerProjection({x:130,y:120},ruler)];
  const b={...blank('Régua'),items:[0,50].map((dy,i)=>({id:`ink${i}`,kind:'ink',color:'#394ad0',width:4,marker:false,
    x:points[0].x,y:points[0].y+dy,points:[{x:0,y:0},{x:points[1].x-points[0].x,y:points[1].y-points[0].y}]}))};
  const restored=unpack(pack(b,initialCamera)).board;
  assert.deepEqual(restored,b);assert.equal('ruler' in restored,false);
  near(restored.items[0].points[1].y/restored.items[0].points[1].x,Math.tan(Math.PI/6));
});
