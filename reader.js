'use strict';
const $=selector=>document.querySelector(selector);
const all=selector=>Array.from(document.querySelectorAll(selector));
const main=$('main');
const escapeText=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const icons={
  save:'M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z',
  search:'M17 17l4.5 4.5 M19 11A8 8 0 1 1 3 11a8 8 0 1 1 16 0',
  clear:'M6 6l12 12M18 6L6 18',
  arrow:'M4 12h16m-7-7 7 7-7 7',
  back:'M20 12H4m7-7-7 7 7 7',
  external:'M5 19 19 5M6 5h13v13',
  layers:'m2 7 10-5 10 5-10 5-10-5m0 5 10 5 10-5M2 17l10 5 10-5',
  compare:'M4 4h16v16H4zM12 4v16M7 8h2M7 12h2M15 8h2M15 12h2',
  copy:'M9 9h11v12H9zM5 15H3V3h11v2',
  chevron:'m6 9 6 6 6-6',
  contents:'M4 6h16M4 12h16M4 18h16',
  check:'m4 12 5 5L20 6',
  zoom:'M17 17l4 4M19 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0M11 7v8m-4-4h8'
};
const icon=(name,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[name]}"/></svg>`;
function readSetting(key,fallback=''){
  try{return localStorage.getItem(key)??fallback}catch{return fallback}
}
function saveSetting(key,value){
  try{localStorage.setItem(key,value);return true}catch{return false}
}
let mode=readSetting('gg');
if(!['en','zh','full'].includes(mode))mode='en';
const L=(zh,en)=>mode==='en'?en:zh;
const theme=key=>themes[key][mode==='en'?1:0];
const ids=new Set(catalog.map(a=>a.id));
let saved=new Set();
try{saved=new Set(JSON.parse(readSetting('gg.saved','[]')).filter(id=>ids.has(id)))}catch{}
let section='', kind='all', q='', current='', library='', results=catalog, listY=0;
let search, articles, dictionary, loadError='', compare=false;
let activeHeadings=[], comparisons=[], searchTimer, toastTimer, frame;
const titleFor=a=>L(a.z,a.t);
const kindFor=a=>a.f?L('发现','Finding'):L('猜想','Conjecture');
const linkForList=()=>'#'+library;

const escapeRegex=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

function toast(message){
  clearTimeout(toastTimer);
  $('#toast').textContent=message;
  $('#toast').hidden=false;
  toastTimer=setTimeout(()=>$('#toast').hidden=true,2400);
}

// The index is 53 KB. Load the original archive only for searches and articles.
const pending=new Set();
function requireText(file){
  if(pending.has(file))return;
  pending.add(file);
  loadError='';
  const script=document.createElement('script');
  script.src=file+'?v=5';
  script.onload=script.onerror=()=>{
    pending.delete(file);
    if(file==='data.js'&&typeof items!=='undefined'&&items.length===catalog.length){
      articles=new Map(items.map(a=>[a.id,a]));
      search=createSearch(items);
    }else if(file==='translations.js'&&typeof translations!=='undefined'&&catalog.every(a=>translations[a.id])){
      dictionary=translations;
    }else loadError=file;
    if(current){
      if(file==='data.js'||mode==='full')renderArticle(true);
    }else if(q)list();
  };
  document.head.append(script);
}
function ensureText(){
  if(!articles&&loadError!=='data.js')requireText('data.js');
  if(mode==='full'&&!dictionary&&loadError!=='translations.js')requireText('translations.js');
}
function updateHeader(){
  document.documentElement.lang=L('zh-CN','en');
  $('#lang').setAttribute('aria-label',L('阅读模式','Reading mode'));
  for(const b of all('#lang button'))b.setAttribute('aria-pressed',b.dataset.mode===mode);
  $('#indexLink').textContent=L('目录','Index');
  $('#indexLink').classList.toggle('selected',!library);
  $('#savedLink').classList.toggle('selected',!!library);
  $('#savedLink').innerHTML=icon('save',16)+L('收藏','Saved')+`<span>${saved.size}</span>`;
  $('#toTop').setAttribute('aria-label',L('回到顶部','Back to top'));
  $('#offline').textContent=L('离线版 v5','Offline edition v5');
  $('#original').textContent=L('原站 ↗','Original ↗');
  $('#attribution').textContent=L('非官方阅读版 · 原文与插图来自 Anthropic 的 Claude Conjectures。猜想仍待验证。','Unofficial reader · Text and figures from Claude Conjectures by Anthropic. Conjectures await validation.');
}
for(const b of all('#lang button'))b.onclick=()=>{
  if(mode===b.dataset.mode&&!loadError)return;
  const anchor=readingAnchor();
  const y=scrollY;
  mode=b.dataset.mode;
  saveSetting('gg',mode);
  loadError='';
  updateHeader();
  if(current){renderArticle();restoreAnchor(anchor)}
  else {showIndex();scrollTo(0,y)}
};
function saveButton(id,label=false){
  const on=saved.has(id),text=on?L('取消收藏','Remove from saved'):L('收藏','Save');
  return `<button class="bookmark" data-save="${id}" aria-label="${text} #${id}" title="${text}" aria-pressed="${on}">${icon('save',19)}${label?'<span>'+(on?L('已收藏','Saved'):text)+'</span>':''}</button>`;
}
main.addEventListener('click',event=>{
  const b=event.target.closest('[data-save]');
  if(!b)return;
  const id=b.dataset.save;
  if(saved.has(id))saved.delete(id);else saved.add(id);
  if(!saveSetting('gg.saved',JSON.stringify([...saved])))toast(L('浏览器未开放存储，收藏仅本次有效。','Storage unavailable. Saved for this session only.'));
  updateHeader();
  if(library&&!current){list();return}
  b.outerHTML=saveButton(id,!!current);
  $('[data-save="'+id+'"]')?.focus({preventScroll:true});
});

// Draw both strands from the same helical projection, with a fine registration grid.
function helix(){
  const point=(i,j)=>{
    const u=i/220,phase=u*12.15-.8+j*Math.PI;
    const x=12+506*u+Math.cos(phase)*9;
    const y=117-60*u+Math.sin(phase)*(48+8*Math.sin(u*5));
    return [x,y];
  };
  const coord=p=>p.map(v=>v.toFixed(1)).join(' ');
  let svg='<svg class="helix" viewBox="0 0 528 180" aria-hidden="true" fill="none">';
  svg+='<defs><pattern id="grid" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="0.85" fill="#9eb5a6"/></pattern><linearGradient id="fade"><stop stop-color="white" stop-opacity="0"/><stop offset=".16" stop-color="white"/><stop offset=".84" stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient><mask id="veil"><rect width="528" height="180" fill="url(#fade)"/></mask></defs>';
  svg+='<rect width="528" height="180" fill="url(#grid)" mask="url(#veil)" opacity=".68"/>';
  for(let i=0;i<=220;i+=3){
    const a=point(i,0),b=point(i,1);
    const ink=i%15===0?'#b95a2b':'#297767';
    svg+=`<path d="M${coord(a)}L${coord(b)}" stroke="${ink}" stroke-opacity=".46" stroke-width="1.2"/>`;
  }
  for(const j of [1,0]){
    const ink=j?'#bc592d':'#07584f';
    for(let k=-4;k<=4;k++){
      let path='';
      for(let i=0;i<=220;i++){
        const [x,y]=point(i,j),phase=i/220*12.15-.8+j*Math.PI;
        path+=(i?'L':'M')+coord([x+k*1.55,y+k*(1.1+Math.sin(phase)*.72)]);
      }
      svg+=`<path d="${path}" stroke="${ink}" stroke-width="${k===0?1.6:.86}" stroke-opacity="${1-Math.abs(k)*.08}"/>`;
    }
    for(let i=6;i<=220;i+=15){
      const [x,y]=point(i,j);
      svg+=`<circle cx="${x}" cy="${y}" r="3.1" fill="${ink}" stroke="#faf9f4" stroke-width="1"/>`;
    }
  }
  return svg+'</svg>';
}
const art=helix();
function hero(){
  if(library)return `<div class="collection"><h1>${L('我的收藏','Saved articles')}</h1><p>${L('收藏保存在当前浏览器中。','Saved in this browser.')}</p></div>`;
  return `<div class="hero"><div><div class="eyebrow">Claude Conjectures</div>
    <h1>${L('基因组凝望','Genome <i>Gazing</i>')}</h1>
    <p>${L('8 个主题，266 条猜想与 4 项发现。','266 conjectures and 4 findings across 8 themes.')}</p>
  </div>${art}</div>`;
}
function showIndex(){
  current='';
  activeHeadings=[];
  comparisons=[];
  document.title=library?L('我的收藏','Saved')+' · Genome Gazing':'Genome Gazing';
  const searchLabel=L('搜索','Search'),themesLabel=L('主题','Themes');
  const tabs=[['all',L('全部','All')],['conjectures',L('猜想','Conjectures')],['findings',L('发现','Findings')]];
  const topics=['',...Object.keys(themes)].map(k=>[k,k?theme(k):L('全部主题','All themes')]);
  main.innerHTML=hero()+`<div class="directory">
    <aside>
      <h2>${icon('layers',17)}${themesLabel}</h2>
      ${topics.map(([k,t])=>`<button data-theme="${k}"><span>${t}</span><small></small></button>`).join('')}
    </aside>
    <div class="browse">
      <div class="controls">
        <div class="query">${icon('search',21)}<input type="search" autocomplete="off" aria-label="${searchLabel}" placeholder="${L('搜索标题、正文或编号（如 #4）','Search titles, full text, or #ID')}"><kbd>/</kbd><button id="erase" aria-label="${L('清空搜索','Clear search')}">${icon('clear')}</button></div>
        <label class="mobileTheme">${icon('layers')}<select aria-label="${themesLabel}">${topics.map(([k,t])=>`<option value="${k}">${t}</option>`).join('')}</select>${icon('chevron')}</label>
        <div class="filters" role="group" aria-label="${L('类型','Type')}">
          ${tabs.map(([v,t])=>`<button data-kind="${v}">${t}<span></span></button>`).join('')}
          <button id="clear">${L('重置','Reset')}</button>
        </div>
      </div>
      <div id="count" role="status"></div><div id="rows"></div>
    </div>
  </div>`;
  $('input').value=q;
  $('.mobileTheme select').value=section;
  $('input').oninput=e=>{
    q=e.target.value;
    clearTimeout(searchTimer);
    searchTimer=setTimeout(list,90);
  };
  $('#erase').onclick=()=>{q=$('input').value='';list();$('input').focus()};
  $('#clear').onclick=()=>{section=q='';kind='all';showIndex();scrollTo(0,0)};
  for(const b of all('[data-kind]'))b.onclick=()=>{kind=b.dataset.kind;list();toFilters()};
  for(const b of all('[data-theme]'))b.onclick=()=>{section=b.dataset.theme;list();toFilters()};
  $('.mobileTheme select').onchange=e=>{section=e.target.value;list();toFilters()};
  list();
}
function toFilters(){
  if($('.browse').getBoundingClientRect().top<0)$('.browse').scrollIntoView();
}
function highlight(text,terms){
  if(!text||!terms?.length)return escapeText(text||'');
  const keys=terms.filter(t=>t&&t.length<120).slice(0,24);
  if(!keys.length)return escapeText(text);
  const re=new RegExp('('+keys.map(escapeRegex).join('|')+')','gi');
  return text.split(re).map((s,i)=>i%2?'<mark>'+escapeText(s)+'</mark>':escapeText(s)).join('');
}
function row({item:a,snippet,terms}){
  return `<div class="entry"><a class="row" href="#${a.id}">
    <img loading="lazy" decoding="async" width="130" height="100" src="fig/${a.id}.svg" alt="">
    <div class="rowText"><div class="meta"><b>#${a.id}</b><span>${theme(a.s)}</span>${a.f?'<em>'+kindFor(a)+'</em>':''}</div>
    <strong>${highlight(titleFor(a),terms)}</strong>
    ${mode!=='en'?'<span lang="en">'+highlight(a.t,terms)+'</span>':''}
    ${snippet?'<p class="snippet">'+highlight(snippet,terms)+'</p>':''}</div></a>
    ${saveButton(a.id)}</div>`;
}
const exactId=query=>/^(?:#|id:)?\s*\d{1,3}$/i.test(query);
function list(){
  if(!$('#rows'))return;
  const query=q.trim(),exact=exactId(query);
  let matches;
  if(!query)matches=catalog.map(item=>({item}));
  else if(exact)matches=catalog.filter(a=>a.id===String(Number(query.match(/\d+/)[0]))).map(item=>({item}));
  else {
    ensureText();
    if(!search||(mode==='full'&&!dictionary&&!loadError))matches=[];
    else matches=search(query,mode==='full'?dictionary:null);
  }
  if(library)matches=matches.filter(m=>saved.has(m.item.id));
  const inTheme=m=>!section||m.item.s===section;
  const inKind=m=>kind==='all'||(kind==='findings')===m.item.f;
  const byKind=matches.filter(inKind),byTheme=matches.filter(inTheme);
  const counts={all:byTheme.length,findings:byTheme.filter(m=>m.item.f).length};
  counts.conjectures=counts.all-counts.findings;
  for(const b of all('[data-kind]')){
    b.setAttribute('aria-pressed',kind===b.dataset.kind);
    b.querySelector('span').textContent=counts[b.dataset.kind];
  }
  for(const b of all('[data-theme]')){
    const key=b.dataset.theme;
    b.setAttribute('aria-pressed',key===section);
    b.querySelector('small').textContent=key?byKind.filter(m=>m.item.s===key).length:byKind.length;
  }
  $('.mobileTheme select').value=section;
  const filtered=byKind.filter(inTheme);
  results=filtered.map(m=>m.item);
  $('#erase').hidden=!q;
  $('.query kbd').hidden=!!q;
  $('#clear').hidden=!(q||section||kind!=='all');
  const status=$('#count');
  const wait=query&&!exact&&(!search||(mode==='full'&&!dictionary));
  status.classList.toggle('visible',!!wait);
  status.textContent=wait?(loadError?L('全文加载失败，请重试。','Full text unavailable. Please retry.'):L('正在载入全文…','Loading full text…')):results.length+L(' 条记录',results.length===1?' entry':' entries');
  if(wait&&loadError){
    const retry=document.createElement('button');
    retry.textContent=L('重试','Retry');
    retry.onclick=()=>{loadError='';list()};
    status.append(retry);
  }
  const empty=library&&!saved.size?L('暂无收藏。点击文章旁的书签即可添加。','Use the bookmark beside an article to save it here.'):L('没有匹配的文章。请尝试其他关键词或重置筛选。','No matching articles. Try another search or reset the filters.');
  $('#rows').innerHTML=filtered.map(row).join('')||(wait?'':`<p class="empty">${empty}</p>`);
}

const headings={'Significance if true':'若成立，有何意义','Summary':'摘要','Supporting evidence':'支持证据','Potential follow-ups':'后续研究方向','References':'参考文献','Data':'数据','Outcome':'后续结果','Disclosure':'披露','Experimental evidence':'实验证据'}
function applyChinese(article){
 const text=dictionary?.[article.id]
 const notice=$('#notice')
 if(!text){
  notice.textContent=pending.has('translations.js')?'正在加载中文译文…':'译文未能加载，已显示英文原文。请再次选择“全文翻译”重试。'
  return
 }
 const counts={}
 let missing=false
 for(const block of document.querySelectorAll('#body > section:not(.data):not(.references)')){
  for(const node of block.querySelectorAll('p,h3,li')){
   if(node.closest('.methods'))continue
   let type=block.className
   if(node.tagName==='H3')type='heading'
   else if(node.parentElement.tagName==='FIGCAPTION')type='caption'
   else if(node.classList.contains('limit'))type='limit'
   else if(type==='questions')type=node.tagName==='LI'?'question':'premise'
   counts[type]=(counts[type]||0)+1
   const key=article.id+'.'+type+'.'+String(counts[type]).padStart(2,'0')
   const value=text[key]
   if(!value){missing=true;continue}
   const number=type==='heading'?node.querySelector('small'):null
   const english=document.createElement('span')
   english.className='parallel'
   english.lang='en'
   for(const child of node.childNodes)if(child!==number)english.append(child.cloneNode(true))
   comparisons.push([node,english])
   node.lang='zh-CN'
   node.textContent=value
   if(number)node.prepend(number)
   if(type==='limit'){
    const label=document.createElement('strong')
    label.textContent='局限性：'
    node.prepend(label)
   }
   if(type==='question'&&value.includes('？')){
    const end=value.indexOf('？')+1
    const question=document.createElement('strong')
    question.textContent=value.slice(0,end)
    node.textContent=value.slice(end)
    node.prepend(question)
   }
  }
 }
 notice.textContent=missing?'部分译文缺失，对应段落显示英文原文。':'中文译文仅供参考。图内标注、表格、方法清单和参考资料保留原文。'
}

function readingAnchor(){
  if(!current||scrollY<120)return null;
  const nodes=all('#body h2,#body h3,#body p,#body li,#body figure');
  const index=nodes.findIndex(n=>n.getBoundingClientRect().bottom>100);
  return index<0?null:{index,y:nodes[index].getBoundingClientRect().top};
}
function restoreAnchor(anchor){
  if(!anchor)return;
  const node=all('#body h2,#body h3,#body p,#body li,#body figure')[anchor.index];
  if(node)scrollBy(0,node.getBoundingClientRect().top-anchor.y);
}
function referenceButtons(container){
  const refs=all('#body .references ol > li');
  if(!refs.length)return;
  const walker=document.createTreeWalker(container,NodeFilter.SHOW_TEXT);
  const nodes=[];
  while(walker.nextNode()){
    const n=walker.currentNode;
    if(/\[\d+\]/.test(n.data)&&!n.parentElement.closest('.data,.references,a,button,code'))nodes.push(n);
  }
  for(const n of nodes){
    const frag=document.createDocumentFragment();
    let start=0;
    for(const m of n.data.matchAll(/\[(\d+)\]/g)){
      const index=Number(m[1])-1;
      if(!refs[index])continue;
      const button=document.createElement('button');
      button.className='cite';
      button.setAttribute('aria-label',L('文献 ','Reference ')+m[1]);
      button.textContent=m[0];
      button.onclick=()=>{
        $('#refTitle').textContent=L('参考文献 ','Reference ')+m[0];
        $('#refClose').textContent=L('关闭','Close');
        $('#refText').replaceChildren(...Array.from(refs[index].childNodes,c=>c.cloneNode(true)));
        $('#refDialog').showModal();
      };
      frag.append(n.data.slice(start,m.index),button);
      start=m.index+m[0].length;
    }
    if(start){frag.append(n.data.slice(start));n.replaceWith(frag)}
  }
}
function updateParallel(){
  $('#compare').setAttribute('aria-pressed',compare);
  for(const [node,en] of comparisons){
    if(compare)node.append(en);
    else en.remove();
  }
}
function setupFigure(img){
  img.tabIndex=0;
  img.setAttribute('role','button');
  img.title=L('点击放大','Enlarge figure');
  img.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();img.click()}};
  img.onclick=()=>{
    const viewport=$('#viewport'),figure=img.closest('figure'),caption=figure.querySelector('figcaption');
    viewport.className='';
    $('#viewport img').src=img.src;
    $('#viewport img').alt=img.alt;
    const copy=caption?.cloneNode(true);
    copy?.querySelectorAll('.parallel').forEach(n=>n.remove());
    $('#caption').textContent=copy?.textContent.trim()||img.alt;
    $('#caption').lang=caption?.querySelector('p')?.lang||'en';
    $('#full').href=img.src;
    $('#full').textContent=L('打开原图 ↗','Original figure ↗');
    $('#close').textContent=L('关闭 ×','Close ×');
    $('#zoom').textContent=L('放大','Zoom in');
    $('#viewport img').onclick=$('#zoom').onclick=()=>{
      const big=viewport.classList.toggle('large');
      $('#zoom').textContent=big?L('适应窗口','Fit'):L('放大','Zoom in');
    };
    $('#viewer').showModal();
    $('#caption').scrollTop=viewport.scrollLeft=viewport.scrollTop=0;
  };
}
$('#close').onclick=()=>$('#viewer').close();
$('#refClose').onclick=()=>$('#refDialog').close();
for(const dlg of all('dialog'))dlg.addEventListener('click',e=>{
  const r=dlg.getBoundingClientRect();
  if(e.target===dlg&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))dlg.close();
});
function outline(){
  activeHeadings=all('#body h2,#body .evidence h3');
  const toc=$('.toc nav'),select=$('.jump select');
  let evidence=0;
  for(const h of activeHeadings){
    const sub=h.tagName==='H3';
    if(!sub&&mode!=='en'&&headings[h.textContent]){
      h.textContent=headings[h.textContent];h.lang='zh-CN';
    }
    const label=sub?L('证据 ','Evidence ')+String(++evidence).padStart(2,'0'):h.textContent;
    const button=document.createElement('button');
    button.textContent=label;
    if(sub){button.className='sub';button.title=h.textContent}
    button.onclick=()=>h.scrollIntoView();
    toc.append(button);
    select.add(new Option((sub?'　':'')+label));
  }
  select.onchange=()=>activeHeadings[select.selectedIndex]?.scrollIntoView();
}
function articleFooter(){
  const i=results.findIndex(a=>a.id===current);
  const adjacent=(a,back)=>a?`<a href="#${a.id}"><span>${back?icon('back'):''}${back?L('上一篇','Previous'):L('下一篇','Next')} · #${a.id}${back?'':icon('arrow')}</span>${escapeText(titleFor(a))}</a>`:'<div></div>';
  return `<div class="nextLinks">${adjacent(results[i-1],true)}${adjacent(i>=0&&results[i+1],false)}</div><a class="return" href="${linkForList()}">${icon('back')}${L('返回目录','Return to index')}</a>`;
}
function renderArticle(keep=false){
  const anchor=keep?readingAnchor():null;
  ensureText();
  const a=articles?.get(current)||catalog.find(a=>a.id===current);
  const cn=mode!=='en',full=mode==='full';
  document.title=titleFor(a)+' · Genome Gazing';
  activeHeadings=[];comparisons=[];
  if(!a.b){
    main.innerHTML=`<div class="loading" role="status">${loadError==='data.js'?L('正文暂时无法加载。','Unable to load this article.'):L('正在载入文章…','Loading article…')} <button id="retry">${L('重试','Retry')}</button></div>`;
    $('#retry').hidden=loadError!=='data.js';
    $('#retry').onclick=()=>{loadError='';renderArticle()};
    return;
  }
  const back=library?L('我的收藏','Saved'):L('目录','Index');
  main.innerHTML=`<div class="reader">
    <div class="toc">
      <a class="return" href="${linkForList()}">${icon('back')}${back}</a>
      <label class="jump">${icon('contents')}<select aria-label="${L('章节','Contents')}"></select>${icon('chevron',16)}</label>
      <nav aria-label="${L('章节','Contents')}"></nav>
      ${full&&dictionary?'<button id="compare">'+icon('compare')+'中英对照</button>':''}
    </div>
    <article>
      <div class="actions">
        <div class="meta"><b>#${a.id}</b><span>${kindFor(a)}</span><span>v${a.v}</span></div>
        ${saveButton(a.id,true)}
        <a target="_blank" rel="noopener" href="https://conjectures.claude.com/genome-gazing/${a.id}">${L('原文','Source')}${icon('external',16)}</a>
      </div>
      <div class="category">${theme(a.s)}</div>
      <h1>${escapeText(titleFor(a))}</h1>
      ${cn?'<p class="subtitle" lang="en">'+escapeText(a.t)+'</p>':''}
      ${full?'<div id="notice" role="status"></div>':''}
      <div id="body" lang="en">${a.b}</div>
      ${articleFooter()}
    </article>
  </div>`;
  if(full)applyChinese(a);
  if($('#compare')){
    $('#compare').onclick=()=>{
      const pos=readingAnchor();
      compare=!compare;
      updateParallel();
      showHits();
      restoreAnchor(pos);
      scheduleProgress();
    };
    updateParallel();
  }
  outline();
  for(const img of all('figure img'))setupFigure(img);
  referenceButtons($('#body'));
  for(const [,en] of comparisons)if(!en.isConnected)referenceButtons(en);
  showHits();
  restoreAnchor(anchor);
  scheduleProgress();
}
// Mark only rendered text nodes. Preserve source formatting and citation controls.
function showHits(){
  $('#hits')?.remove();
  const terms=q.trim();
  if(!terms||exactId(terms)||!$('#body'))return;
  const root=$('#body');
  for(const m of root.querySelectorAll('mark.hit'))m.replaceWith(...m.childNodes);
  for(const [,en] of comparisons)if(!en.isConnected){
    for(const m of en.querySelectorAll('mark.hit'))m.replaceWith(...m.childNodes);
    en.normalize();
  }
  root.normalize();
  const keys=[...new Set(terms.split(/\s+/))].filter(t=>t.length<120).sort((a,b)=>b.length-a.length).slice(0,24);
  if(!keys.length)return;
  const re=new RegExp(keys.map(escapeRegex).join('|'),'gi');
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  const nodes=[],hits=[];
  while(walker.nextNode()){
    const n=walker.currentNode;
    if(!n.parentElement.closest('button,small'))nodes.push(n);
  }
  for(const n of nodes){
    const piece=document.createDocumentFragment();
    let offset=0;
    for(const match of n.data.matchAll(re)){
      const mark=document.createElement('mark');
      mark.className='hit';
      mark.textContent=match[0];
      piece.append(n.data.slice(offset,match.index),mark);
      hits.push(mark);
      offset=match.index+match[0].length;
    }
    if(offset){piece.append(n.data.slice(offset));n.replaceWith(piece)}
  }
  if(!hits.length)return;
  let active=-1;
  const bar=document.createElement('div');
  bar.id='hits';
  const message=L('处匹配',' matches');
  bar.innerHTML='<span role="status"></span><button class="prev" aria-label="'+L('上一处','Previous match')+'">'+icon('back')+'</button><button class="next" aria-label="'+L('下一处','Next match')+'">'+icon('arrow')+'</button><button class="dismiss" aria-label="'+L('关闭高亮','Dismiss highlights')+'">'+icon('clear')+'</button>';
  main.append(bar);
  const count=bar.querySelector('span');
  count.textContent=hits.length+message;
  function jump(step){
    hits[active]?.classList.remove('here');
    active=active<0?(step>0?0:hits.length-1):(active+step+hits.length)%hits.length;
    const hit=hits[active];
    hit.classList.add('here');
    hit.scrollIntoView({block:'center',inline:'nearest'});
    count.textContent=(active+1)+' / '+hits.length;
  }
  bar.querySelector('.next').onclick=()=>jump(1);
  bar.querySelector('.prev').onclick=()=>jump(-1);
  bar.querySelector('.dismiss').onclick=()=>{
    for(const h of hits)h.replaceWith(...h.childNodes);
    root.normalize();
    bar.remove();
  };
}

function progress(){
  frame=0;
  $('#toTop').hidden=scrollY<550;
  $('#progress').style.width=current?Math.min(100,100*scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight))+'%':'0';
  if(!activeHeadings.length)return;
  let active=0;
  activeHeadings.forEach((heading,i)=>{if(heading.getBoundingClientRect().top<=105)active=i});
  const select=$('.jump select');
  if(select.selectedIndex!==active)select.selectedIndex=active;
  all('.toc nav button').forEach((b,i)=>{
    if(i===active&&!b.classList.contains('active')){
      const nav=b.parentElement,box=b.getBoundingClientRect(),viewport=nav.getBoundingClientRect();
      if(box.bottom>viewport.bottom||box.top<viewport.top)nav.scrollTop+=box.top-viewport.top-30;
    }
    b.classList.toggle('active',i===active);
  });
}
function scheduleProgress(){if(!frame)frame=requestAnimationFrame(progress)}
function route(){
  clearTimeout(searchTimer);
  for(const dialog of all('dialog[open]'))dialog.close();
  const hash=location.hash.slice(1);
  if(ids.has(hash)){
    if(!current)listY=scrollY;
    current=hash;
    renderArticle();
    scrollTo(0,0);
  }else{
    const dest=hash==='saved'?'saved':'';
    if(library!==dest){
      section=q='';kind='all';listY=0;library=dest;
    }
    showIndex();
    scrollTo(0,listY);
  }
  updateHeader();
  scheduleProgress();
}
$('#toTop').onclick=()=>scrollTo(0,0);
addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||$('dialog[open]'))return;
  if(e.key==='Escape'&&$('#hits'))$('#hits .dismiss').click();
  if(e.key==='/'&&!current&&e.target!==$('input')){
    e.preventDefault();
    $('input').focus();
    $('input').select();
  }
});
history.scrollRestoration='manual';
addEventListener('scroll',scheduleProgress,{passive:true});
addEventListener('resize',scheduleProgress);
addEventListener('hashchange',route);
route();
