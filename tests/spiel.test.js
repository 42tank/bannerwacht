import {test} from 'node:test';
import assert from 'node:assert/strict';
import {RED,BLUE,SPY,SCOUT,MINER,MARSHAL,BOMB,FLAG,quantities,counts,targets,lake,fresh,swap,ready,step,duel,optionsFor} from '../docs/game.js';
import {choose,perspective} from '../docs/player.js';
function seed(n){
  return ()=>((n=(1664525*n+1013904223)>>>0)/4294967296);
}
function position(pieces){
  const g=fresh({},seed(1));g.board.fill(null);g.phase='play';
  for(const [id,s,r] of pieces)g.board[id]={id,s,r,seen:false,moved:false};
  return g;
}
test('Jede Aufstellung enthält 40 Figuren je Seite und lässt die Mitte frei',()=>{
  const rng=seed(57);
  for(let n=0;n<250;n++){
    const g=fresh({},rng);
    assert.deepEqual(counts(g,RED),quantities);assert.deepEqual(counts(g,BLUE),quantities);
    assert.equal(g.board.filter(Boolean).length,80);
    for(let i=40;i<60;i++)assert.equal(g.board[i],null);
    assert.ok(optionsFor(g,RED).length>0);assert.ok(optionsFor(g,BLUE).length>0);
  }
  assert.equal(Array.from({length:100},(_,i)=>lake(i)).filter(Boolean).length,8);
});
test('Nur eigene Figuren lassen sich in der Aufstellung vertauschen',()=>{
  const g=fresh();const original=g.board[60];
  assert.ok(!swap(g,60,30));assert.ok(!swap(g,60,50));assert.ok(swap(g,60,63));assert.equal(g.board[63],original);
  ready(g);assert.ok(!swap(g,60,63));assert.equal(step(g,30,40),null);
});
test('Sichtschutz vor der zweiten Aufstellung und nach jedem Zug',()=>{
  const g=fresh({mode:'pair'});ready(g);assert.ok(g.cover);assert.equal(g.turn,BLUE);
  assert.equal(ready(g),false);g.cover=false;ready(g);assert.ok(g.cover);assert.equal(g.phase,'play');
  assert.equal(step(g,60,50),null);g.cover=false;assert.ok(step(g,60,50));assert.ok(g.cover);
});
test('Aufklärer kann weder Seen, eigene Figuren noch Gegner überspringen',()=>{
  const g=position([[61,0,SCOUT],[31,1,7],[64,0,8],[91,0,BOMB]]);
  assert.deepEqual(targets(g,61).sort(),[31,41,51,60,62,63,71,81]);
  assert.equal(step(g,61,31).outcome,-1);assert.equal(g.board[31].seen,true);
  const x=position([[62,0,SCOUT],[93,0,FLAG],[0,1,8]]);
  assert.ok(!targets(x,62).includes(52));assert.ok(step(x,62,65));assert.equal(x.board[65].seen,true);
});
test('Normale Züge sind gerade, Bomben und Fahnen unbeweglich',()=>{
  const g=position([[69,0,4],[68,0,FLAG],[79,0,BOMB],[59,1,3],[30,1,SCOUT]]);
  assert.deepEqual(targets(g,69),[59]);assert.deepEqual(targets(g,79),[]);assert.deepEqual(targets(g,68),[]);
  assert.equal(step(g,69,70),null);assert.equal(step(g,69,58),null);
  assert.equal(step(g,69,59).outcome,1);assert.equal(g.board[59].seen,true);
});
test('Spion, Mineur, Bomben und Gleichstände',()=>{
  assert.equal(duel(SPY,MARSHAL),1);assert.equal(duel(MARSHAL,SPY),1);
  assert.equal(duel(SPY,9),-1);assert.equal(duel(MINER,BOMB),1);assert.equal(duel(9,BOMB),-1);
  for(let i=1;i<=10;i++)assert.equal(duel(i,i),0);
  const g=position([[60,RED,SCOUT],[30,BLUE,SCOUT],[39,BLUE,SPY],[99,RED,8]]);
  assert.equal(step(g,60,30).outcome,0);assert.equal(g.board[60],null);assert.equal(g.board[30],null);
});
test('Die Pendelregel gilt pro Spieler und Figur',()=>{
  const g=position([[60,0,8],[30,1,7],[38,1,6],[66,0,6]]);
  for(const [from,to] of [[60,50],[30,40],[50,60],[40,30],[60,50],[38,39]])assert.ok(step(g,from,to));
  assert.ok(!targets(g,50).includes(60));assert.equal(step(g,50,60),null);
  assert.ok(step(g,66,67));assert.ok(step(g,39,38));assert.ok(step(g,50,60));
});
test('Fahne, Zugunfähigkeit und Remis werden getrennt erkannt',()=>{
  const g=position([[60,0,SCOUT],[30,1,FLAG],[34,1,5]]);
  step(g,60,30);assert.deepEqual(g.result,{winner:RED,why:'flag'});assert.equal(step(g,34,44),null);
  const x=position([[60,0,MINER],[50,1,BOMB],[30,1,FLAG]]);
  step(x,60,50);assert.deepEqual(x.result,{winner:RED,why:'stuck'});
  const y=position([[60,0,MINER],[30,1,6]]);y.quiet=119;
  step(y,60,50);assert.deepEqual(y.result,{winner:null,why:'draw'});
});
test('Andere verdeckte Gegner mit gleichen Standorten ändern die Entscheidung nicht',()=>{
  for(let i=0;i<60;i++){
    const g=fresh({open:true},seed(i));ready(g);g.turn=BLUE;
    const h=structuredClone(g);
    for(let j=60;j<80;j++)[h.board[j],h.board[159-j]]=[h.board[159-j],h.board[j]];
    assert.deepEqual(perspective(g,BLUE),perspective(h,BLUE));
    assert.deepEqual(choose(g,2,seed(i)),choose(h,2,seed(i)));
  }
});
test('Komplette Partien auf drei Stufen bis zum Spielende',()=>{
  const rng=seed(31415);let total=0;const results={};
  for(let i=0;i<36;i++){
    const g=fresh({level:i%3},rng);ready(g);
    while(g.phase==='play'&&g.moves.length<1200){
      const m=choose(g,i%3,rng);
      assert.ok(m);assert.ok(!lake(m.b));assert.ok(step(g,m.a,m.b));total++;
      if(g.moves.length%25===0){
        const {board,pool}=perspective(g,g.turn);
        assert.ok(pool.every(n=>n>=0));
        assert.equal(board.filter(p=>p&&p.r===null).length,pool.reduce((a,b)=>a+b,0));
      }
    }
    assert.equal(g.phase,'over');const reason=g.result.why;results[reason]=(results[reason]||0)+1;
  }
  console.log({total,results});
});
