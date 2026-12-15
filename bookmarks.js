(function (root) {
  const defaults = [
    {id:'discord',name:'Discord',url:'https://discord.com/app'},
    {id:'google',name:'Google',url:'https://www.google.com/'}
  ];
  function site(value) {
    const url=root.PanelNavigation.normalizeAddress(value);
    const origin=/^https?:\/\/([^/?#]+)/i.exec(url);
    if (!origin || !/^(?:\[[a-f0-9:]+\]|[^:\[\]\\]+)(?::\d{1,5})?$/i.test(origin[1])) throw new Error('URLを確認してください');
    return {url,origin:origin[0],host:origin[1].toLowerCase().replace(/:\d+$/,'').replace(/^www\./,'')};
  }
  function bookmark(value) {
    if (!value || typeof value.id!=='string' || !/^[\w-]{1,100}$/.test(value.id)) throw new Error('保存データの形式を確認してください');
    const name=String(value.name||'').trim();
    if (!name || name.length>60) throw new Error('名前を1〜60文字で入力してください');
    return {id:value.id,name,url:site(value.url).url};
  }
  function decode(text) {
    const data=JSON.parse(text);
    if (data.version!==1 || !Array.isArray(data.bookmarks) || data.bookmarks.length>200) throw new Error('保存データの形式を確認してください');
    const items=data.bookmarks.map(bookmark);
    if (new Set(items.map(x=>x.id)).size!==items.length) throw new Error('保存データに重複があります');
    return items;
  }
  function put(items,value) {
    const next=bookmark(value);
    const duplicate=items.find(x=>x.url.replace(/\/$/,'')===next.url.replace(/\/$/,'') && x.id!==next.id);
    if (duplicate) throw new Error('このURLは「'+duplicate.name+'」に保存済みです');
    if (!items.some(x=>x.id===next.id) && items.length>=200) throw new Error('ブックマークは200件まで保存できます');
    return items.some(x=>x.id===next.id) ? items.map(x=>x.id===next.id?next:x) : items.concat(next);
  }
  function iconSources(value) {
    const s=site(value);
    if (s.host==='discord.com' || s.host.endsWith('.discord.com')) return [];
    if (s.host==='google.com' || s.host.endsWith('.google.com')) return [];
    // Only contact the bookmarked origin. Never send saved domains to an icon aggregator.
    return [s.origin+'/apple-touch-icon.png',s.origin+'/favicon.png',s.origin+'/favicon.ico'];
  }
  const api={defaults,site,bookmark,decode,put,iconSources};
  root.PanelBookmarks=api;
  if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:window);
