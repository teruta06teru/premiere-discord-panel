/* Remote websites have no bridge to UXP or Premiere APIs. */
const $=id=>document.getElementById(id);
const browser=$('browser'),address=$('address'),status=$('status'),model=PanelBookmarks;
let current='https://discord.com/app',items=[],editing=null,managing=false,saving=false,storageReady=false;
let folder,dataFile=null;
const storage=require('uxp').storage;
function message(text){status.textContent=text;}
function resizeBrowser(){
  const chrome=$('toolbar').getBoundingClientRect().height+$('bookmark-bar').getBoundingClientRect().height+$('status').getBoundingClientRect().height;
  browser.height=Math.max(120,window.innerHeight-chrome)+'px';
}
function setManager(open){
  managing=open;
  $('manager').style.display=open?'block':'none';
  browser.style.display=open?'none':'block';
  if(open)renderList();resizeBrowser();
}
function navigate(value){
  try{current=model.site(value).url;address.value=current;setManager(false);message('読み込み中…');browser.src=current;renderIcons();}
  catch(error){message(error.message);}
}
function makeIcon(item){
  const wrap=document.createElement('div'),tile=document.createElement('div');wrap.className='icon-wrap';
  tile.className='monogram';tile.textContent=Array.from(item.name)[0].toUpperCase();
  const colors=['#6573c3','#397c7b','#9a636f','#947039','#6e65aa','#447ca3'];
  tile.style.backgroundColor=colors[item.name.charCodeAt(0)%colors.length];wrap.appendChild(tile);
  const sources=model.iconSources(item.url);
  if(!sources.length)return wrap;
  const image=document.createElement('img');image.className='app-icon';image.style.width='26px';image.style.height='26px';image.setAttribute('alt',item.name);
  tile.style.display='none';image.style.display='block';wrap.appendChild(image);
  let index=0;
  image.addEventListener('load',()=>{tile.style.display='none';image.style.display='block';});
  image.addEventListener('error',()=>{image.style.display='none';tile.style.display='flex';if(++index<sources.length)image.src=sources[index];});
  image.src=sources[0];return wrap;
}
function empty(element){while(element.firstChild)element.removeChild(element.firstChild);}
function renderIcons(){
  empty($('bookmarks'));
  items.forEach(item=>{
    const button=document.createElement('div');button.setAttribute('role','button');button.setAttribute('tabindex','0');
    button.className='bookmark'+(model.site(item.url).host===model.site(current).host?' active':'');
    button.setAttribute('title',item.name+'\n'+item.url);button.setAttribute('aria-label',item.name);button.appendChild(makeIcon(item));
    button.addEventListener('click',()=>navigate(item.url));button.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();navigate(item.url);}});button.addEventListener('mouseenter',()=>message(item.name+' · '+model.site(item.url).host));$('bookmarks').appendChild(button);
  });resizeBrowser();
}
function resetEditor(){editing=null;$('bookmark-name').value='';$('bookmark-url').value='';$('editor-heading').textContent='サイトを追加';}
function edit(item){editing=item.id;$('bookmark-name').value=item.name;$('bookmark-url').value=item.url;$('editor-heading').textContent='サイトを編集';$('bookmark-name').focus();}
function renderList(){
  empty($('bookmark-list'));
  if(!items.length){const hint=document.createElement('p');hint.className='hint';hint.textContent='まだブックマークがありません。下の欄から追加できます。';$('bookmark-list').appendChild(hint);}
  items.forEach(item=>{
    const row=document.createElement('div');row.className='saved-site';row.appendChild(makeIcon(item));
    const info=document.createElement('div');info.className='site-info';
    const name=document.createElement('span');name.className='site-name';name.textContent=item.name;
    const host=document.createElement('span');host.className='site-host';host.textContent=model.site(item.url).host;
    info.appendChild(name);info.appendChild(host);row.appendChild(info);
    const editButton=document.createElement('button');editButton.textContent='編集';editButton.setAttribute('aria-label',item.name+'を編集');editButton.disabled=saving;
    editButton.addEventListener('click',()=>edit(item));row.appendChild(editButton);
    const remove=document.createElement('button');remove.textContent='削除';remove.setAttribute('aria-label',item.name+'を削除');remove.disabled=saving||!storageReady;
    remove.addEventListener('click',async()=>{if(await persist(items.filter(x=>x.id!==item.id))){if(editing===item.id)resetEditor();message(item.name+'を削除しました');}});row.appendChild(remove);
    $('bookmark-list').appendChild(row);
  });
}
async function persist(next){
  if(saving||!storageReady){message('保存先を利用できません。パネルを読み込み直してください');return false;}
  saving=true;$('save-bookmark').disabled=true;renderList();
  try{
    // Keep a last-good backup; any failed write blocks further writes in this session.
    if(dataFile){const old=await dataFile.read();model.decode(old);const backup=await folder.createFile('bookmarks.backup.json',{overwrite:true});await backup.write(old);}
    const file=dataFile||await folder.createFile('bookmarks.json',{overwrite:false});
    await file.write(JSON.stringify({version:1,bookmarks:next},null,2));
    dataFile=file;items=next;renderIcons();return true;
  }catch(error){storageReady=false;message('保存できませんでした。保存データの確認が必要です');return false;}
  finally{saving=false;$('save-bookmark').disabled=!storageReady;renderList();}
}
async function init(){
  try{
    folder=await storage.localFileSystem.getDataFolder();
    const entries=await folder.getEntries();dataFile=entries.find(x=>x.name==='bookmarks.json')||null;
    items=dataFile?model.decode(await dataFile.read()):model.defaults.map(x=>({...x}));storageReady=true;
  }catch(error){items=model.defaults.map(x=>({...x}));storageReady=false;message('ブックマークを読み込めません。保存データは変更していません');}
  $('save-bookmark').disabled=!storageReady;renderIcons();if(storageReady)navigate(current);
}
$('go').addEventListener('click',()=>navigate(address.value));
address.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();navigate(address.value);}});
$('reload').addEventListener('click',()=>navigate(current));
$('manage').addEventListener('click',()=>{setManager(!managing);if(managing)message('ブックマークを追加・編集できます');});
$('close-manager').addEventListener('click',()=>setManager(false));
$('add-current').addEventListener('click',()=>{
  try{const selected=model.site(address.value);setManager(true);const existing=items.find(x=>x.url.replace(/\/$/,'')===selected.url.replace(/\/$/,''));
    if(existing)edit(existing);else{resetEditor();$('bookmark-url').value=selected.url;$('bookmark-name').value=selected.host;$('bookmark-name').focus();}message('名前を付けて保存してください');
  }catch(error){message(error.message);}
});
$('cancel-edit').addEventListener('click',resetEditor);
$('save-bookmark').addEventListener('click',async()=>{
  try{const next=model.put(items,{id:editing||'site-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7),name:$('bookmark-name').value,url:$('bookmark-url').value});
    if(await persist(next)){resetEditor();message('ブックマークを保存しました');}
  }catch(error){message(error.message);}
});
browser.addEventListener('loadstart',()=>{if(!managing)message('読み込み中…');});
browser.addEventListener('loadstop',()=>{if(!managing)message('読込終了');});
browser.addEventListener('loaderror',()=>{if(!managing)message('サイトを読み込めませんでした');});
window.addEventListener('resize',resizeBrowser);init();
