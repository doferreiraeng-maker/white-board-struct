import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, initialCamera } from '../src/model.ts';
import { eraseStroke, eraseSegments, cutIntervals } from '../src/segment-eraser.ts';
import { pack, unpack } from '../src/archive.ts';
import { createHistory, record, step } from '../src/history.ts';
const ink=(id='a',extra={})=>({id,kind:'ink',x:-100,y:0,width:4,color:'#394ad0',marker:false,points:[{x:0,y:0},{x:200,y:0}],...extra});
test('toque central divide linha longa, IDs/estilo persistem após salvar e reabrir',()=>{
  const b={...blank('Borracha'),items:[ink('a',{group:'g',opacity:.7})]};
  const next=eraseSegments(b,{x:0,y:0},{x:0,y:0},10,()=> 'fragment');
  assert.equal(next.items.length,2);assert.equal(next.items[0].id,'a');assert.equal(next.items[1].id,'fragment');
  assert.ok(Math.abs(next.items[0].points.at(-1).x-88)<1e-8);assert.ok(Math.abs(next.items[1].points[0].x-112)<1e-8);
  assert.ok(next.items.every(i=>i.group==='g'&&i.opacity===.7&&i.width===4&&i.color==='#394ad0'));
  assert.deepEqual(unpack(pack(next,initialCamera)).board,next);
  assert.equal(eraseSegments(next,{x:0,y:0},{x:0,y:0},10),next);
});
test('passagem diagonal entre amostras distantes corta duas tintas numa transação e preserva outros objetos',()=>{
  const locked=ink('locked',{y:15,locked:true});
  const text={id:'text',kind:'text',x:0,y:0,text:'Texto',size:24,color:'#26334b'};
  const b={...blank('Passada'),items:[ink(),ink('b',{y:40}),locked,text]};
  let id=0;const next=eraseSegments(b,{x:-50,y:-100},{x:50,y:100},8,()=>`fragment-${++id}`);
  assert.equal(next.items.filter(i=>i.kind==='ink').length,5);
  assert.equal(next.items.find(i=>i.id==='locked'),locked);assert.equal(next.items.find(i=>i.id==='text'),text);
  assert.deepEqual(step(record(createHistory(b),next),'undo').present,b);
});
test('pressão interpolada e largura variável; grupos parcialmente bloqueados não se desfazem',()=>{
  const stroke=ink('pressure',{points:[{x:0,y:0,pressure:.1},{x:200,y:0,pressure:.9}]});
  const result=eraseStroke(stroke,{x:0,y:0},{x:0,y:0},10,()=> 'fragment');
  assert.equal(result.length,2);assert.equal(result[0].points[0].pressure,.1);
  assert.equal(result[1].points.at(-1).pressure,.9);
  assert.ok(result[0].points.at(-1).pressure>.1&&result[0].points.at(-1).pressure<.5);
  const b={...blank('Proteção'),items:[ink('a',{group:'g'}),ink('b',{group:'g',locked:true})]};
  assert.equal(eraseSegments(b,{x:0,y:0},{x:0,y:0},10),b);
});
test('ponto, apagamento integral, tangência e tinta local à nota',()=>{
  const point=ink('dot',{points:[{x:100,y:0}]});
  assert.deepEqual(eraseStroke(point,{x:0,y:0},{x:0,y:0},4),[]);
  assert.deepEqual(eraseStroke(ink(),{x:-200,y:0},{x:200,y:0},10),[]);
  assert.deepEqual(cutIntervals({x:-20,y:10},{x:20,y:10},{x:0,y:0},{x:0,y:0},10),[]);
  const note={id:'note',kind:'note',x:500,y:100,w:240,size:24,text:'Nota',paper:'yellow',ink:[ink()]};
  const b={...blank('Nota'),items:[note]};
  const next=eraseSegments(b,{x:500,y:100},{x:500,y:100},10,()=> 'split');
  assert.equal(next.items.length,1);assert.equal(next.items[0].ink.length,2);assert.equal(next.items[0].text,'Nota');
  assert.equal(eraseSegments({...b,items:[{...note,locked:true}]},{x:500,y:100},{x:500,y:100},10).items[0].ink,note.ink);
});
test('resultado em unidades do documento é independente do zoom de visualização',()=>{
  for(const zoom of [.5,2]){
    const screen={x:30*zoom,y:-50*zoom};
    const p={x:screen.x/zoom,y:screen.y/zoom};
    const fragments=eraseStroke(ink(),p,{x:p.x,y:50},8,()=> 'split');
    assert.equal(fragments.length,2);assert.ok(fragments[0].points.at(-1).x<130);
  }
});
test('fragmentos não ganham cabeças de seta no corte nem perdem os extremos originais',()=>{
  const fragments=eraseStroke(ink('tips',{tip:'both'}),{x:0,y:0},{x:0,y:0},10,()=> 'right');
  assert.ok(fragments.every(i=>i.tip==='arrow'));
  assert.deepEqual(fragments[0].points.at(-1),{x:0,y:0});
  assert.deepEqual(fragments[1].points.at(-1),{x:200,y:0});
  assert.equal(eraseStroke(ink(),{x:10000,y:10000},{x:11000,y:12000},10)[0].id,'a');
});
