import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from './worker.js';
import {fresh,optionsFor} from '../docs/game.js';
const secret=()=>crypto.randomUUID().replaceAll('-','')+'12'.repeat(8);
const id=()=>secret().slice(0,24);
const array=(s)=>fresh().board.slice(s?0:60,s?40:100).map(p=>p.r);
function setup(){
  const db=new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('./drizzle/0000_duels.sql',import.meta.url),'utf8'));
  db.exec(readFileSync(new URL('./drizzle/0001_arena.sql',import.meta.url),'utf8'));
  const env={DB:{
    prepare:q=>({bind(...args){const st=db.prepare(q);
      return {first:async()=>st.get(...args),run:async()=>({meta:st.run(...args)}),all:async()=>({results:st.all(...args)}),
        execute:()=>st.columns().length?{results:st.all(...args)}:{meta:st.run(...args)}}}}),
    batch:async statements=>{
      db.exec('BEGIN');
      try{const rows=statements.map(s=>s.execute());db.exec('COMMIT');return rows}
      catch(e){db.exec('ROLLBACK');throw e}
    }
  }};
  const r=id(),a=secret(),b=secret(),invite=secret();
  const post=async(token,op,args={})=>{
    const response=await worker.fetch(new Request('https://example.test/v1/duell',{method:'POST',body:JSON.stringify({id:r,round:1,op,token,...args})}),env);
    return response.json();
  };
  return {a,b,invite,post,db};
}
test('Seats, invitation and private views',async()=>{
  const {a,b,invite,post}=setup();
  let red=await post(a,'create',{clock:0,invite});
  assert.equal(red.side,0);assert.equal(red.joined,false);
  assert.ok(red.game.board.slice(0,40).every(p=>p.r===null));
  assert.equal((await post(b,'join',{invite:secret()})).error,'invalidLink');
  const blue=await post(b,'join',{invite});assert.equal(blue.side,1);
  assert.equal((await post(secret(),'join',{invite})).error,'taken');
  assert.equal((await post(secret(),'sync')).error,'denied');
  assert.equal((await post(b,'ready',{army:Array(40).fill(10)})).error,'army');
  const results=await Promise.all([post(a,'ready',{army:array(0)}),post(b,'ready',{army:array(1)})]);
  assert.ok(results.some(x=>x.game.phase==='play'));
  assert.equal((await post(b,'move',{a:30,b:40,ply:0})).error,'stale');
  assert.equal((await post(a,'move',{a:60,b:40.5,ply:0})).error,'illegal');
  const moves=await Promise.all([post(a,'move',{a:60,b:50,ply:0}),post(a,'move',{a:60,b:50,ply:0})]);
  assert.equal(moves.filter(x=>x.error==='stale').length,1);
  const updated=await post(b,'sync');assert.equal(updated.game.board[50].r,null);
  assert.equal(updated.game.moves[0].rank,null);assert.equal(updated.game.trace[0],null);
  const equal=await post(b,'sync',{revision:updated.revision});assert.ok(equal.same);
  assert.equal((await post(b,'leave')).game.result.winner,0);
});
test('Turn time and expiry are checked on the server',async()=>{
  const {a,b,invite,post,db}=setup();
  await post(a,'create',{clock:30,invite});await post(b,'join',{invite});
  await post(a,'ready',{army:array(0)});await post(b,'ready',{army:array(1)});
  const d=JSON.parse(db.prepare('SELECT state FROM duels').get().state);
  d.until=Date.now()-1;db.prepare('UPDATE duels SET state=?').run(JSON.stringify(d));
  const result=await post(a,'move',{a:60,b:50,ply:0});assert.deepEqual(result.game.result,{winner:1,why:'time'});
  await post(a,'again');const again=await post(b,'again');
  assert.equal(again.round,2);assert.equal(again.game.phase,'setup');
  assert.equal((await post(a,'ready',{army:array(0)})).error,'stale');
  db.exec('UPDATE duels SET expires=0');assert.equal((await post(a,'sync')).error,'expired');
});
test('Host may cancel and cannot re-open room with a used link',async()=>{
  const {a,b,post,invite}=setup();
  await post(a,'create',{clock:0,invite});
  assert.ok((await post(a,'leave')).closed);assert.equal((await post(b,'join',{invite})).error,'expired');
});
test('Two clients play a whole game with partial knowledge',async()=>{
  const {a,b,post,invite}=setup();
  await post(a,'create',{clock:0,invite});await post(b,'join',{invite});
  await post(a,'ready',{army:array(0)});await post(b,'ready',{army:array(1)});
  let i=0,state;
  do{
    const token=[a,b][i%2];state=await post(token,'sync');
    assert.equal(state.game.turn,i%2);
    const moves=optionsFor(state.game);const next=moves.find(m=>state.game.board[m.b])||moves[i%moves.length];
    const moved=await post(token,'move',{...next,ply:i});assert.equal(moved.error,undefined);
    state=moved;i++;
  }while(state.game.phase==='play'&&i<5000);
  assert.equal(state.game.phase,'over');const [red,blue]=await Promise.all([post(a,'sync'),post(b,'sync')]);
  assert.deepEqual(red.game.result,blue.game.result);assert.deepEqual(red.game.board,blue.game.board);
});

async function matched(start=true){
  const init=setup(),{a,b,post}=init,ticket=id();
  const wait=await post(a,'search',{ticket,initial:true});assert.ok(wait.waiting,JSON.stringify(wait));
  assert.ok((await post(a,'search',{ticket:id()})).waiting);
  const guest=await post(b,'search',{ticket:id(),initial:true});
  const owner=await post(a,'search',{ticket});
  assert.ok(!!guest.id);assert.equal(owner.id,guest.id);assert.notEqual(owner.side,guest.side);
  const players=owner.side?[b,a]:[a,b];
  const act=(side,op,args={})=>post(players[side],op,{id:owner.id,...args});
  const snap=await act(0,'sync');
  assert.equal(snap.duo.length,2);assert.equal(snap.duo[owner.side],wait.name);
  assert.equal(snap.game.clock,60);assert.ok(snap.left>100000&&snap.left<=120000);
  if(start){await act(0,'ready',{army:array(0)});assert.equal((await act(1,'ready',{army:array(1)})).game.phase,'play')}
  return {...init,act,players};
}
test('Public matchmaking excludes self, stale tickets and cancelled searches',async()=>{
  const {a,b,post,db}=setup(),ticket=id();
  assert.ok((await post(a,'cancel',{ticket})).cancelled);
  assert.ok((await post(a,'search',{ticket})).cancelled);
  assert.ok((await post(b,'search',{ticket:id()})).waiting);
  db.exec('UPDATE seekers SET seen=seen-18000');
  const more=await post(a,'search',{ticket:id()});assert.ok(more.waiting);
  assert.deepEqual((await post(a,'ladder')).rows,[]);
});
test('Public matchmaking pairs 10 simultaneous searches once each',async()=>{
  const {post,db}=setup(),clients=Array.from({length:10},()=>[secret(),id()]);
  await Promise.all(clients.map(([user,ticket])=>post(user,'search',{ticket})));
  const matches=await Promise.all(clients.map(([user,ticket])=>post(user,'search',{ticket})));
  assert.equal(new Set(matches.map(m=>m.id)).size,5);
  assert.equal(new Set(matches.map(m=>m.id+'.'+m.side)).size,10);
  assert.equal(db.prepare('SELECT count(*) n FROM duels WHERE ranked=1').get().n,5);
});
test('Ranked results count exactly once and only after both ready',async()=>{
  const {act,post,players}=await matched();
  await act(0,'move',{a:60,b:50,ply:0});
  await Promise.all([act(0,'leave'),act(0,'leave')]);
  const standings=await post(players[1],'ladder');
  assert.equal(standings.rows.length,2);assert.equal(standings.rows[0].mine,true);
  assert.equal(standings.rows[0].points,3);assert.equal(standings.rows[0].wins,1);assert.equal(standings.rows[1].points,0);
  assert.equal(standings.rows[0].played,1);assert.equal(standings.rows[0].place,1);
  assert.equal((await act(0,'again')).error,'stale');
  const other=await matched(false);
  await other.act(0,'leave');assert.deepEqual((await other.post(other.a,'ladder')).rows,[]);
});
test('Abandoned ranked games time out, unfinished setups give no points',async()=>{
  for(const start of [false,true]){
    const {db,a,post,act}=await matched(start);
    const data=JSON.parse(db.prepare('SELECT state FROM duels').get().state);
    data.until=Date.now()-1;db.prepare('UPDATE duels SET state=?,deadline=?').run(JSON.stringify(data),data.until);
    const scores=(await post(a,'ladder')).rows, end=(await act(0,'sync')).game;
    assert.equal(end.phase,'over');assert.equal(end.result.why,start?'time':'setup');
    assert.equal(scores.length,start?2:0);
    if(start){assert.equal(end.result.winner,1);assert.equal(scores[0].points,3)}
    assert.ok((await post(a,'search',{ticket:id()})).waiting);
  }
});
test('Private wins are not ranked, draws give each player one point',async()=>{
  const init=setup(),{a,b,post,invite}=init;
  await post(a,'create',{clock:30,invite});await post(b,'join',{invite});
  await post(a,'ready',{army:array(0)});await post(b,'ready',{army:array(1)});
  await post(a,'leave');assert.deepEqual((await post(b,'ladder')).rows,[]);
  const game=await matched();
  const data=JSON.parse(game.db.prepare('SELECT state FROM duels').get().state);
  data.game.quiet=119;game.db.prepare('UPDATE duels SET state=?').run(JSON.stringify(data));
  assert.equal((await game.act(0,'move',{a:60,b:50,ply:0})).game.result.why,'draw');
  assert.deepEqual((await game.post(game.a,'ladder')).rows.map(e=>e.points),[1,1]);
});

