import test from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync, zipSync, strToU8 } from 'fflate';
import { blank, initialCamera } from '../src/model.ts';
import { appearance, patternOrigin, visiblePitch } from '../src/background.ts';
import { pack, unpack } from '../src/archive.ts';
import { snapMove } from '../src/arrange.ts';
import { createHistory, hasUnsavedContent, record, step } from '../src/history.ts';
test('legados com grade desligada/ligada conservam liso/pontilhado', () => {
  for(const grid of [false,true]){
    const b={...blank('Legado'),grid};
    assert.equal(appearance(unpack(pack(b,initialCamera)).board).style,grid?'dotted':'plain');
    assert.equal(appearance(b).step,24);
  }
});
test('v7 conserva os quatro fundos, câmera negativa e preferência de encaixe', () => {
  for(const style of ['plain','ruled','dotted','squared']){
    const b={...blank('Fundo'),grid:style!=='plain',background:{style,color:'#dce8ee',step:37.5},snap:true};
    const cam={x:-735,y:-210,zoom:.5};
    const restored=unpack(pack(b,cam));
    assert.deepEqual(restored,{board:b,camera:cam});
    const history=record(createHistory({...b,background:undefined}),b);
    assert.equal(hasUnsavedContent(history),true);
    assert.equal(step(history,'undo').present.background,undefined);
    assert.deepEqual(step(step(history,'undo'),'redo').present,b);
  }
});
test('não aceita passo inválido, estilo desconhecido, cor insegura ou inconsistência de grade', () => {
  const good={...blank('Fundo'),background:{style:'squared',color:'#ffffff',step:24}};
  for(const background of [{...good.background,step:0},{...good.background,step:513},{...good.background,step:Infinity},
    {...good.background,style:'other'},{...good.background,color:'url(http://example.com)'}]){
    assert.throws(()=>pack({...good,background},initialCamera));
    const entries=unzipSync(pack(good,initialCamera));
    const manifest=JSON.parse(new TextDecoder().decode(entries['board.json']));manifest.board.background=background;
    entries['board.json']=strToU8(JSON.stringify(manifest));assert.throws(()=>unpack(zipSync(entries)));
  }
  assert.throws(()=>pack({...good,grid:false},initialCamera));
  assert.throws(()=>pack({...good,snap:'true'},initialCamera));
});
test('padrão retorna à origem ao navegar e oculta somente múltiplos da malha lógica', () => {
  for(const zoom of [.01,.5,2,20]){
    const camera={x:-135,y:-273,zoom},step=37.5;
    const origin=patternOrigin(camera,1280,960,step);
    const dx=1280/2-camera.x*zoom-origin.x;
    assert.ok(Math.abs(dx/origin.pitch-Math.round(dx/origin.pitch))<1e-8);
    assert.ok(visiblePitch(step,zoom)/(step*zoom)>=1);
    assert.deepEqual(patternOrigin(camera,1280,960,step),origin);
  }
});
test('encaixe usa o passo lógico mesmo com fundo liso e secundárias ocultas', () => {
  const b={...blank('Encaixe'),grid:false,background:{style:'plain',step:37.5,color:'#ffffff'},
    items:[{id:'a',kind:'shape',shape:'process',label:'a',color:'#394ad0',x:-80,y:-80,w:30,h:30}]};
  for(const zoom of [.05,.5,2]){
    const moved=snapMove(b,['a'],{x:4,y:4},zoom);
    assert.equal(-80+moved.x,-75);assert.equal(-80+moved.y,-75);
  }
});
