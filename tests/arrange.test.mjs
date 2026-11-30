import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, bounds, edges } from '../src/model.ts';
import { arrange, snapMove } from '../src/arrange.ts';
import { createHistory, record, step } from '../src/history.ts';
const shape = (id, x, y, w = 40, h = 20, rest = {}) => ({id,kind:'shape',shape:'process',label:id,color:'#394ad0',x,y,w,h,...rest});
const board = items => ({...blank('Arranjo'),items});

test('distribui vãos, não centros; mantém extremos e desfaz numa ação', () => {
  const b = board([shape('a',-240,-50,20),shape('b',-100,30,80),shape('c',100,80,60)]);
  const next = arrange(b,['a','b','c'],'spaceX');
  const [a,m,c] = next.items;
  assert.deepEqual(a,b.items[0]); assert.deepEqual(c,b.items[2]);
  assert.equal(m.x-a.x-a.w,c.x-m.x-m.w);
  const history=record(createHistory(b),next);
  assert.deepEqual(step(history,'undo').present,b);
  const vertical=arrange(b,['a','b','c'],'spaceY').items;
  assert.equal(vertical[1].y-vertical[0].y-20,vertical[2].y-vertical[1].y-20);
});
test('grupos são uma unidade, bloqueados não alteram os alvos, vínculos preservados', () => {
  const b=board([shape('a',-200,-80,30,20,{group:'g'}),shape('b',-150,-60,30,20,{group:'g'}),
    {id:'t',kind:'text',x:-40,y:-100,text:'Texto',size:20,color:'#394ad0'},
    shape('locked',-1000,-1000,40,20,{locked:true}),{id:'edge',kind:'edge',from:'a',to:'b',color:'#394ad0'}]);
  const next=arrange(b,['a','t','locked'],'left');
  assert.equal(next.items[0].x,-200);assert.equal(next.items[1].x,-150);
  assert.equal(bounds(next.items[2]).x,-200);
  assert.deepEqual(next.items[3],b.items[3]);assert.deepEqual(next.items[4],b.items[4]);
  assert.equal(edges(next).size,1);
  const partially=board([shape('a',-80,0,40,20,{group:'g'}),shape('b',0,0,40,20,{group:'g',locked:true}),shape('c',200,0)]);
  assert.equal(arrange(partially,['a','c'],'left'),partially);
});
test('seis alinhamentos por borda/centro em coordenadas negativas', () => {
  const b=board([shape('a',-200,-120,20,30),shape('b',-50,-20,60,70)]);
  for(const [action,axis,size,ratio] of [['left','x','w',0],['centerX','x','w',.5],['right','x','w',1],['top','y','h',0],['centerY','y','h',.5],['bottom','y','h',1]]){
    const [a,c]=arrange(b,['a','b'],action).items;
    assert.equal(a[axis]+a[size]*ratio,c[axis]+c[size]*ratio);
  }
});
test('guias usam tolerância em pixels a 50% e 200%; grade independe da câmera', () => {
  const b=board([shape('a',-100,-100,80,80),shape('b',100,100,80,80)]);
  for(const zoom of [.5,2]){
    const near=snapMove(b,['a'],{x:200-5/zoom,y:200-5/zoom},zoom,0);
    assert.equal(near.x,200);assert.equal(near.y,200);assert.equal(near.guides.length,2);
    const far=snapMove(b,['a'],{x:200-7/zoom,y:200-7/zoom},zoom,0);
    assert.equal(far.guides.length,0);
  }
  assert.equal(snapMove(board([shape('a',-100,0)]),['a'],{x:1,y:0},1).x,4);
  assert.deepEqual(b.items.map(i=>i.x),[-100,100]);
});
