import {fresh,deploy,ready,swap,step,targets,counts,finish,colors,names,ranks,levels,iconId,coord,row,file,lake,mobile,RED,BLUE,FLAG,BOMB,quantities} from './game.js';
import {choose} from './player.js';
import {icon,shield} from './icons.js';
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
let selected=-1,legal=[],tip=null,busy=false,drag=null,mode='',origin='',cpuDue=0,stamp=performance.now(),toastId,audio;
if(g.mode==='pair'&&g.phase!=='over'&&saved)g.cover=true;
const me=()=>g.mode==='bot'||g.phase==='over'?RED:g.turn;
const human=()=>g.mode!=='bot'||g.turn===RED;
const idx=i=>me()?99-i:i;
const visible=p=>p&&(p.s===me()||g.phase==='over'||g.open||p.seen);
const team=s=>s?'blue':'red';
const title=s=>g.mode==='bot'?(s?'Computer':'Du'):('Team '+colors[s]);
const pic=r=>`assets/figur-${iconId(r)}.webp`;
const num=r=>mobile(r)?r:'';
const desc=r=>names[r]+(mobile(r)?' · Rang '+r:'');
const btn=(a,t,i='',gold=false)=>`<button class="btn${gold?' gold':''}" data-act="${a}">${i?icon(i):''}${t}</button>`;
const tiny=(a,t,i)=>`<button class="tool only" aria-label="${t}" title="${t}" data-act="${a}">${icon(i)}</button>`;
const options=(items,value)=>items.map(([v,t])=>`<option value="${v}"${value==v?' selected':''}>${t}</option>`).join('');
const difficulty=()=>options(levels.map((t,i)=>[i,t]),g.level);
function save(){
  try{localStorage.setItem(KEY,JSON.stringify({game:g,sound}))}catch{}
}
function audioOn(){
  if(!sound)return;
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
  $('#sound').title=sound?'Ton ausschalten':'Ton einschalten';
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
  const nums=[counts(g,0),counts(g,1)];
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
    const t=Math.max(0,Math.ceil((s===g.turn?g.left:g.clock*1000)/1000));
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
  const heading=r.winner===null?'Unentschieden':g.mode==='pair'?colors[r.winner]+' gewinnt':r.winner===0?'Du gewinnst!':'Blau gewinnt';
  const who=colors[r.winner],other=colors[1-r.winner];
  const line={flag:who+' hat die gegnerische Fahne erobert.',stuck:other+' kann keine Figur mehr ziehen.',time:'Die Zugzeit von '+other+' ist abgelaufen.',draw:'120 Züge ohne Begegnung. Beide Seiten halten stand.'}[r.why];
  return [heading,line];
}
const ornament='<div class="ornament"><img src="assets/flags.svg" alt=""></div>';
function control(){
  const p=g.board[selected],last=g.moves.at(-1);
  if(g.phase==='setup'){
    command.innerHTML=`${ornament}<h2>Aufstellung</h2><p class="desc">${p?`<strong>${desc(p.r)}</strong><br>Wähle die zweite Figur zum Tauschen.`:'Wähle zwei deiner Figuren, um ihre Plätze zu tauschen.'}</p>
      ${g.mode==='bot'?`<label class="level"><span>Spielstärke</span><select id="quickLevel" aria-label="Spielstärke">${difficulty()}</select></label>`:`<div class="rule">${colors[g.turn]}</div>`}
      <div class="command-buttons">${btn('shuffle','Neu mischen','shuffle')}${btn('start',g.mode==='pair'?'Bereit':'Spiel starten','play',true)}</div>`;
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
  coords();$('#ledger').innerHTML=ledgerHTML();drawBoard();players();control();soundButton();
  if(g.cover){
    cover.hidden=false;$('.shell').inert=true;
    cover.innerHTML=`<section class="panel"><img src="${pic(g.turn?8:10)}" alt=""><h2>${title(g.turn)} ist dran</h2><p>Gib das Gerät an Team ${colors[g.turn]} weiter. Die Aufstellung bleibt bis dahin verdeckt.</p>${btn('uncover','Ich bin bereit','play',true)}</section>`;
    cover.querySelector('button').focus();
  }else{cover.hidden=true;cover.innerHTML='';$('.shell').inert=false}
  if(!busy&&!g.cover&&g.phase==='play'&&!human()&&!cpuDue)cpuDue=performance.now()+850+Math.random()*490;
  stamp=performance.now();save();
}
function ghost(p,i,show){
  const n=idx(i),el=document.createElement('span');
  el.className='ghost';el.style.left=n%10*10+'%';el.style.top=Math.floor(n/10)*10+'%';
  el.innerHTML=piece(p,show);fx.append(el);return el;
}
function notifyEnd(){
  const [heading,line]=ending();
  if(g.result.winner!==null)chime(g.mode==='pair'||g.result.winner===0?'win':'lose');
  openDialog('end',heading,`<img class="celebration" alt="" src="${g.result.winner===null?'assets/flags.svg':pic(g.result.winner?8:10)}"><p>${line}</p><p class="note">${g.moves.length} Züge gespielt</p><div class="dialog-bar">${btn('close','Brett ansehen')}${btn('new','Neue Partie','',true)}</div>`);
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
  if(!swap(g,a,b))return;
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
  audioOn();e.preventDefault();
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
  const c=e.target.closest('.cell');if(c&&e.detail===0)clickCell(+c.dataset.pos);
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
  if(g.phase!=='play'||busy||g.cover||dialog.open||document.hidden)return;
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
  if(!document.hidden&&!human())cpuDue=performance.now()+800;
});
window.addEventListener('pagehide',save);
function openDialog(kind,heading,content){
  endDrag();mode=kind;
  dialog.innerHTML=`<div class="modal-head"><h2 id="modalTitle">${heading}</h2>${tiny('close','Schließen','close')}</div>${content}`;
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;dialog.querySelector('button')?.focus({preventScroll:true});
}
function closeDialog(){
  mode='';origin='';dialog.close();stamp=performance.now();
  if(!human())cpuDue=stamp+850;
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
    <h3>Zeit und Spielende</h3><p>Die Uhr startet mit jedem Zug neu. Bei Zeitablauf gewinnt die Gegenseite. Du kannst die Uhr in den Einstellungen ausschalten. Nach 120 Zügen in Folge ohne Begegnung endet das Spiel unentschieden.</p>
    <p>Unter „Neue Partie“ kannst du auch zu zweit an diesem Gerät spielen. Bei jedem Seitenwechsel erscheint ein Sichtschutz.</p>
    ${btn('roster','Figuren ansehen','people').replace('class="btn','class="btn more')}`);
}
function roster(){
  openDialog('roster','Ränge und Bestand',`<div class="ledger-inner">${ledgerHTML()}</div><p class="note">Wähle eine Figur für ihre besonderen Fähigkeiten. Die Spalten zeigen die übrigen Figuren je Team.</p>`);
}
function detail(r){
  origin=mode;
  openDialog('detail',names[r],`<div class="focus-piece"><img alt="" src="${pic(r)}"></div><h3>${num(r)?'Rang '+r:'Unbeweglich'} · ${quantities[r]} pro Seite</h3><p>${textFor[r]}</p>
    <div class="clear"></div><p class="note">Im Spiel sind noch ${counts(g,0)[r]} von Rot und ${counts(g,1)[r]} von Blau.</p>
    <div class="dialog-bar">${btn(origin==='roster'?'roster':'close',origin==='roster'?'Zur Übersicht':'Schließen')}</div>`);
}
function historyDialog(){
  openDialog('history','Zugverlauf',g.moves.length?`<ol class="history">${g.moves.map((m,i)=>`<li><span>${i+1}.</span>${m.known||m.s===me()||g.open||g.phase==='over'?small(m.rank):icon('unknown')}${moveSummary(m)}</li>`).reverse().join('')}</ol>`:'<p>Es wurde noch keine Figur gezogen.</p>');
}
function settingCheck(id,label,hint,checked){
  return `<label class="form-item"><span>${label}<small>${hint}</small></span><input id="${id}" type="checkbox" role="switch"${checked?' checked':''}></label>`;
}
function settings(isNew){
  const pair=g.mode==='pair';
  openDialog(isNew?'new':'settings',isNew?'Neue Partie':'Einstellungen',`
    ${isNew?`<label class="form-item">Spielmodus<select id="chooseMode">${options([['bot','Gegen Computer'],['pair','Zu zweit vor Ort']],g.mode)}</select></label>
    <p class="note" id="pairInfo"${pair?'':' hidden'}>Spielt abwechselnd auf demselben Gerät. Ein Sichtschutz verbirgt das Brett beim Wechsel.</p>`:''}
    <label class="form-item" id="levelItem"${pair?' hidden':''}>Spielstärke<select id="setLevel">${difficulty()}</select></label>
    <label class="form-item">Zeit pro Zug<select id="setClock">${options([[0,'Ohne Limit'],[30,'30 Sekunden'],[60,'60 Sekunden'],[120,'2 Minuten']],g.clock)}</select></label>
    ${settingCheck('setOpen','Offene Ränge','Zeigt zum Üben alle gegnerischen Figuren ab Spielbeginn.',g.open)}
    ${!isNew?settingCheck('setSound','Spielton','Kurze Töne bei Zügen und Begegnungen.',sound):''}
    ${isNew&&g.phase==='play'?'<p class="note">Mit der neuen Partie endet dein laufendes Spiel.</p>':''}
    ${!isNew?'<p class="note">Deine Partie wird in diesem Browser gespeichert. Den Spielmodus wählst du unter „Neue Partie“.</p>':''}
    <div class="dialog-bar">${btn('close','Abbrechen')}${btn('apply',isNew?'Neu aufstellen':'Übernehmen','',true)}</div>`);
}
function apply(){
  const cfg={mode:$('#chooseMode')?.value||g.mode,level:+$('#setLevel').value,clock:+$('#setClock').value,open:$('#setOpen').checked};
  if($('#setSound'))sound=$('#setSound').checked;
  if(mode==='new'){
    g=fresh(cfg);cpuDue=0;fx.replaceChildren();
  }else{
    if(cfg.clock!==g.clock)g.left=cfg.clock*1000;
    Object.assign(g,cfg);
  }
  audioOn();closeDialog();deselect();draw();chime('pick');
}
function action(a){
  if(busy)return;
  switch(a){
   case 'close':closeDialog();break;
   case 'new':settings(true);break;
   case 'apply':apply();break;
   case 'settings':settings(false);break;
   case 'rules':rules();break;
   case 'roster':roster();break;
   case 'history':historyDialog();break;
   case 'pause':openDialog('pause','Spiel pausiert',`<p>Zug ${g.moves.length+1} · ${colors[g.turn]} ist am Zug. Die Zeit steht still.</p><div class="dialog-bar">${btn('close','Weiterspielen','play',true)}</div>`);break;
   case 'sound':sound=!sound;audioOn();soundButton();save();chime('pick');break;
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
  if(e.key.toLowerCase()==='p'&&g.phase==='play'&&!e.ctrlKey&&!e.metaKey&&e.target.tagName!=='SELECT')action('pause');
});
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
draw();
