'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
require('../navigation.js');
const model = require('../bookmarks.js');
const sample = {id:'demo', name:'資料', url:'https://docs.example.invalid/a'};
const turn = () => new Promise(resolve => setImmediate(resolve));

async function panel(files = {}, fail = '') {
  class Element {
    constructor() {
      this.children = [];
      this.style = {};
      this.events = {};
      this.value = '';
    }
    get firstChild() { return this.children[0]; }
    appendChild(node) { this.children.push(node); }
    removeChild(node) { this.children.splice(this.children.indexOf(node), 1); }
    setAttribute(k,v) { this[k] = v; }
    addEventListener(k,fn) { this.events[k] = fn; }
    getBoundingClientRect() { return {height:40}; }
    focus() {}
  }
  const elements = {};
  const html = fs.readFileSync(path.join(root,'index.html'),'utf8');
  for (const [,id] of html.matchAll(/\bid="([^"]+)"/g)) elements[id] = new Element();
  const document = {
    getElementById: id => elements[id] || null,
    createElement: () => new Element()
  };
  const entry = name => ({
    name,
    read:async () => files[name],
    write:async text => {
      if (fail === name) throw new Error('mock storage unavailable');
      files[name] = text;
    }
  });
  const folder = {
    getEntries:async () => Object.keys(files).map(entry),
    createFile:async (name, options) => {
      if (name in files && !options.overwrite) throw new Error('exists');
      return entry(name);
    }
  };
  const env = vm.createContext({
    document,
    window:{innerHeight:720,addEventListener(){}},
    require(id) {
      assert.equal(id, 'uxp');
      return {storage:{localFileSystem:{getDataFolder:async () => folder}}};
    }
  });
  for (const name of ['navigation.js','bookmarks.js','panel.js']) {
    vm.runInContext(fs.readFileSync(path.join(root,name),'utf8'), env, {filename:name});
  }
  await turn();
  return {el:elements, files, run:s=>vm.runInContext(s,env)};
}

test('manifest and script order', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
  const html = fs.readFileSync(path.join(root,manifest.main),'utf8');
  assert.equal(manifest.host.app,'premierepro');
  assert.equal(manifest.requiredPermissions.webview.enableMessageBridge,'no');
  assert.deepEqual(Array.from(html.matchAll(/<script src="([^"]+)"/g), m=>m[1]),
    ['navigation.js','bookmarks.js','panel.js']);
});
test('normalization and rejected address forms', () => {
  assert.equal(model.site('docs.example.invalid').url,'https://docs.example.invalid');
  for (const value of ['', 'bad address', 'data:,x', 'about:blank', 'https://example.invalid:bad']) {
    assert.throws(()=>model.site(value));
  }
});
test('add, edit and duplicate detection', () => {
  const rows = model.put([], sample);
  assert.throws(()=>model.put(rows,{...sample,id:'second',url:sample.url+'/'}));
  assert.equal(model.put(rows,{...sample,name:'改訂'})[0].name,'改訂');
  assert.equal(rows[0].name,'資料');
});
test('length, capacity, and edit at capacity', () => {
  const rows = Array.from({length:200}, (_,i)=>({id:'b'+i,name:'A',url:sample.url+i}));
  assert.throws(()=>model.put(rows,sample));
  assert.equal(model.put(rows,{...sample,id:'b1'}).length,200);
  assert.throws(()=>model.bookmark({...sample,name:'a'.repeat(61)}));
  assert.equal(model.bookmark({...sample,name:'a'.repeat(60)}).name.length,60);
});
test('bad schema, duplicate identifier and empty list', () => {
  for (const x of [null,{}, {version:2,bookmarks:[]}, {version:1,bookmarks:[sample,sample]}]) {
    assert.throws(()=>model.decode(JSON.stringify(x)));
  }
  assert.deepEqual(model.decode('{"version":1,"bookmarks":[]}'),[]);
});
test('default services use local letters only', async () => {
  const h = await panel();
  assert.equal(h.el.bookmarks.children.length,2);
  for (const [i, item] of model.defaults.entries()) {
    assert.deepEqual(model.iconSources(item.url),[]);
    const wrap=h.el.bookmarks.children[i].firstChild;
    assert.equal(wrap.children.length,1);
    assert.equal(wrap.firstChild.textContent,item.name[0]);
    assert.notEqual(wrap.firstChild.style.display,'none');
  }
});
test('icon locations stay on their origin and omit the query and path', () => {
  for (const host of ['docs.example.invalid','discord.com.example.invalid']) {
    const origin = 'https://'+host;
    assert.deepEqual(model.iconSources(origin+'/docs?q=example'),
      ['/apple-touch-icon.png','/favicon.png','/favicon.ico'].map(p=>origin+p));
  }
});
test('save through UI, reopen, edit, keep backup and delete', async () => {
  const h = await panel();
  h.el.manage.events.click();
  h.el['bookmark-name'].value=sample.name;
  h.el['bookmark-url'].value=sample.url;
  await h.el['save-bookmark'].events.click();
  const before=h.files['bookmarks.json'];
  assert.equal(JSON.parse(before).bookmarks.length,3);
  const next=await panel(h.files);
  assert.equal(next.run('items[2].url'),sample.url);
  next.el.manage.events.click();
  next.el['bookmark-list'].children[2].children[2].events.click();
  next.el['bookmark-name'].value='改訂';
  await next.el['save-bookmark'].events.click();
  assert.equal(next.files['bookmarks.backup.json'],before);
  assert.equal(next.run('items[2].name'),'改訂');
  await next.el['bookmark-list'].children[2].children[3].events.click();
  assert.equal((await panel(next.files)).run('items.length'),2);
});
test('malformed data is preserved', async () => {
  const h=await panel({'bookmarks.json':'{bad'});
  assert.equal(h.el['save-bookmark'].disabled,true);
  assert.equal(await h.run('persist([])'),false);
  assert.equal(h.files['bookmarks.json'],'{bad');
});
for (const target of ['bookmarks.json','bookmarks.backup.json']) {
  test('stop after a failed write to '+target, async () => {
    const before=JSON.stringify({version:1,bookmarks:[sample]});
    const h=await panel({'bookmarks.json':before},target);
    assert.equal(await h.run('persist([])'),false);
    assert.equal(h.run('storageReady'),false);
    assert.equal(await h.run('persist([])'),false);
    assert.equal(h.files['bookmarks.json'],before);
    if (target === 'bookmarks.json') assert.equal(h.files['bookmarks.backup.json'],before);
  });
}
test('only the first overlapping save is accepted',async()=>{
  const h=await panel();
  assert.deepEqual(Array.from(await h.run('Promise.all([persist(items),persist([])])')),[true,false]);
  assert.equal(JSON.parse(h.files['bookmarks.json']).bookmarks.length,2);
});
