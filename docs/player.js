import {BOMB,FLAG,SPY,SCOUT,MINER,MARSHAL,duel,quantities,neighbors,optionsFor,row,distance} from './game.js';
const value=[2000,11,6,16,9,13,16,22,32,49,80,8];
// Only public ranks reach the evaluator. Even in open practice mode the CPU
// receives no new information. A hint can use exactly what its viewer can see.
export function perspective(g,s,practice=false){
  const pool=quantities.slice();
  for(const m of g.moves){
    if(m.outcome===null)continue;
    if(m.s!==s&&m.outcome<=0)pool[m.rank]--;
    if(m.s===s&&m.outcome>=0)pool[m.other]--;
  }
  const board=g.board.map(p=>{
    if(!p||p.s===s)return p;
    if(p.seen||practice){pool[p.r]--;return {...p,id:null}}
    return {s:p.s,r:null,moved:p.moved,seen:false};
  });
  return {board,pool};
}
function risk(p,q,pool){
  if(q.r!==null)return duel(q.r,p.r)>=0?1:0;
  let count=0,total=0;
  for(let r=1;r<=10;r++){
    total+=pool[r];
    if(duel(r,p.r)>=0)count+=pool[r];
  }
  return count/(total||1);
}
function vulnerability(p,i,board,pool,ignore=-1){
  let danger=0;
  for(const j of neighbors[i]){
    const q=board[j];
    if(!q||q.s===p.s||j===ignore||q.r===BOMB||q.r===FLAG)continue;
    const prob=risk(p,q,pool);
    const threat=q.r!==null?prob:prob*(p.seen?.76:.44)*(q.moved?1:.72);
    danger=Math.max(danger,threat);
  }
  return danger;
}
// Breadth-first distances follow accessible lanes around water and blocking pieces.
function pursuit(board,start,p){
  const visited=new Set([start]), cells=[start], cost=[0];
  let best=99;
  for(let n=0;n<cells.length;n++){
    if(cost[n]>best+1)break;
    for(const j of neighbors[cells[n]]){
      if(visited.has(j))continue;
      visited.add(j);
      const q=board[j];
      if(!q){cells.push(j);cost.push(cost[n]+1);continue}
      if(q.s===p.s)continue;
      const penalty=q.r===null?(q.moved?0:-.3):q.r===FLAG?-4:duel(p.r,q.r)===1?-1.5:duel(p.r,q.r)===0?.8:5;
      best=Math.min(best,cost[n]+1+penalty);
    }
  }
  return best;
}
export function choose(g,level=g.level,rng=Math.random,practice=false){
  const s=g.turn,opts=optionsFor(g,s);
  if(!opts.length)return null;
  const {board,pool}=perspective(g,s,practice);
  const ownFlag=board.findIndex(q=>q?.s===s&&q.r===FLAG);
  const flagInDanger=ownFlag>=0&&neighbors[ownFlag].some(i=>board[i]?.s===1-s);
  const effort=[.2,.7,1][level],noise=[12,4.2,1.9][level];
  const recent=g.moves.slice(-18).filter(m=>m.s===s);
  const startCosts=new Map();
  let best=-Infinity,selected;
  for(const {a,b} of opts){
    const p=board[a],q=board[b],v=value[p.r];
    const depth=s===0?row(b):11-row(b);
    const advance=(row(b)-row(a))*(s===0?1:-1);
    let score=rng()*noise+.65*advance+.09*depth;
    const was=vulnerability(p,a,board,pool);
    const now=vulnerability(p,b,board,pool,a);
    let survives=1;
    if(q){
      if(q.r===FLAG)return {a,b};
      if(q.r!==null){
        const result=duel(p.r,q.r);
        if(result===1)score+=value[q.r]+13+(q.r===BOMB?8:0);
        else if(result===0){score+=4;survives=0}
        else {score-=v+18;survives=0}
      }else{
        // Estimate face-down defenders from the remaining public inventory.
        let all=0,gain=0,win=0;
        for(let r=0;r<=11;r++){
          if(!pool[r]||q.moved&&(r===FLAG||r===BOMB))continue;
          let weight=pool[r];
          if(r===FLAG)weight*=depth===10?5:depth===9?.7:.04;
          if(r===BOMB)weight*=depth>=9?2.3:.55;
          const res=duel(p.r,r);
          all+=weight; if(res===1)win+=weight;
          gain+=weight*(res===1?(r===FLAG?95:value[r]):res===0?0:-v);
        }
        survives=win/(all||1);
        score+=8+gain/(all||1)*(.5+effort*.5);
        if(p.r===SCOUT)score+=1.7;
        if(p.r===SPY&&pool[MARSHAL])score-=7*effort;
        if(p.r===MINER&&!q.moved&&depth>=9)score+=7;
        if(q.moved&&p.r>=8)score+=4;
        if(!q.moved&&p.r>=9&&pool[BOMB]>0)score-=v*.2*effort;
        if(g.quiet>20)score+=g.quiet*.5;
      }
      if(flagInDanger&&neighbors[ownFlag].includes(b))score+=50;
    }else{
      if(!startCosts.has(a))startCosts.set(a,pursuit(board,a,p));
      board[a]=null;const cost=pursuit(board,b,p);board[a]=p;
      const before=startCosts.get(a);
      if(before<90&&cost<90)score+=Math.max(-3,Math.min(4,before-cost))*2.1;
      if(cost<90)score+=Math.max(0,10-cost)*.48;
      if(cost===1&&p.r===SCOUT)score+=1;
      if(p.r===SCOUT&&distance(a,b)>1)score+=.4;
      if(p.r===SPY&&pool[MARSHAL])score-=2;
      if(p.r===MINER&&depth>6)score+=1.2;
      if(flagInDanger&&neighbors[ownFlag].includes(b))score+=3;
      if(neighbors[b].some(j=>board[j]?.s===1-s&&board[j].r===BOMB)&&p.r===MINER)score+=12;
      if(recent.at(-1)?.a===b&&recent.at(-1)?.b===a)score-=8;
      score-=recent.filter(m=>m.b===b).length*4;
    }
    score+=(was*.75-survives*now)*v*effort;
    if(score>best){best=score;selected={a,b}}
  }
  return selected;
}
