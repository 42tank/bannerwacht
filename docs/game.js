// Bannerwacht — the rules only use board coordinates, independent of the player's view.
export const RED=0, BLUE=1, FLAG=0, SPY=1, SCOUT=2, MINER=3, MARSHAL=10, BOMB=11;
export const names=['Fahne','Spion','Aufklärer','Mineur','Unteroffizier','Leutnant','Hauptmann','Major','Oberst','General','Feldmarschall','Bombe'];
export const quantities=[1,1,8,5,4,4,4,3,2,1,1,6];
export const ranks=[10,9,8,7,6,5,4,3,2,1,11,0];
export const colors=['Rot','Blau'];
export const levels=['Leicht','Mittel','Schwer'];
export const iconId=r=>r===BOMB?10:r===FLAG?11:10-r;
export const lake=i=> i>=40 && i<60 && [2,3,6,7].includes(i%10);
export const file=i=>String.fromCharCode(65+i%10);
export const row=i=>10-Math.floor(i/10);
export const coord=i=>file(i)+row(i);
export const distance=(a,b)=>Math.abs(a%10-b%10)+Math.abs(row(a)-row(b));
export const mobile=r=>r>0&&r<11;
const dirs=[-10,1,10,-1];
export const neighbors=Array.from({length:100},(_,i)=>dirs.map(d=>i+d).filter(z=>z>=0&&z<100&&!lake(z)&&distance(z,i)===1));
const array=n=>Array.from({length:n},(_,i)=>i);
function shuffle(list,rng){
  for(let i=list.length-1;i>0;i--){
    const j=Math.floor(rng()*(i+1));
    [list[i],list[j]]=[list[j],list[i]];
  }
  return list;
}
// Always leave a way out on each of the three routes. Shield the banner, but vary its position.
export function deploy(g,s,rng=Math.random){
  const army=quantities.flatMap((n,r)=>Array(n).fill(r));
  const setup=Array(40).fill(null);
  function put(pos,r){
    if(setup[pos]!==null||!army.includes(r))return;
    setup[pos]=r;army.splice(army.indexOf(r),1);
  }
  const flag=Math.floor(rng()*10)+(rng()<.1?10:0);
  put(flag,FLAG);
  const guard=shuffle([...neighbors[flag]],rng);
  guard.slice(0,Math.min(3,guard.length)-(rng()<.24?1:0)).forEach(i=>put(i,BOMB));
  const front=shuffle([30,31,34,35,38,39],rng);
  const lead=shuffle([SCOUT,SCOUT,4,6,7,8,9],rng);
  put(front[0],SCOUT); put(front[1],lead[0]); put(front[2],lead[1]);
  put(front[3],[5,6,7,8][Math.floor(rng()*4)]);
  put(front[4],rng()>.45?3:2);put(front[5],lead[2]);
  const interior=shuffle(array(20).map(i=>10+i).filter(i=>setup[i]===null),rng);
  put(interior.pop(),MARSHAL);put(interior.pop(),SPY);
  put(interior.pop(),MINER);put(interior.pop(),MINER);
  shuffle(army,rng);
  setup.forEach((v,i)=>{
    const at=s===BLUE?i:99-i;
    g.board[at]={s,r:v??army.pop(),id:at,moved:false,seen:false};
  });
}
export function fresh(options={},rng=Math.random){
  const g={mode:'bot',level:1,open:false,clock:60,...options,phase:'setup',turn:RED,
    board:Array(100).fill(null),trace:[null,null],moves:[],quiet:0,result:null,cover:false};
  g.left=g.clock*1000;
  deploy(g,RED,rng);deploy(g,BLUE,rng);
  return g;
}
export function swap(g,a,b){
  if(g.phase!=='setup'||g.board[a]?.s!==g.turn||g.board[b]?.s!==g.turn||a===b)return false;
  [g.board[a],g.board[b]]=[g.board[b],g.board[a]];
  return true;
}
export function ready(g){
  if(g.phase!=='setup'||g.cover)return false;
  if(g.mode==='pair'&&g.turn===RED){g.turn=BLUE;g.cover=true;return true}
  g.phase='play';g.turn=RED;g.cover=g.mode==='pair';
  checkEnd(g);
  return true;
}
export function counts(g,s){
  const list=Array(12).fill(0);
  for(const p of g.board)if(p&&p.s===s)list[p.r]++;
  return list;
}
export function targets(g,from){
  const p=g.board[from];
  if(!p||!mobile(p.r))return [];
  const prev=g.trace[p.s], result=[];
  const blocked=prev&&prev.id===p.id&&prev.n>=3?prev.a:-1;
  for(const d of dirs){
    let j=from;
    do{
      const k=j+d;
      if(k<0||k>=100||Math.abs(j%10-k%10)>1||lake(k))break;
      const occ=g.board[k];
      if(occ?.s===p.s)break;
      if(k!==blocked)result.push(k);
      if(occ)break;
      j=k;
    }while(p.r===SCOUT);
  }
  return result;
}
export function optionsFor(g,s=g.turn){
  const moves=[];
  g.board.forEach((p,a)=>{
    if(p?.s===s)for(const b of targets(g,a))moves.push({a,b});
  });
  return moves;
}
// 1: attacker stays, 0: both leave the board, -1: defender stays.
export function duel(a,d){
  if(d===FLAG)return 1;
  if(d===BOMB)return a===MINER?1:-1;
  if(a===SPY&&d===MARSHAL)return 1;
  return Math.sign(a-d);
}
export function finish(g,winner,why){
  g.phase='over';g.result={winner,why};g.cover=false;
}
function checkEnd(g){
  if(!g.board.some((p,i)=>p?.s===g.turn&&targets(g,i).length))finish(g,1-g.turn,'stuck');
  else if(g.quiet>=120)finish(g,null,'draw');
}
export function step(g,a,b){
  const p=g.board[a],q=g.board[b];
  if(g.phase!=='play'||g.cover||p?.s!==g.turn||!targets(g,a).includes(b))return null;
  const prev=g.trace[p.s], same=prev?.id===p.id&&prev.a===b&&prev.b===a;
  g.trace[p.s]={id:p.id,a,b,n:same?prev.n+1:1};
  const outcome=q?duel(p.r,q.r):null;
  p.moved=true;
  if(q||distance(a,b)>1)p.seen=true;
  if(q)q.seen=true;
  const move={a,b,s:p.s,rank:p.r,known:p.seen,other:q?.r??null,outcome};
  g.moves.push(move);
  g.board[a]=null;
  g.board[b]=!q||outcome===1?p:outcome===0?null:q;
  g.turn=1-g.turn;
  g.quiet=q?0:g.quiet+1;
  g.left=g.clock*1000;
  if(q?.r===FLAG)finish(g,p.s,'flag');
  else checkEnd(g);
  g.cover=g.mode==='pair'&&g.phase==='play';
  return move;
}
