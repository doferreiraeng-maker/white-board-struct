import assert from 'node:assert/strict';
import { test } from 'node:test';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { pack, unpack } from '../src/archive.ts';
import {
  groupItems, groupOf, moveItems, protectedIds, setLocked, ungroupItems, unlockedIds, withGroups,
} from '../src/groups.ts';
import { createHistory, hasUnsavedContent, record, step } from '../src/history.ts';
import { blank, createMindMap, edges, initialCamera, removeItems } from '../src/model.ts';
import { copySelection, pasteSelection } from '../src/selection-clipboard.ts';

const png = Uint8Array.from(Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jWZkAAAAASUVORK5CYII=', 'base64'));
const shape = (id, x, y) => ({ id, kind: 'shape', shape: 'process', label: id, color: '#394ad0', x, y, w: 120, h: 60 });
const edge = (id, from, to) => ({ id, kind: 'edge', from, to, color: '#53617a' });

function diagram() {
  const board = blank('Estática');
  board.items = [
    shape('a', 0, 0),
    shape('b', 200, 0),
    { id: 'nota', kind: 'text', text: 'Reação', color: '#26334b', size: 24, x: 40, y: 100 },
    shape('fora', 500, 300),
    edge('ab', 'a', 'b'),
    edge('b-fora', 'b', 'fora'),
  ];
  return board;
}
const byId = (board, id) => board.items.find((i) => i.id === id);
const offsets = (board, ids) => ids.map((id) => [byId(board, id).x - byId(board, ids[0]).x, byId(board, id).y - byId(board, ids[0]).y]);
const reopen = (board) => unpack(pack(board, initialCamera)).board;

test('três objetos agrupados movem juntos e, desagrupados, mantêm posições relativas, IDs e ligações', () => {
  const original = diagram();
  const ids = ['a', 'b', 'nota'];
  const grouped = groupItems(original, ['a', 'b', 'nota']);
  const group = byId(grouped, 'a').group;
  assert.ok(group);
  assert.deepEqual(ids.map((id) => byId(grouped, id).group), [group, group, group]);
  assert.equal(byId(grouped, 'fora').group, undefined);
  assert.equal(groupOf(grouped, ['a', 'b', 'nota']), group);
  // Selecionar um membro seleciona o grupo inteiro, na ordem de desenho.
  assert.deepEqual(withGroups(grouped, ['nota']), ids);
  const moved = moveItems(grouped, withGroups(grouped, ['b']), 130, -45);
  assert.deepEqual(byId(moved, 'nota'), { ...byId(grouped, 'nota'), x: 170, y: 55 });
  assert.equal(byId(moved, 'fora'), byId(grouped, 'fora'));
  const saved = reopen(moved);
  assert.equal(byId(saved, 'a').group, group);
  const separate = ungroupItems(saved, ['a']);
  assert.ok(separate.items.every((i) => !('group' in i)));
  assert.deepEqual(separate.items.map((i) => i.id), original.items.map((i) => i.id));
  assert.deepEqual(offsets(separate, ids), offsets(original, ids));
  const lines = edges(separate);
  assert.deepEqual([...lines.keys()], ['ab', 'b-fora']);
  assert.notDeepEqual(lines.get('b-fora'), edges(original).get('b-fora'));
  assert.deepEqual(byId(separate, 'b-fora'), byId(original, 'b-fora'));
});

test('agrupar uma seleção que contém um grupo forma um único grupo de um nível', () => {
  const first = groupItems(diagram(), ['a', 'b']);
  const old = byId(first, 'a').group;
  assert.equal(groupItems(first, ['a']), first, 'o grupo já está formado');
  assert.equal(groupItems(first, ['fora']), first, 'um objeto sozinho não forma grupo');
  const merged = groupItems(first, ['b', 'nota']);
  const group = byId(merged, 'a').group;
  assert.notEqual(group, old);
  assert.deepEqual(['a', 'b', 'nota'].map((id) => byId(merged, id).group), [group, group, group]);
  assert.ok(merged.items.every((i) => i.group === undefined || i.group === group));
  // As setas não pertencem ao grupo e acompanham as formas.
  assert.equal(byId(merged, 'ab').group, undefined);
  // Excluir os demais membros deixa um objeto comum.
  const single = removeItems(merged, new Set(['b', 'nota']));
  assert.equal(byId(single, 'a').group, undefined);
});

test('o bloqueio cobre o grupo inteiro e impede mover, agrupar, desagrupar e excluir', () => {
  const grouped = groupItems(diagram(), ['a', 'b']);
  const locked = setLocked(grouped, ['a'], true);
  assert.deepEqual(['a', 'b', 'nota', 'fora'].map((id) => !!byId(locked, id).locked), [true, true, false, false]);
  assert.equal(setLocked(locked, ['b'], true), locked);
  assert.deepEqual([...protectedIds(locked.items)].sort(), ['a', 'ab', 'b']);
  assert.deepEqual([...unlockedIds(locked, ['a', 'b', 'ab', 'b-fora', 'nota'])], ['b-fora', 'nota']);
  assert.equal(moveItems(locked, ['a', 'b'], 40, 40), locked);
  assert.equal(byId(moveItems(locked, ['a', 'nota'], 40, 0), 'a'), byId(locked, 'a'));
  assert.equal(ungroupItems(locked, ['a']), locked);
  assert.equal(groupItems(locked, ['a', 'nota']), locked);
  const unlocked = setLocked(locked, ['b'], false);
  assert.ok(unlocked.items.every((i) => !('locked' in i)));
  assert.equal(byId(unlocked, 'a').group, byId(grouped, 'a').group);
  assert.notEqual(moveItems(unlocked, ['a', 'b'], 40, 40), unlocked);
});

test('uma imagem bloqueada continua identificável depois de salvar e pode ser desbloqueada e movida', () => {
  const board = blank('Fundo da aula');
  board.assets.fundo = { mime: 'image/png', bytes: png };
  board.items = [{ id: 'fundo', kind: 'image', asset: 'fundo', alt: 'Treliça', x: -300, y: -200, w: 600, h: 400 }];
  const locked = setLocked(board, ['fundo'], true);
  const bytes = pack(locked, initialCamera);
  const manifest = JSON.parse(strFromU8(unzipSync(bytes)['board.json']));
  assert.equal(manifest.version, 1, 'campos opcionais mantêm a versão do formato');
  assert.equal(manifest.board.items[0].locked, true);
  const reopened = unpack(bytes).board;
  assert.equal(byId(reopened, 'fundo').locked, true);
  assert.equal(moveItems(reopened, ['fundo'], 10, 10), reopened);
  const free = moveItems(setLocked(reopened, ['fundo'], false), ['fundo'], 10, 10);
  assert.deepEqual([byId(free, 'fundo').x, byId(free, 'fundo').y], [-290, -190]);
  assert.equal('locked' in byId(free, 'fundo'), false);
});

test('duplicar um grupo bloqueado cria outro grupo bloqueado e desfazer remove só a cópia', () => {
  const board = setLocked(groupItems(diagram(), ['a', 'b']), ['a'], true);
  const fragment = copySelection(board, new Set(withGroups(board, ['a'])));
  const { board: next, ids } = pasteSelection(board, fragment);
  const copies = next.items.filter((i) => ids.includes(i.id));
  assert.deepEqual(copies.map((i) => i.kind), ['shape', 'shape', 'edge']);
  const group = copies[0].group;
  assert.ok(group && group !== byId(board, 'a').group);
  assert.deepEqual(copies.filter((i) => i.kind !== 'edge').map((i) => [i.group, i.locked]), [[group, true], [group, true]]);
  assert.deepEqual(withGroups(next, [ids[0]]), ids.slice(0, 2));
  assert.equal(edges(next).size, 3);
  const history = record(createHistory(board), next);
  assert.equal(step(history, 'undo').present, board);
  // Um único membro copiado não leva um grupo de um objeto só.
  const alone = pasteSelection(board, copySelection(board, new Set(['b'])));
  assert.equal(alone.board.items.at(-1).group, undefined);
  assert.equal(alone.board.items.at(-1).locked, true);
});

test('agrupar e bloquear ocupam um passo de desfazer, inclusive em mapas mentais', () => {
  const board = blank();
  board.items = [createMindMap({ x: 0, y: 0 }, 'Forças'), shape('a', 300, 0)];
  const map = board.items[0].id;
  let history = createHistory(board);
  history = record(history, groupItems(history.present, [map, 'a']));
  history = record(history, setLocked(history.present, [map], true));
  assert.equal(history.past.length, 2);
  assert.ok(byId(history.present, map).locked);
  history = step(history, 'undo');
  assert.equal(byId(history.present, map).locked, undefined);
  assert.ok(byId(history.present, map).group);
  history = step(history, 'undo');
  assert.equal(history.present, board);
  assert.equal(hasUnsavedContent(history), false);
  assert.deepEqual(reopen(setLocked(groupItems(board, [map, 'a']), ['a'], true)).items.map((i) => i.locked), [true, true]);
});

test('o leitor rejeita grupo ou bloqueio inválidos e setas com esses campos', () => {
  const data = pack(groupItems(diagram(), ['a', 'b']), initialCamera);
  const destroy = (edit) => {
    const zip = unzipSync(data);
    const manifest = JSON.parse(strFromU8(zip['board.json']));
    edit(manifest.board.items);
    zip['board.json'] = strToU8(JSON.stringify(manifest));
    return zipSync(zip);
  };
  assert.doesNotThrow(() => unpack(destroy(() => {})));
  for (const edit of [
    (items) => (items[0].group = 'grupo inválido!'),
    (items) => (items[0].group = 7),
    (items) => (items[0].locked = 'sim'),
    (items) => (items.find((i) => i.kind === 'edge').locked = true),
    (items) => (items.find((i) => i.kind === 'edge').group = items[0].group),
  ]) assert.throws(() => unpack(destroy(edit)), /válido/);
});

test('a anexação de mapas respeita o bloqueio nas duas extremidades', async () => {
  const { attachMap } = await import('../src/map-placement.ts');
  const a = createMindMap({ x: 0, y: 0 }, 'Fundo');
  const b = createMindMap({ x: 90, y: 90 }, 'Ideias');
  const board = { ...blank(), items: [a, b] };
  const locked = setLocked(board, [a.id], true);
  assert.throws(() => attachMap(locked, b, a.id, a.rootId), /Desbloqueie/);
  assert.throws(() => attachMap(locked, locked.items[0], b.id, b.rootId), /Desbloqueie/);
  assert.equal(attachMap(setLocked(locked, [a.id], false), b, a.id, a.rootId).items.length, 1);
});
