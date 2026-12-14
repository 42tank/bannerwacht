import {fresh,deploy,ready,swap,step,targets,counts,finish,colors,names,ranks,levels,iconId,coord,row,file,lake,mobile,RED,BLUE,FLAG,BOMB,quantities} from './game.js';
import {choose} from './player.js';
import {icon,shield} from './icons.js?v=2';
import {Duel,parseLink,arena,profile,newTicket} from './duell.js?v=2';
import {music,setMusic,beginMusic} from './music.js?v=2';
const $=sel=>document.querySelector(sel);
const grid=$('#grid'),field=$('#field'),fx=$('#fx'),dialog=$('#dialog'),command=$('#command'),cover=$('#cover');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const KEY='bannerwacht-match-v1';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const textFor=[
 'Deine Fahne bleibt an ihrem Platz. Wer die gegnerische Fahne erobert, gewinnt sofort. Lass sie gut bewachen.',
 'Der Spion ist die einzige Figur, die einen Feldmarschall im Angriff besiegt. Greift der Feldmarschall zuerst an, verliert der Spion.',
 'Der Aufklärer darf beliebig weit geradeaus ziehen und direkt angreifen. Er darf weder Figuren noch Seen überspringen. Ein weiter Zug verrät seinen Rang.',
 'Nur ein Mineur gewinnt beim Angriff auf eine Bombe. Nach dem Entschärfen rückt er auf ihr Feld vor.',
 'Der Unteroffizier ist dem Mineur, dem Aufklärer und dem Spion überlegen. Er zieht ein Feld waagrecht oder senkrecht.',
 'Der Leutnant besiegt Figuren der Ränge 1 bis 4. Er zieht ein Feld waagrecht oder senkrecht.',
 'Der Hauptmann besiegt Figuren der Ränge 1 bis 5. Er zieht ein Feld waagrecht oder senkrecht.',
 'Der Major besiegt Figuren der Ränge 1 bis 6. Er zieht ein Feld waagrecht oder senkrecht.',
 'Der Oberst besiegt Figuren der Ränge 1 bis 7. Nur General und Feldmarschall haben einen höheren Rang.',
 'Der General hat den zweithöchsten Rang. Nur der Feldmarschall und eine Bombe können ihn allein aufhalten. Treffen zwei Generäle aufeinander, scheiden beide aus.',
 'Der Feldmarschall ist die stärkste Figur. Nimm dich vor Bomben und vor dem Spion in Acht, wenn dieser zuerst angreift.',
 'Eine Bombe bleibt auf ihrem Feld. Angreifer scheiden aus, die Bombe bleibt liegen. Nur ein Mineur kann sie entfernen.'
];
let saved;
try{
  const v=JSON.parse(localStorage.getItem(KEY));
  if(v&&v.game?.board?.length===100&&['setup','play','over'].includes(v.game.phase))saved=v;
}catch{}
let g=saved?.game||fresh(), sound=saved?.sound??true;
let net=null,localGame=g,connecting=false,originalMusic=null,queue=null;
const safeName=v=>String(v||'').replace(/[^a-zA-Z0-9äöüÄÖÜß #]/g,'').slice(0,32);
try{sound=JSON.parse(localStorage.getItem('bannerwacht-fx'))??sound}catch{}
const home=location.origin+location.pathname;
const remaining=(g,s)=>g.remaining?.[s]||counts(g,s);
const following=()=>location.hash.startsWith('#duell=')||location.hash.startsWith('#partie=');
let selected=-1,legal=[],tip=null,busy=false,drag=null,mode='',origin='',cpuDue=0,stamp=performance.now(),toastId,audio;
if(g.mode==='pair'&&g.phase!=='over'&&saved)g.cover=true;
const me=()=>net?net.side:(g.mode==='bot'||g.phase==='over'?RED:g.turn);
const human=()=>net?!net.pending&&(g.phase==='setup'?!net.ready[net.side]:g.turn===net.side):(g.mode!=='bot'||g.turn===RED);
const idx=i=>me()?99-i:i;
const visible=p=>p&&(p.s===me()||g.phase==='over'||g.open||p.seen);
const team=s=>s?'blue':'red';
const title=s=>net?(s===me()?'Du · '+colors[s]:!net.joined?'Freier Platz':net.duo?safeName(net.duo[s]).split(' ')[0]:'Team '+colors[s]):g.mode==='bot'?(s?'Computer':'Du'):('Team '+colors[s]);
const pic=r=>`assets/figur-${iconId(r)}.webp`;
const num=r=>mobile(r)?r:'';
const desc=r=>names[r]+(mobile(r)?' · Rang '+r:'');
const btn=(a,t,i='',gold=false)=>`<button class="btn${gold?' gold':''}" data-act="${a}">${i?icon(i):''}${t}</button>`;
const tiny=(a,t,i)=>`<button class="tool only" aria-label="${t}" title="${t}" data-act="${a}">${icon(i)}</button>`;
const options=(items,value)=>items.map(([v,t])=>`<option value="${v}"${value==v?' selected':''}>${t}</option>`).join('');
const difficulty=()=>options(levels.map((t,i)=>[i,t]),g.level);
function save(){
  if(net){
    if(g.phase==='setup'&&!net.ready[me()]){
      net.draft=armyFor(me());net.draftRound=net.round;
    }else net.draft=null;
    net.save();return;
  }
  if(following())return;
  try{localStorage.setItem(KEY,JSON.stringify({game:g,sound}))}catch{}
}
function audioOn(){
  if(!sound&&!music.enabled)return;
  try{audio??=new (window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume().catch(()=>{})}catch{}
}
function chime(type){
  if(!sound||!audio)return;
  const notes={pick:[578],drop:[316,470],go:[330,415,494,660],fight:[185,146,277],win:[392,523,659,784,1047],lose:[392,330,294,220],hint:[660,880],timeout:[220]}[type]||[450];
  const long=['go','win','lose'].includes(type);
  notes.forEach((f,i)=>{
    const start=audio.currentTime+i*(long?.117:.056),end=start+(long?.48:.166);
    const osc=audio.createOscillator(),gain=audio.createGain();
    osc.type=type==='fight'?'triangle':'sine';
    osc.frequency.setValueAtTime(f,start);osc.frequency.exponentialRampToValueAtTime(f*(long?1:.86),end);
    gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(.066,start+.009);gain.gain.exponentialRampToValueAtTime(.0001,end);
    osc.connect(gain);gain.connect(audio.destination);osc.start(start);osc.stop(end+.02);
  });
}
function soundButton(){
  $('#sound').innerHTML=icon(sound?'sound':'mute');
  $('#sound').title=sound?'Effekte ausschalten':'Effekte einschalten';
  const active=music.enabled&&music.volume>0;
  $('#music').title=active?'Musik ausschalten':'Musik einschalten';
  $('#music').setAttribute('aria-label',$('#music').title);
  $('#music').setAttribute('aria-pressed',String(!!active));
  $('#music').innerHTML=icon(active?'music':'silent');
  $('#sound').setAttribute('aria-label',$('#sound').title);
}
function toast(text){
  clearTimeout(toastId);$('#message').textContent=text;$('#message').classList.add('show');
  toastId=setTimeout(()=>$('#message').classList.remove('show'),2350);
}
function small(r){
  return `<span class="smallpic"><img src="${pic(r)}" alt="">${num(r)?`<b>${r}</b>`:''}</span>`;
}
function piece(p,show=visible(p)){
  if(!p)return '';
  const c='piece '+team(p.s);
  if(!show)return `<span class="${c} hidden"><img class="back" src="assets/wolf.svg" alt=""></span>`;
  return `<span class="${c}${!mobile(p.r)?' special':''}" data-rank="${p.r}"><img class="portrait" src="${pic(p.r)}" alt="">${mobile(p.r)?`<span class="number${p.r===10?' ten':''}">${p.r}</span>`:''}</span>`;
}
function ledgerHTML(){
  const nums=[remaining(g,0),remaining(g,1)];
  return `<div class="ledger-head"><h2>Figuren</h2>${[0,1].map(s=>`<span class="crest" role="img" aria-label="${colors[s]}" title="${colors[s]} · Verbliebene Figuren">${shield(s)}</span>`).join('')}</div>
    <div class="rank-list">${ranks.map(r=>`<button class="rank-row" data-r="${r}" aria-label="${desc(r)}, Rot ${nums[0][r]}, Blau ${nums[1][r]}. Details"><span class="label">${small(r)}${names[r]}</span>
    ${[0,1].map(s=>`<span class="count ${team(s)}${nums[s][r]?'':' empty'}">${nums[s][r]}</span>`).join('')}</button>`).join('')}</div>`;
}
const cells=Array.from({length:100},(_,i)=>{
 const cell=document.createElement('button');cell.type='button';cell.tabIndex=i===60?0:-1;cell.className='cell';grid.append(cell);return cell;
});
function coords(){
  const labels=Array.from({length:10},(_,i)=>`<span>${file(idx(i))}</span>`).join('');
  const numbers=Array.from({length:10},(_,i)=>`<span>${row(idx(i*10))}</span>`).join('');
  $('#coords').innerHTML=`<div class="hor">${labels}</div><div class="hor bottom">${labels}</div><div class="ver">${numbers}</div><div class="ver right">${numbers}</div>`;
}
function drawBoard(){
  const last=g.moves.at(-1),moving=human()&&!busy&&g.phase!=='over';
  for(let n=0;n<100;n++){
    const i=idx(n), el=cells[n], p=g.board[i], can=moving&&p?.s===g.turn;
    let c='cell'+((Math.floor(i/10)+i)%2?' alt':'');
    if(lake(i))c+=' lake';
    else if(can)c+=' can';
    if(last?.a===i)c+=' from';
    if(last?.b===i)c+=' to';
    if(i===selected)c+=' selected';
    if(legal.includes(i))c+=p?' attack':' dest';
    if(tip?.a===i)c+=' tip-from';
    if(tip?.b===i)c+=' tip-to';
    el.className=c;
    el.dataset.pos=i;
    const label=lake(i)?'See':p?colors[p.s]+' · '+(visible(p)?desc(p.r):'Verdeckt'+(p.moved?', bereits gezogen':'')):legal.includes(i)?'Mögliches Ziel':'Frei';
    el.setAttribute('aria-label',coord(i)+', '+label);
    el.setAttribute('aria-pressed',String(i===selected));el.disabled=lake(i);
    el.title=p?label:'';
    const html=piece(p);
    if(el._drawn!==html){el.innerHTML=html;el._drawn=html}
  }
  document.querySelectorAll('#ledger .rank-row').forEach(el=>el.classList.toggle('emph',selected>=0&&g.board[selected]?.r===Number(el.dataset.r)));
}
function players(){
  $('#players').innerHTML=[1-me(),me()].map((s,k)=>{
    const count=g.board.reduce((n,p)=>n+(p?.s===s?1:0),0);
    return `<section aria-label="${colors[s]}" class="player ${team(s)} ${k?'bottom':'top'}${g.phase==='play'&&s===g.turn?' active':''}"><div class="hero"><img src="${pic(s?8:10)}" alt=""><b>${shield(s)}</b></div>
    <div class="person"><h3>${title(s)}</h3><div class="stats"><span aria-label="${count} Figuren" title="${count} Figuren">${icon('people')}${count}</span><time id="clock${s}" title="Zugzeit">${icon('clock')}<b></b></time></div></div></section>`;
  }).join('');
  clocks();
}
function clocks(){
  for(const s of [0,1]){
    const el=$('#clock'+s);if(!el)continue;
    const setup=net?.duo&&g.phase==='setup';
    const t=Math.max(0,Math.ceil((setup||s===g.turn?g.left:g.clock*1000)/1000));
    el.title=setup?'Zeit für die Aufstellung':'Zugzeit';
    el.classList.toggle('urgent',!!g.clock&&t<=10&&g.phase==='play'&&g.turn===s);
    el.querySelector('b').textContent=g.clock?Math.floor(t/60)+':'+String(t%60).padStart(2,'0'):'∞';
  }
}
function moveTitle(m){
  if(m.outcome===null)return m.known||m.s===me()||g.open||g.phase==='over'?names[m.rank]+' zieht':'Verdeckter Zug';
  if(m.outcome===0)return names[m.rank]+' · Beide scheiden aus';
  if(m.other===FLAG)return 'Fahne erobert';
  if(m.other===BOMB&&m.outcome>0)return 'Mineur entschärft Bombe';
  return names[m.outcome>0?m.rank:m.other]+' besiegt '+names[m.outcome>0?m.other:m.rank];
}
function moveSummary(m){
  return `<div><strong class="${team(m.s)}Text">${colors[m.s]} · ${coord(m.a)} – ${coord(m.b)}</strong><small>${moveTitle(m)}</small></div>`;
}
function ending(){
  const r=g.result;
  if(!r)return ['',''];
  if(r.why==='setup'||r.why==='left')return ['Duell beendet',r.why==='setup'?'Die Zeit für die Aufstellung ist abgelaufen.':colors[1-r.winner]+' hat das Duell vor dem ersten Zug verlassen.'];
  const heading=r.winner===null?'Unentschieden':g.mode==='pair'?colors[r.winner]+' gewinnt':r.winner===me()?'Du gewinnst!':colors[r.winner]+' gewinnt';
  const who=colors[r.winner],other=colors[1-r.winner];
  const line={left:other+' hat das Duell vor dem ersten Zug verlassen.',resign:other+' hat aufgegeben.',flag:who+' hat die gegnerische Fahne erobert.',stuck:other+' kann keine Figur mehr ziehen.',time:'Die Zugzeit von '+other+' ist abgelaufen.',draw:'120 Züge ohne Begegnung. Beide Seiten halten stand.'}[r.why];
  return [heading,line];
}
const ornament='<div class="ornament"><img src="assets/flags.svg" alt=""></div>';
function control(){
  if(net)return onlineControl();
  const p=g.board[selected],last=g.moves.at(-1);
  if(g.phase==='setup'){
    command.innerHTML=`${ornament}<h2>Aufstellung</h2><p class="desc">${p?`<strong>${desc(p.r)}</strong><br>Wähle die zweite Figur zum Tauschen.`:'Wähle zwei deiner Figuren, um ihre Plätze zu tauschen.'}</p>
      ${g.mode==='bot'?`<label class="level"><span>Spielstärke</span><select id="quickLevel" aria-label="Spielstärke">${difficulty()}</select></label>`:`<div class="rule">${colors[g.turn]}</div>`}
      <div class="command-buttons">${btn('shuffle','Neu mischen','shuffle')}${btn('start',g.mode==='pair'?'Bereit':'Spiel starten','play',true)}</div><div class="phone-pvp">${btn('search','PvP','world').replace('class="btn','class="btn online')}${btn('online','Einladen','link')}</div>`;
  }else if(g.phase==='play'){
    const turn=g.mode==='pair'?colors[g.turn]+' ist am Zug':human()?'Du bist am Zug':'Blau ist am Zug';
    let line=!human()?'Der Computer überlegt …':tip?`Tipp für ${names[g.board[tip.a].r]}<br>${coord(tip.a)} nach ${coord(tip.b)}`:p?
      `<strong>${desc(p.r)}</strong><br>${!mobile(p.r)?'Diese Figur bleibt stehen.':!legal.length?'Kein freier Weg.':legal.length===1?'Ein mögliches Ziel.':legal.length+' mögliche Ziele.'}`:
      (g.moves.length===0?'Wähle eine Figur und dann ein markiertes Zielfeld.':'Welche Figur möchtest du ziehen?');
    if(g.quiet>=100&&!p&&!tip)line=`Noch ${120-g.quiet} Züge ohne Begegnung bis zum Remis.`;
    command.innerHTML=`<div class="rule">Zug ${g.moves.length+1}</div><h2>${turn}</h2><p class="desc">${line}</p>
    <div class="last">${last?((last.known||last.s===me()||g.open?small(last.rank):icon('unknown'))+moveSummary(last)):icon('flag')+'<div><strong>Dein Ziel</strong><small>Erobere die gegnerische Fahne.</small></div>'}</div>
    <div class="play-actions">${btn('hint','Tipp','bulb')}${tiny('history','Zugverlauf','log')}${tiny('pause','Pause','pause')}</div>`;
    $('[data-act="hint"]').disabled=!human()||busy;
  }else{
    const [heading,line]=ending();
    command.innerHTML=`${ornament}<h2>${heading}</h2><p class="desc">${line}</p><div class="command-buttons">${btn('history','Zugverlauf','log')}${btn('new','Neue Partie','new',true)}</div>`;
  }
}
function deselect(){selected=-1;legal=[];tip=null}
function select(i){
  deselect();
  if(i>=0){selected=i;legal=g.phase==='play'?targets(g,i):[];chime('pick')}
  drawBoard();control();
}
function draw(){
  updateHeader();
  coords();$('#ledger').innerHTML=ledgerHTML();drawBoard();players();control();soundButton();
  if(g.cover){
    cover.hidden=false;$('.shell').inert=true;
    cover.innerHTML=`<section class="panel"><img src="${pic(g.turn?8:10)}" alt=""><h2>${title(g.turn)} ist dran</h2><p>Gib das Gerät an Team ${colors[g.turn]} weiter. Die Aufstellung bleibt bis dahin verdeckt.</p>${btn('uncover','Ich bin bereit','play',true)}</section>`;
    cover.querySelector('button').focus();
  }else{cover.hidden=true;cover.innerHTML='';$('.shell').inert=false}
  if(!net&&!busy&&!g.cover&&g.phase==='play'&&!human()&&!cpuDue)cpuDue=performance.now()+850+Math.random()*490;
  stamp=performance.now();save();
}
function ghost(p,i,show){
  const n=idx(i),el=document.createElement('span');
  el.className='ghost';el.style.left=n%10*10+'%';el.style.top=Math.floor(n/10)*10+'%';
  el.innerHTML=piece(p,show);fx.append(el);return el;
}
function notifyEnd(){
  const [heading,line]=ending();
  if(g.result.winner!==null)chime(g.mode==='pair'||g.result.winner===me()?'win':'lose');
  openDialog('end',heading,`<img class="celebration" alt="" src="${g.result.winner===null?'assets/flags.svg':pic(g.result.winner?8:10)}"><p>${line}</p><p class="note">${g.moves.length} Züge gespielt</p>${scoreLine()}<div class="dialog-bar">${btn('close','Brett ansehen')}${net?.duo?btn('ladder','Rangliste','cup',true):net&&canRepeat()?btn('again','Revanche','',true):btn('new',net?'Zurück':'Neue Partie','',true)}</div>`);
}
function faceOff(m){
  const {s,rank:r,other:q,outcome:v}=m;
  const unit=(r,s,loss)=>`<div class="warrior ${loss?'lost':''}"><img alt="" src="${pic(r)}"><b class="${team(s)}Text">${names[r]}</b></div>`;
  const result=q===FLAG?'Fahne erobert':!v?'Gleichstand':q===BOMB&&v>0?'Entschärft':colors[v>0?s:1-s]+' gewinnt';
  const sub=!v?'Beide scheiden aus':coord(m.a)+' – '+coord(m.b);
  fx.innerHTML=`<div class="fight">${unit(r,s,v<=0)}<div><h3>${result}</h3><p>${sub}</p></div>${unit(q,1-s,v>=0)}</div>`;
}
async function move(a,b){
  if(busy||g.phase!=='play'||g.cover||dialog.open||g.board[a]?.s!==g.turn||!targets(g,a).includes(b))return;
  if(net){if(human())send('move',{a,b,ply:g.moves.length});return}
  busy=true;cpuDue=0;deselect();drawBoard();
  const el=cells[idx(a)],p=g.board[a],q=g.board[b],dest=cells[idx(b)];
  const mover=ghost(p,a,!!q||visible(p));
  el.classList.add('drag');
  const dx=idx(b)%10-idx(a)%10,dy=Math.floor(idx(b)/10)-Math.floor(idx(a)/10);
  if(q){dest.innerHTML=piece(q,true);dest._drawn=null}
  if(!reduced.matches&&mover.animate){
    const shift=`translate(${dx*100}%,${dy*100}%)`;
    await mover.animate([{transform:'scale(1.05)'},{transform:shift+' scale(1.04)'}],{duration:Math.min(510,220+(Math.abs(dx)+Math.abs(dy))*45),easing:'cubic-bezier(.27,.65,.31,1)',fill:'forwards'}).finished.catch(()=>{});
  }
  const m=step(g,a,b);mover.remove();save();
  if(!m){busy=false;draw();return}
  chime(q?'fight':'drop');
  $('#live').textContent=`${colors[m.s]}, ${coord(a)} nach ${coord(b)}. ${moveTitle(m)}.`;
  if(g.mode==='pair'&&g.phase==='play'){
    el.innerHTML='';el._drawn=null;el.classList.remove('drag');
    dest.innerHTML=piece(g.board[b],true);dest._drawn=null;
  }else{drawBoard();players();control();$('#ledger').innerHTML=ledgerHTML()}
  if(q){faceOff(m);await wait(1540);fx.replaceChildren()}
  else if(g.mode==='pair')await wait(280);
  busy=false;draw();
  if(g.phase==='over')notifyEnd();
}
function swapPieces(a,b){
  if(!human()||!swap(g,a,b))return;
  deselect();chime('drop');draw();
  if(!reduced.matches)for(const pos of [a,b])cells[idx(pos)].querySelector('.piece')?.animate?.([{transform:'scale(.72)',opacity:.55},{transform:'scale(1)',opacity:1}],{duration:220});
}
function clickCell(i){
  if(busy||g.cover||dialog.open||lake(i))return;
  const p=g.board[i];
  if(g.phase==='over'){if(p)detail(p.r);return}
  if(!human())return;
  if(i===selected){select(-1);return}
  if(g.phase==='setup'){
    if(p?.s!==g.turn){if(p)toast('Du kannst nur deine eigenen Figuren tauschen.');else select(-1);return}
    if(selected<0)select(i);else swapPieces(selected,i);
  }else if(legal.includes(i)){
    move(selected,i);
  }else if(p?.s===g.turn){
    select(i);
    if(!mobile(p.r))toast(names[p.r]+' bleibt auf ihrem Feld.');
    else if(!legal.length)toast('Diese Figur hat gerade keinen möglichen Zug.');
  }else if(selected>=0){
    if(p)toast('Dieses Feld ist außer Reichweite.');else select(-1);
  }else if(p)toast(visible(p)?desc(p.r):'Der Rang ist noch verdeckt.');
}
function endDrag(){
  if(!drag)return;
  drag.node?.remove();
  cells[idx(drag.from)]?.classList.remove('drag');
  grid.querySelector('.drop')?.classList.remove('drop');
  if(grid.hasPointerCapture?.(drag.id))grid.releasePointerCapture(drag.id);
  drag=null;
}
function cellAt(e){return document.elementFromPoint(e.clientX,e.clientY)?.closest('#grid .cell')}
grid.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.isPrimary||busy||drag||g.cover||!human()&&g.phase!=='over')return;
  const cell=e.target.closest('.cell');if(!cell||cell.disabled)return;
  const i=+cell.dataset.pos;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,from:i,can:g.phase!=='over'&&g.board[i]?.s===g.turn&&(g.phase==='setup'||mobile(g.board[i].r))};
  grid.setPointerCapture(e.pointerId);
  audioOn();beginMusic(audio);e.preventDefault();
});
grid.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId||!drag.can)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.node){
    if(Math.hypot(dx,dy)<7)return;
    const i=drag.from;
    select(i);drag.node=ghost(g.board[i],i,true);cells[idx(i)].classList.add('drag');
  }
  drag.node.style.transform=`translate(${dx}px,${dy}px) scale(1.09)`;
  const cell=cellAt(e),i=cell?+cell.dataset.pos:-1;
  grid.querySelector('.drop')?.classList.remove('drop');
  if(legal.includes(i)||g.phase==='setup'&&g.board[i]?.s===g.turn)cell?.classList.add('drop');
});
grid.addEventListener('pointerup',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const {node,from}=drag,cell=cellAt(e),to=cell?+cell.dataset.pos:-1;
  endDrag();
  if(node&&to>=0&&to!==from){
    if(g.phase==='setup'&&g.board[to]?.s===g.turn)swapPieces(from,to);
    else if(g.phase==='play'&&legal.includes(to))move(from,to);
    else toast('Wähle ein gültiges Zielfeld.');
  }else if(!node&&from===to)clickCell(from);
});
grid.addEventListener('pointercancel',endDrag);
grid.addEventListener('lostpointercapture',endDrag);
grid.addEventListener('click',e=>{
  const c=e.target.closest('.cell');if(c&&e.detail===0){audioOn();beginMusic(audio);clickCell(+c.dataset.pos)}
});
grid.addEventListener('keydown',e=>{
  const cell=e.target.closest('.cell');if(!cell)return;
  if(e.key==='Escape'){select(-1);return}
  const d={ArrowLeft:-1,ArrowRight:1,ArrowDown:10,ArrowUp:-10}[e.key];if(!d)return;
  e.preventDefault();const n=cells.indexOf(cell);let k=n+d;
  while(k>=0&&k<100&&cells[k].disabled)k+=d;
  if(k<0||k>=100||Math.abs(d)===1&&Math.floor(k/10)!==Math.floor(n/10))return;
  cell.tabIndex=-1;cells[k].tabIndex=0;cells[k].focus();
});
function tick(){
  const now=performance.now(),dt=now-stamp;stamp=now;
  if(net){onlineTick(now);return}
  if(g.phase!=='play'||busy||g.cover||dialog.open||document.hidden||connecting)return;
  if(!human()&&now>=cpuDue){
    const m=choose(g);
    if(m)move(m.a,m.b);
    else{finish(g,1-g.turn,'stuck');draw();notifyEnd()}
    return;
  }
  if(!g.clock)return;
  const last=Math.ceil(g.left/1000);
  g.left=Math.max(0,g.left-dt);
  if(last!==Math.ceil(g.left/1000)){clocks();save();if(g.left<=5000&&g.left>0&&human())chime('timeout')}
  if(g.left<=0){endDrag();finish(g,1-g.turn,'time');deselect();draw();notifyEnd()}
}
setInterval(tick,100);
document.addEventListener('visibilitychange',()=>{
  endDrag();stamp=performance.now();save();
  if(net){if(!document.hidden)net.next=0;return}
  if(!document.hidden&&!human())cpuDue=performance.now()+800;
});
window.addEventListener('pagehide',save);
function openDialog(kind,heading,content){
  if(originalMusic&&mode==='settings'&&kind!=='settings'){setMusic(originalMusic.enabled,originalMusic.volume);originalMusic=null;soundButton()}
  endDrag();mode=kind;
  dialog.innerHTML=`<div class="modal-head"><h2 id="modalTitle">${heading}</h2>${tiny('close','Schließen','close')}</div>${content}`;
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;dialog.querySelector('button')?.focus({preventScroll:true});
}
function closeDialog(){
  if(queue){stopSearch();return}
  if(connecting&&mode==='connecting'&&!net)return;
  if(originalMusic){setMusic(originalMusic.enabled,originalMusic.volume);originalMusic=null;soundButton()}
  if(!net&&following()&&!connecting)history.replaceState(null,'',home);
  mode='';origin='';dialog.close();stamp=performance.now();
  if(!net&&!human())cpuDue=stamp+850;
}
dialog.addEventListener('cancel',e=>{e.preventDefault();closeDialog()});
dialog.addEventListener('click',e=>{
  if(e.target!==dialog)return;
  const r=dialog.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog();
});
function rules(){
  openDialog('rules','Spielregeln',`<p><strong>Dein Ziel ist die gegnerische Fahne.</strong> Du gewinnst auch, wenn die andere Seite keinen erlaubten Zug mehr hat.</p>
    <h3>Aufstellung</h3><p>Jede Seite hat 40 Figuren in den vier eigenen Reihen. Zum Tauschen wählst du zwei Figuren nacheinander aus oder ziehst eine auf die andere. Rot beginnt.</p>
    <h3>Ziehen und aufdecken</h3><ul>
      <li>Ziehe eine Figur um ein Feld waagrecht oder senkrecht. Die Seen und eigene Figuren versperren den Weg. Punkte zeigen freie Ziele, goldene Rahmen mögliche Angriffe.</li>
      <li>Ein <strong>Aufklärer (2)</strong> kann beliebig weit geradeaus ziehen und angreifen, solange der Weg frei ist. Ein weiter Zug deckt ihn auf.</li>
      <li>Fahnen und Bomben bleiben stehen. Diesen Figuren sind keine Rangzahlen zugeordnet.</li>
      <li>Dieselbe Figur darf in höchstens drei aufeinanderfolgenden eigenen Zügen zwischen denselben zwei Feldern pendeln.</li></ul>
    <h3>Begegnungen</h3><p>Ziehst du auf eine gegnerische Figur, werden beide Ränge sichtbar. Der höhere Rang bleibt auf dem Feld, bei Gleichstand scheiden beide aus. Einmal aufgedeckte Figuren bleiben erkennbar.</p>
    <ul><li>Der <strong>Spion (1)</strong> besiegt den <strong>Feldmarschall (10)</strong>, wenn er selbst angreift.</li>
      <li>Nur der <strong>Mineur (3)</strong> kann eine Bombe entschärfen. Bei jedem anderen Angriff bleibt die Bombe liegen und der Angreifer scheidet aus.</li></ul>
    <h3>Zeit und Spielende</h3><p>Die Uhr startet mit jedem Zug neu. Bei Zeitablauf gewinnt die Gegenseite. Gegen den Computer und vor Ort kannst du die Uhr in den Einstellungen ausschalten. Nach 120 Zügen in Folge ohne Begegnung endet das Spiel unentschieden.</p>
    <h3>PvP und Rangliste</h3><p>„PvP“ sucht einen zufälligen Gegner. Ihr habt zwei Minuten für die Aufstellung und danach 60 Sekunden pro Zug. Erst wenn ihr beide „Bereit“ gewählt habt, zählt das Spiel. Ein Sieg bringt drei Punkte, ein Remis einen Punkt. Wer aufgibt oder die Zugzeit überschreitet, verliert.</p>
    <h3>Privates Duell</h3><p>Erstelle ein Duell und teile den Einladungslink mit einer Person. Sobald ihr beide „Bereit“ gewählt habt, beginnt Rot. Wenn ihr mit Uhr spielt, läuft diese auch bei geöffneten Menüs und bei einem Tabwechsel weiter. Im Duell bleiben fremde Ränge verdeckt.</p>
    <p>Unter „Neue Partie“ kannst du auch zu zweit an diesem Gerät spielen. Bei jedem Seitenwechsel erscheint ein Sichtschutz.</p>
    ${btn('roster','Figuren ansehen','people').replace('class="btn','class="btn more')}`);
}
function roster(){
  openDialog('roster','Ränge und Bestand',`<div class="ledger-inner">${ledgerHTML()}</div><p class="note">Wähle eine Figur für ihre besonderen Fähigkeiten. Die Spalten zeigen die übrigen Figuren je Team.</p>`);
}
function detail(r){
  origin=mode;
  openDialog('detail',names[r],`<div class="focus-piece"><img alt="" src="${pic(r)}"></div><h3>${num(r)?'Rang '+r:'Unbeweglich'} · ${quantities[r]} pro Seite</h3><p>${textFor[r]}</p>
    <div class="clear"></div><p class="note">Im Spiel sind noch ${remaining(g,0)[r]} von Rot und ${remaining(g,1)[r]} von Blau.</p>
    <div class="dialog-bar">${btn(origin==='roster'?'roster':'close',origin==='roster'?'Zur Übersicht':'Schließen')}</div>`);
}
function historyDialog(){
  openDialog('history','Zugverlauf',g.moves.length?`<ol class="history">${g.moves.map((m,i)=>`<li><span>${i+1}.</span>${m.known||m.s===me()||g.open||g.phase==='over'?small(m.rank):icon('unknown')}${moveSummary(m)}</li>`).reverse().join('')}</ol>`:'<p>Es wurde noch keine Figur gezogen.</p>');
}
function settingCheck(id,label,hint,checked){
  return `<label class="form-item"><span>${label}<small>${hint}</small></span><input id="${id}" type="checkbox" role="switch"${checked?' checked':''}></label>`;
}
function settings(isNew){
  if(net&&isNew){exitPrompt();return}
  const pair=g.mode==='pair';
  if(!isNew)originalMusic={...music};
  openDialog(isNew?'new':'settings',isNew?'Neue Partie':'Einstellungen',`
    ${isNew?`<div class="launch-online">${btn('search','PvP · Zufälliger Gegner','world',true)}${btn('online','Freunde einladen','link')}${btn('ladder','Rangliste','cup')}${Duel.recent()?btn('resume','Duell fortsetzen','play'):''}</div>`:''}
    ${net?`<p class="note">Du spielst ${colors[me()]}. Zugzeit und Sichtbarkeit sind für beide Seiten festgelegt.</p>`:`
    ${isNew?`<label class="form-item">Spielmodus<select id="chooseMode">${options([['bot','Gegen Computer'],['pair','Zu zweit vor Ort']],g.mode)}</select></label>
    <p class="note" id="pairInfo"${pair?'':' hidden'}>Spielt abwechselnd auf demselben Gerät. Ein Sichtschutz verbirgt das Brett beim Wechsel.</p>`:''}
    <label class="form-item" id="levelItem"${pair?' hidden':''}>Spielstärke<select id="setLevel">${difficulty()}</select></label>
    <label class="form-item">Zeit pro Zug<select id="setClock">${options([[0,'Ohne Limit'],[30,'30 Sekunden'],[60,'60 Sekunden'],[120,'2 Minuten']],g.clock)}</select></label>
    ${settingCheck('setOpen','Offene Ränge','Zeigt zum Üben alle gegnerischen Figuren ab Spielbeginn.',g.open)}`}
    ${!isNew?musicFields():''}
    ${!isNew?settingCheck('setSound','Spielton','Kurze Töne bei Zügen und Begegnungen.',sound):''}
    ${isNew&&g.phase==='play'?'<p class="note">Mit der neuen Partie endet dein laufendes Spiel.</p>':''}
    ${!isNew&&!net?'<p class="note">Deine Partie wird in diesem Browser gespeichert. Den Spielmodus wählst du unter „Neue Partie“.</p>':''}
    <div class="dialog-bar">${btn('close','Abbrechen')}${btn('apply',isNew?'Neu aufstellen':'Übernehmen','',true)}</div>`);
}
function apply(){
  if($('#setSound')){
    sound=$('#setSound').checked;try{localStorage.setItem('bannerwacht-fx',JSON.stringify(sound))}catch{}
    originalMusic=null;setMusic($('#setMusic').checked,+$('#volume').value,true);audioOn();beginMusic(audio);
    if(net){closeDialog();soundButton();chime('pick');return}
  }
  const cfg={mode:$('#chooseMode')?.value||g.mode,level:+$('#setLevel').value,clock:+$('#setClock').value,open:$('#setOpen').checked};

  if(mode==='new'){
    g=fresh(cfg);cpuDue=0;fx.replaceChildren();
  }else{
    if(cfg.clock!==g.clock)g.left=cfg.clock*1000;
    Object.assign(g,cfg);
  }
  audioOn();closeDialog();deselect();draw();chime('pick');
}
function action(a){
  if(busy||connecting)return;
  if(['start','shuffle','join','create','resume','uncover','hint','readyOnline','search'].includes(a))beginMusic(audio);
  if(onlineAction(a))return;
  switch(a){
   case 'close':closeDialog();break;
   case 'new':settings(true);break;
   case 'apply':apply();break;
   case 'settings':settings(false);break;
   case 'rules':rules();break;
   case 'roster':roster();break;
   case 'history':historyDialog();break;
   case 'pause':openDialog('pause','Spiel pausiert',`<p>Zug ${g.moves.length+1} · ${colors[g.turn]} ist am Zug. Die Zeit steht still.</p><div class="dialog-bar">${btn('close','Weiterspielen','play',true)}</div>`);break;
   case 'music':setMusic(!(music.enabled&&music.volume>0),music.volume||25,true);audioOn();beginMusic(audio);soundButton();break;
   case 'sound':sound=!sound;try{localStorage.setItem('bannerwacht-fx',JSON.stringify(sound))}catch{}audioOn();soundButton();save();chime('pick');break;
   case 'shuffle':if(g.phase==='setup'){deploy(g,g.turn);deselect();draw();chime('drop');if(!reduced.matches)grid.querySelectorAll('.piece:not(.hidden)').forEach((el,i)=>el.animate?.([{transform:'scale(.64) rotate(-5deg)'},{transform:'scale(1)'}],{duration:195,delay:(i%10)*14}))}break;
   case 'start':
    if(g.phase!=='setup')break;
    if(!g.board.some((p,i)=>p?.s===g.turn&&targets(g,i).length)){toast('Lass mindestens einer Figur einen freien Weg.');return}
    ready(g);deselect();draw();chime('go');
    if(g.phase==='over')notifyEnd();
    break;
   case 'uncover':
    g.cover=false;deselect();draw();chime('pick');break;
   case 'hint':{
    if(!human()||g.phase!=='play')break;
    const hint=choose(g,2,Math.random,g.open);if(!hint)break;
    deselect();tip=hint;selected=hint.a;legal=targets(g,selected);chime('hint');drawBoard();control();break;
   }
  }
}
document.addEventListener('click',e=>{
  audioOn();
  const button=e.target.closest('button');
  if(!button||button.disabled||busy)return;
  if(button.dataset.act)action(button.dataset.act);
  else if(button.dataset.r!==undefined)detail(+button.dataset.r);
});
document.addEventListener('change',e=>{
  if(e.target.id==='quickLevel'){g.level=+e.target.value;save()}
  if(e.target.id==='chooseMode'){
    const pair=e.target.value==='pair';$('#levelItem').hidden=pair;$('#pairInfo').hidden=!pair;
  }
});
document.addEventListener('keydown',e=>{
  audioOn();
  if(dialog.open||g.cover||busy||e.repeat)return;
  if(e.key==='Escape'){endDrag();select(-1)}
  if(!net&&e.key.toLowerCase()==='p'&&g.phase==='play'&&!e.ctrlKey&&!e.metaKey&&e.target.tagName!=='SELECT')action('pause');
});
function musicFields(){
  return settingCheck('setMusic','Spielmusik','„Am Zwillingssee“ in Endlosschleife.',music.enabled)+`<label class="mix"><span>Lautstärke</span><input id="volume" type="range" min="0" max="100" step="5" aria-label="Musiklautstärke" value="${music.volume}"><output id="musicValue">${music.volume} %</output></label>`;
}
dialog.addEventListener('input',e=>{
  if(!['volume','setMusic'].includes(e.target.id))return;
  const slider=$('#volume'),toggle=$('#setMusic');
  if(e.target===slider)toggle.checked=+slider.value>0;
  else if(toggle.checked&&!+slider.value)slider.value=25;
  $('#musicValue').textContent=slider.value+' %';
  setMusic(toggle.checked,+slider.value);
  audioOn();beginMusic(audio);soundButton();
});

// Online match UI. Local and online games have independent saves.
const clockName=t=>t?t===120?'2 Minuten':t+' Sekunden':'Ohne Limit';
function armyFor(s){const from=s===0?60:0;return g.board.slice(from,from+40).map(p=>p.r)}
function updateHeader(){
  const item=(el,name,type)=>{
    el.setAttribute('aria-label',name);el.title=name;
    el.innerHTML=`<span>${icon(type)}</span><span>${name}</span>`;
  };
  item($('.new'),net?'Verlassen':'Neue Partie',net?'close':'new');
  $('#random').hidden=!!net;
  item($('#pvp'),net?(!net.joined?'Einladung':'Duellinfo'):'Einladen',!net||!net.joined?'link':'world');
}
function canRepeat(){
  return net&&!net.duo&&g.phase==='over'&&net.joined&&!['left','resign'].includes(g.result?.why);
}
function onlineControl(){
  const own=net.side,rival=1-own,p=g.board[selected],last=g.moves.at(-1),kind=net.duo?'PvP':'Online';
  const commands=(html)=>`<div class="command-buttons">${html}</div>`;
  const kicker=label=>`<div class="rule">${label}</div>`;
  if(g.phase==='setup'){
    const locked=net.ready[own],opponent=colors[rival];
    const heading=locked?'Du bist bereit':'Aufstellung';
    let line=net.joined?(net.ready[rival]?opponent+' ist bereit.':opponent+' stellt noch auf.'):'Warte auf den Beitritt von Blau.';
    if(!locked&&p)line=`<strong>${desc(p.r)}</strong><br>Wähle die zweite Figur.`;
    else if(!locked&&net.joined)line+=net.duo?' Bestätige, bevor die Zeit abläuft.':' Bestätige deine Aufstellung.';
    const invite=net.joined?'':btn('online','Einladungslink','link').replace('class="btn','class="btn invite-wide');
    const actions=locked?btn('info','Duellinfo','world'):btn('shuffle','Neu mischen','shuffle')+btn('readyOnline','Bereit','check',true);
    command.innerHTML=kicker(kind+' · '+colors[own])+`<h2>${heading}</h2><p class="desc">${line}</p>`+invite+commands(actions);
  }else if(g.phase==='play'){
    const go=g.turn===own;
    let hint=!go?'Warte auf den Zug von '+colors[rival]+'.':p?
      `<strong>${desc(p.r)}</strong><br>${!mobile(p.r)?'Diese Figur bleibt stehen.':!legal.length?'Kein freier Weg.':legal.length===1?'Ein mögliches Ziel.':legal.length+' mögliche Ziele.'}`:
      'Wähle eine Figur und ein markiertes Ziel.';
    if(g.quiet>=100&&!p)hint=`Noch ${120-g.quiet} Züge ohne Begegnung bis zum Remis.`;
    command.innerHTML=kicker(kind+' · Zug '+(g.moves.length+1))+`<h2>${go?'Du bist am Zug':colors[rival]+' ist am Zug'}</h2><p class="desc">${hint}</p>
      <div class="last">${last?((last.rank!==null?small(last.rank):icon('unknown'))+moveSummary(last)):icon('flag')+'<div><strong>Dein Ziel</strong><small>Erobere die gegnerische Fahne.</small></div>'}</div>
      <div class="play-actions">${btn('history','Zugverlauf','log')}${tiny('info','Duellinfo','world')}</div>`;
  }else{
    const [heading,line]=ending(),rematch=canRepeat(),asked=net.repeat[own];
    const note=rematch&&(asked?'Revanche angefragt.':net.repeat[rival]?'Revanche angeboten!':'');
    command.innerHTML=ornament+`<h2>${heading}</h2><p class="desc">${note||line}</p>${scoreLine()}`+commands(
      btn('history','Zugverlauf','log')+(rematch&&!asked?btn('again',note?'Annehmen':'Revanche','play',true):btn('return','Zum Hauptspiel','',true))
    );
  }
  if(net.pending)command.querySelectorAll('button').forEach(el=>el.disabled=true);
}
const avatarPair=`<div class="rivals" aria-hidden="true"><img src="${pic(10)}" alt=""><img src="assets/flags.svg" alt=""><img src="${pic(8)}" alt=""></div>`;
function lobby(){
  if(net)return net.joined?duelInfo():invitation();
  const recent=Duel.recent();
  openDialog('lobby','Freunde einladen',avatarPair+`<p>Spiele auf zwei Geräten. Du übernimmst <strong class="redText">Rot</strong>. Wer deiner Einladung folgt, spielt <strong class="blueText">Blau</strong>.</p>
    <label class="form-item">Zeit pro Zug<select id="duelClock">${options([0,30,60,120].map(v=>[v,clockName(v)]),0)}</select></label>
    <p class="note">Ihr stellt gleichzeitig auf. Sobald ihr beide bereit seid, beginnt Rot. Diese Partie zählt nicht für die Rangliste.</p>
    <div class="duel-actions">${btn('create','Einladungslink erstellen','link',true)}${recent?btn('resume','Letztes Duell fortsetzen','play'):''}</div>`);
}
function invitation(){
  openDialog('invite','Spieler einladen',avatarPair+`<p>Schick diesen Link an eine Person. Sobald sie beitritt, ist ihr Platz fest vergeben.</p>
    <label for="inviteURL" class="url-caption">Dein Einladungslink</label>
    <input id="inviteURL" type="text" readonly autocomplete="off" spellcheck="false">
    <div class="duel-actions">${btn('copy','Link kopieren','copy',true)}${navigator.share?btn('share','Einladung teilen','link'):''}${btn('close','Zur Aufstellung')}</div>
    <p class="note">Zeit pro Zug · ${clockName(g.clock)}. Nach 24 Stunden ohne Spielaktion verfällt der Raum.</p>`);
  const url=$('#inviteURL');url.value=net.share;url.onclick=()=>url.select();
}
async function copyInvite(){
  const v=$('#inviteURL');if(!v)return;
  const mark=$('[data-act="copy"]');
  try{await navigator.clipboard.writeText(v.value)}
  catch{
    v.select();v.setSelectionRange(0,v.value.length);
    let ok=false;try{ok=document.execCommand('copy')}catch{}
    if(!ok){mark.textContent='Link markiert · bitte kopieren';return}
  }
  mark.innerHTML=icon('check')+'Link kopiert';
  setTimeout(()=>{if(mark.isConnected)mark.innerHTML=icon('copy')+'Link kopieren'},2600);
}
function duelInfo(){
  if(net.duo){
    const labels=net.duo.map((name,i)=>`<span class="${team(i)}Text">${colors[i]} · ${safeName(name)}${i===net.side?' (du)':''}</span>`);
    openDialog('duel-info','PvP-Duell',avatarPair+`<p><b>${labels.join('<br>')}</b></p>
      <p>Ihr habt zwei Minuten für die Aufstellung und danach eine Minute pro Zug. Die Zeit läuft auch im Hintergrund weiter.</p>
      <p class="note">Eine gewertete Partie beginnt, wenn ihr beide bereit seid. Bei einer Unterbrechung findest du dein laufendes Duell über „PvP“ im selben Browser wieder.</p>
      <div class="duel-actions">${btn('close','Zum Spiel','play',true)}${btn('ladder','Rangliste','cup')}${btn('new',g.phase==='play'?'Aufgeben':'Duell verlassen')}</div>`);
    return;
  }
  openDialog('duel-info','Dein Online-Duell',avatarPair+`<p><strong>${colors[net.side]}</strong> ist deine Seite. ${net.joined?'Beide Plätze sind belegt.':'Der zweite Platz ist noch frei.'}</p>
  <p>Zeit pro Zug · ${clockName(g.clock)}${g.clock?'. Die Zeit läuft auch bei geöffneten Menüs und im Hintergrund weiter.':'.'}</p>
  <p class="note">Öffne diese Partie bei einer Unterbrechung im selben Browser wieder. Der Raum verfällt nach 24 Stunden ohne Spielaktion.</p>
  <div class="duel-actions">${!net.joined?btn('online','Einladungslink','link',true):''}${btn('close','Zum Spiel')}${btn('new',g.phase==='play'?'Aufgeben':'Duell verlassen')}</div>`);
}
function exitPrompt(){
  if(g.phase==='over'){returnLocal();return}
  const playing=g.phase==='play';
  openDialog('exit',playing?'Partie aufgeben?':'Duell verlassen?',`<p>${playing?'Damit gewinnt die andere Seite.':net.joined?'Das Duell endet für beide Seiten.':'Dein Einladungslink wird ungültig.'}</p>
    <div class="dialog-bar">${btn('close','Zurück')}${btn('leave',playing?'Aufgeben':'Verlassen','',true)}</div>`);
}
function returnLocal(){
  endDrag();net?.forget();net=null;g=localGame;busy=false;cpuDue=0;fx.replaceChildren();$('#network').hidden=true;
  history.replaceState(null,'',home);closeDialog();deselect();draw();
}
function presentLink(){
  const page=location.hash;
  if(['#online','#pvp','#rangliste'].includes(page)){
    history.replaceState(null,'',home);
    if(page==='#online')lobby();
    else if(page==='#rangliste')showLadder();
    else pvpInfo();
    return;
  }
  const info=parseLink();if(!info)return;
  if(info.type==='invalid'){openDialog('bad','Link unvollständig','<p>Lass dir den vollständigen Einladungslink schicken.</p>'+btn('close','Zum Spiel'));return}
  const seat=new Duel(info.id,info.type==='join'?1:info.side,info.invite);
  if(seat.seated){connect(seat,'sync');return}
  if(info.type==='resume'){
    openDialog('bad','Persönlicher Spielzugang','<p>Öffne diese Partie in dem Browser, in dem du beigetreten bist. Für ein neues Duell brauchst du den Einladungslink.</p>'+btn('close','Zum Spiel'));return;
  }
  openDialog('join','Einladung zum Duell',avatarPair+`<p>Deine Seite ist <strong class="blueText">Blau</strong>. Nimm die Einladung an und stelle deine Figuren auf. Erst wenn ihr beide bereit seid, beginnt Rot.</p><div class="duel-actions">${btn('join','Als Blau beitreten','play',true)}${btn('close','Zurück')}</div>`);
}
function networkNote(s=''){
  $('#network').hidden=!s;$('#network').textContent=s;
}
async function connect(seat,op,clock=0){
  if(connecting||net)return;
  connecting=true;seat.save();
  openDialog('connecting','Online-Duell',avatarPair+'<p class="connecting" role="status">Die Partie wird geladen …</p>');
  dialog.querySelector('button').disabled=true;
  try{
    const data=await seat.request(op,{clock});
    localGame=g;net=seat;seat.seated=true;cpuDue=0;
    history.replaceState(null,'',seat.link);
    closeDialog();await acceptState(data,true);
    if(!seat.save())toast('Lass diesen Tab offen. Dein Browser speichert den Zugang nicht.');
    if(op==='create'&&!net.joined)invitation();
    if(net?.duo&&g.phase==='setup'){chime('hint');toast('Gegner gefunden · Du spielst '+colors[me()]+'.')}
  }catch(e){
    if(net===seat){net=null;g=localGame;history.replaceState(null,'',home);draw()}
    const retry=['retry','network'].includes(e.code);
    if(!retry)seat.forget();
    openDialog('failed','Duell nicht verfügbar',`<p>${e.code?e.message:'Die Verbindung konnte nicht hergestellt werden.'}</p><div class="dialog-bar">${btn('close','Zurück')}${retry?btn('retry','Erneut versuchen','',true):btn('online','Neues Duell','world',true)}</div>`);
    if(retry)$('[data-act="retry"]').onclick=()=>connect(seat,op,clock);
  }finally{connecting=false}
}
function onlineAction(a){
  switch(a){
   case 'search':startSearch();return true;
   case 'ladder':showLadder();return true;
   case 'stopSearch':stopSearch();return true;
   case 'online':lobby();return true;
   case 'create':connect(new Duel(),'create',+$('#duelClock').value);return true;
   case 'join':{const link=parseLink();if(link?.type==='join')connect(new Duel(link.id,1,link.invite),'join');return true}
   case 'resume':{const recent=Duel.recent();if(recent){history.replaceState(null,'',home+recent);presentLink()}return true}
   case 'copy':copyInvite();return true;
   case 'share':navigator.share?.({title:'Bannerwacht',text:'Spielst du eine Runde Bannerwacht mit mir?',url:net.share}).catch(e=>{if(e.name!=='AbortError')copyInvite()});return true;
   case 'info':duelInfo();return true;
   case 'return':returnLocal();return true;
   case 'leave':send('leave');return true;
   case 'again':if(canRepeat()){closeDialog();send('again')}return true;
   case 'readyOnline':
    if(net&&!net.ready[me()]&&g.phase==='setup'){
      if(!g.board.some((p,i)=>p?.s===me()&&targets(g,i).length)){toast('Lass mindestens einer Figur einen freien Weg.');return true}
      send('ready',{army:armyFor(me())});
    }
    return true;
   case 'shuffle':return !!net&&!human();
   case 'pause':case 'hint':case 'start':return !!net;
  }
  return false;
}

async function showServerMove(m){
  const el=cells[idx(m.a)],p=g.board[m.a],q=g.board[m.b],dest=cells[idx(m.b)];
  if(!p)return;
  const mover=ghost({...p,r:m.rank},m.a,m.rank!==null);
  el.classList.add('drag');
  if(q&&m.other!==null){dest.innerHTML=piece({...q,r:m.other},true);dest._drawn=null}
  const dx=idx(m.b)%10-idx(m.a)%10,dy=Math.floor(idx(m.b)/10)-Math.floor(idx(m.a)/10);
  if(!reduced.matches&&mover.animate){
    await mover.animate([{transform:'scale(1.05)'},{transform:`translate(${dx*100}%,${dy*100}%)`}],{duration:280,easing:'ease-in-out',fill:'forwards'}).finished.catch(()=>{});
  }
  mover.remove();
  chime(m.outcome===null?'drop':'fight');
  $('#live').textContent=`${colors[m.s]}, ${coord(m.a)} nach ${coord(m.b)}. ${moveTitle(m)}.`;
}
async function acceptState(data,initial=false){
  const t=net;if(!t||data.revision<t.revision)return;
  t.retry=0;networkNote();t.deadline=performance.now()+data.left;
  if(data.same||data.revision===t.revision)return;
  const start=!initial&&g.phase==='setup'&&data.game.phase==='play';
  const reset=!initial&&data.round>t.round;
  const joined=!initial&&!t.joined&&data.joined;
  const end=!initial&&g.phase!=='over'&&data.game.phase==='over';
  const single=!initial&&!reset&&data.game.moves.length===g.moves.length+1;
  const last=single?data.game.moves.at(-1):null;
  busy=true;endDrag();deselect();
  if(last&&!document.hidden)await showServerMove(last);
  const oldRepeat=t.repeat[1-t.side];
  for(const name of ['joined','revision','round','ready','repeat','duo'])t[name]=data[name];
  g=data.game;t.finished=g.phase==='over';t.pending=false;
  if(g.phase==='setup'&&!t.ready[t.side]&&t.draftRound===t.round&&t.draft?.length===40){
    const from=t.side?0:60;
    if(t.draft.every(r=>Number.isInteger(r)&&r>=0&&r<=11))t.draft.forEach((r,k)=>g.board[from+k].r=r);
  }
  if((mode==='invite'&&joined)||reset||start||end)closeDialog();
  if(joined){chime('hint');toast('Blau ist beigetreten.')}
  if(start||reset){chime('go');toast(reset?'Revanche · Stellt eure Figuren auf.':'Die Partie beginnt. Rot ist am Zug.')}
  if(!oldRepeat&&t.repeat[1-t.side]){
    if(mode==='end')closeDialog();toast('Die andere Seite möchte eine Revanche.');
  }
  busy=false;draw();
  if(last&&last.outcome!==null&&!document.hidden){
    busy=true;faceOff(last);await wait(1280);fx.replaceChildren();busy=false;
  }
  if(end)notifyEnd();
  t.next=performance.now()+900;
}
function failedNetwork(t,e,active=false){
  if(t!==net)return;
  if(e.code==='expired'||e.code==='denied'){
    returnLocal();openDialog('bad','Duell beendet',`<p>${e.message}</p>${btn('close','Zum Spiel')}`);return;
  }
  if(e.code==='network'||e.code==='retry'||!e.code){
    t.retry=Math.min(5,t.retry+1);
    networkNote('Verbindung unterbrochen · Neuer Versuch läuft …');
    t.next=performance.now()+Math.min(8000,t.retry*1500);
    if(active)toast('Zustand wird abgeglichen. Prüfe deinen Zug.');
  }else{
    t.next=0;if(active)toast(e.message);
  }
}
async function send(op,args={}){
  const t=net;if(!t||t.pending||busy)return;
  t.pending=true;deselect();drawBoard();control();
  if(op==='leave')closeDialog();
  const slow=setTimeout(()=>{if(net===t&&t.pending)networkNote('Aktion wird übermittelt …')},900);
  try{
    const data=await t.request(op,args);if(t!==net)return;
    clearTimeout(slow);
    if(op==='leave'){
      if(t.duo&&data.game?.result&&data.game.result.why!=='left'){await acceptState(data);return}
      returnLocal();toast('Du hast das Duell verlassen.');return;
    }
    await acceptState(data);
  }catch(e){if(t===net)failedNetwork(t,e,true)}
  finally{
    clearTimeout(slow);t.pending=false;
    if(t===net&&!busy){if(!t.retry)networkNote();drawBoard();control()}
  }
}
async function poll(t){
  t.polling=true;
  const revision=t.revision;
  t.next=performance.now()+(g.phase==='play'?(g.turn===t.side?3500:1400):g.phase==='setup'?2100:4200);
  try{
    const data=await t.request('sync');
    if(t!==net||t.pending||busy||t.revision!==revision)return;
    await acceptState(data);
  }catch(e){if(!t.pending&&revision===t.revision)failedNetwork(t,e)}
  finally{t.polling=false}
}
function onlineTick(now){
  const t=net;
  if(document.hidden||!t)return;
  if((g.phase==='play'||(t.duo&&g.phase==='setup'))&&g.clock){
    const last=Math.ceil(g.left/1000);g.left=Math.max(0,t.deadline-now);
    if(last!==Math.ceil(g.left/1000)){
      clocks();
      if(g.left>0&&g.left<=5000&&human())chime('timeout');
      if(!g.left)t.next=0;
    }
  }
  if(g.phase==='over'&&!canRepeat())return;
  if(!t.polling&&!t.pending&&!busy&&now>=t.next)poll(t);
}
document.addEventListener('visibilitychange',()=>{
  if(net&&!document.hidden&&!net.pending&&!net.polling&&!busy)poll(net);
});
window.addEventListener('hashchange',()=>location.reload());
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
draw();presentLink();

// A search never replaces a local match. The server chooses between active
// profiles and only assigns a seat after two different people are available.
function scoreLine(){
  if(!net?.duo||!g.result)return '';
  const scored=!['left','setup'].includes(g.result.why);
  const pts=g.result.winner===null?1:g.result.winner===me()?3:0;
  return `<p class="round-score">${icon('cup')}${!scored?'Ohne Wertung':pts===1?'+1 Punkt':pts===3?'+3 Punkte':'0 Punkte'}</p>`;
}
function pvpInfo(){
  openDialog('pvp-start','PvP · Zufallsduell',avatarPair+`<p>Finde einen anderen Spieler, der gerade nach einem Duell sucht. Die Farbe wird zugelost.</p>
    <p class="note">2 Minuten für die Aufstellung · 60 Sekunden pro Zug. Dein Waldname und deine Punkte erscheinen nach der ersten gewerteten Partie in der Rangliste.</p>
    <div class="duel-actions">${btn('search','Gegner suchen','world',true)}${btn('ladder','Rangliste','cup')}${btn('online','Freunde einladen','link')}</div>`);
}
function stopSearch(){
  const q=queue;if(!q)return;
  queue=null;clearTimeout(q.timer);clearInterval(q.ticker);
  closeDialog();
  arena('cancel',q.ticket).then(r=>{
    if(r.id&&!queue&&!net&&!connecting)toast('Ein Duell war schon zugeteilt. Mit „PvP“ öffnest du es.');
  }).catch(()=>{});
}
function startSearch(){
  if(queue||connecting)return;
  if(net){
    if(g.phase!=='over')return;
    returnLocal();
  }
  const q=queue={ticket:newTicket(),start:Date.now(),timer:0,ticker:0,pending:false};
  openDialog('search','PvP · Gegnersuche',avatarPair+`<div class="seeking">
    <strong id="searchName">Verbinde mit dem Spielserver …</strong>
    <p role="status" id="searchState">Suche läuft …</p>
    <div class="search-time">${icon('world')}<time id="elapsed">0:00</time></div>
    </div>
    <p class="note">Lass das Spiel geöffnet. Sobald jemand gefunden ist, bleiben zwei Minuten zum Aufstellen und danach 60 Sekunden pro Zug. Erst wenn beide bereit sind, zählt die Partie für die Rangliste.</p>
    <div class="duel-actions">${btn('stopSearch','Suche abbrechen','close')}</div>`);
  q.ticker=setInterval(()=>{
    if(q!==queue)return;
    const seconds=Math.round((Date.now()-q.start)/1000);
    $('#elapsed').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  },1000);
  lookForOpponent(q,true);
}
async function lookForOpponent(q,initial=false){
  if(q!==queue||q.pending)return;
  clearTimeout(q.timer);
  if(document.hidden){q.timer=setTimeout(()=>lookForOpponent(q),3000);return}
  q.pending=true;
  try{
    const reply=await arena('search',q.ticket,initial);
    if(q!==queue)return;
    if(reply.id||reply.cancelled){
      queue=null;clearInterval(q.ticker);
      if(reply.id){connect(new Duel(reply.id,reply.side,undefined,profile()),'sync');return}
      closeDialog();toast('Suche beendet.');return;
    }
    $('#searchName').textContent='Du spielst als '+safeName(reply.name);
    $('#searchState').textContent='Warte auf einen anderen Spieler …';
  }catch(e){
    if(q!==queue)return;
    if(e.code==='full'){stopSearch();toast(e.message);return}
    $('#searchState').textContent='Verbindung unterbrochen. Versuche es erneut …';
  }finally{q.pending=false}
  if(q===queue)q.timer=setTimeout(()=>lookForOpponent(q),2600);
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&queue)lookForOpponent(queue)});
window.addEventListener('pagehide',()=>{if(queue)stopSearch()});
async function showLadder(){
  openDialog('ladder','Rangliste',`<section id="scores" aria-live="polite"><p class="connecting">Lade Rangliste …</p></section>`);
  const box=$('#scores');
  try{
    const {name,rows}=await arena('ladder');
    if(!box.isConnected)return;
    const mine=rows.find(p=>p.mine);
    const line=p=>`<tr class="${p.mine?'mine':''}">
        <td>${p.place<=3?'<span class="medal">'+p.place+'</span>':p.place}</td>
        <td>${safeName(p.name)}</td><td>${p.played}</td><td>${p.wins}</td><td>${p.points}</td></tr>`;
    box.innerHTML=`<div class="profile-banner">${icon('cup')}
        <div><small>Dein Waldname</small><strong>${safeName(name)}</strong></div>
        <div class="placing"><small>${mine?'Platz '+mine.place:'Ohne Platz'}</small><strong>${mine?.points||0} Pkt.</strong></div>
      </div>
      ${rows.length?`<div class="leaders"><table><thead><tr><th>#</th><th>Spieler</th><th>Spiele</th><th>Siege</th><th>Pkt.</th></tr></thead><tbody>${rows.map(line).join('')}</tbody></table></div>`:
        '<p class="empty-standings">Noch keine gewertete Partie. Wer holt den ersten Sieg?</p>'}
      <p class="note">Sieg +3 · Remis +1 · Niederlage 0<br>Nur zufällige PvP-Duelle zählen. Die Liste zeigt die besten 50 und deinen Platz.</p>
      <p class="note">Dein Profil gehört zu diesem Browser. Wenn du die Websitedaten löschst, bekommst du einen neuen Waldnamen.</p>
      <div class="duel-actions">${!net||g.phase==='over'?btn('search','PvP spielen','world',true):''}${btn('close','Zum Spiel')}</div>`;
  }catch{
    if(box.isConnected)box.innerHTML=`<p>Rangliste vorübergehend nicht erreichbar.</p>${btn('ladder','Erneut versuchen')}`;
  }
}
