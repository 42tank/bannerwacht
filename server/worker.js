import {fresh,counts,targets,step,ready,finish,quantities} from '../docs/game.js';

// For public PvP, the browser holds a random profile key. Never send it or its
// hash to the rival. The short woodland name is unrelated to any real account.
function alias(hash){
  const first=['Gold','Nebel','Wald','Berg','Mond','See','Stern','Frost','Eis','Moos','Herbst','Fels','Tau','Fluss','Wind','Sturm'];
  const last=['fuchs','wolf','luchs','bär','otter','rabe','hirsch','falke','dachs','hase','marder','uhu','sperling','kauz','adler','igel'];
  return first[parseInt(hash[0],16)]+last[parseInt(hash[1],16)]+' #'+hash.slice(2,7).toUpperCase();
}
const searchLease=15000;
const setupTime=120000;
function timeout(data,now){
  if(!data.until||data.until>now||data.game.phase==='over')return false;
  const g=data.game;
  if(g.phase==='setup'&&data.ranked)finish(g,null,'setup');
  else if(g.phase==='play')finish(g,1-g.turn,'time');
  else return false;
  data.until=0;
  return true;
}
// The result and the final board are a single conditional transaction. Stale
// tabs, retries and simultaneous timeouts cannot award a second set of points.
async function saveRoom(db,row,data,guest,now){
  const over=data.game.phase==='over';
  const ranked=row.ranked?(over?2:1):0;
  const statements=[];
  if(row.ranked===1&&over&&!['left','setup'].includes(data.game.result.why)){
    statements.push(db.prepare('INSERT OR IGNORE INTO results(id,red,blue,winner) SELECT id,host,guest,? FROM duels WHERE id=? AND revision=? AND ranked=1')
      .bind(data.game.result.winner??-1,row.id,row.revision));
  }
  statements.push(db.prepare('UPDATE duels SET guest=?,revision=revision+1,state=?,expires=?,ranked=?,deadline=? WHERE id=? AND revision=?')
    .bind(guest,JSON.stringify(data),now+lifetime,ranked,ranked===1?data.until:0,row.id,row.revision));
  const result=statements.length===1?await statements[0].run():(await db.batch(statements)).at(-1);
  return result.meta.changes===1;
}
async function resolveDue(db,now,player){
  const due=player?
    db.prepare('SELECT * FROM duels WHERE ranked=1 AND deadline<=? AND (host=? OR guest=?)').bind(now,player,player):
    db.prepare('SELECT * FROM duels WHERE ranked=1 AND deadline<=? ORDER BY deadline LIMIT 24').bind(now);
  for(const row of (await due.all()).results){
    const data=JSON.parse(row.state);
    if(timeout(data,now))await saveRoom(db,row,data,row.guest,now);
  }
}
async function ladder(db,hash,now){
  await resolveDue(db,now);
  const rows=await db.prepare(`WITH games AS (
    SELECT red AS player, winner=0 AS won, winner=-1 AS draw FROM results
    UNION ALL SELECT blue, winner=1, winner=-1 FROM results
  ), totals AS (
    SELECT player,COUNT(*) AS played, SUM(won) AS wins, SUM(draw) AS draws, SUM(3*won+draw) AS points
    FROM games GROUP BY player
  ), places AS (
    SELECT ROW_NUMBER() OVER (ORDER BY points DESC,wins DESC,played ASC,player ASC) AS place,* FROM totals
  ) SELECT * FROM places WHERE place<=50 OR player=? ORDER BY place`).bind(hash).all();
  return reply({name:alias(hash),rows:rows.results.map(({player,...entry})=>({...entry,name:alias(player),mine:player===hash}))});
}
async function arena(db,m,now){
  if(!key(m.token))return error('invalid');
  const hash=await digest(m.token);
  if(m.op==='ladder')return ladder(db,hash,now);
  if(!roomId(m.ticket))return error('invalid');
  const active=db.prepare('SELECT id,host FROM duels WHERE ranked=1 AND (host=? OR guest=?) LIMIT 1').bind(hash,hash);
  if(m.op==='cancel'){
    const [,current]=await db.batch([
      db.prepare('INSERT INTO seekers(ticket,player,seen,cancelled) VALUES(?,?,?,1) ON CONFLICT(ticket) DO UPDATE SET cancelled=1,seen=excluded.seen WHERE player=excluded.player').bind(m.ticket,hash,now),
      active
    ]);
    const row=current.results[0];
    return reply(row?{id:row.id,side:row.host===hash?0:1}:{cancelled:true});
  }
  // Recover a match if a response was lost, without re-entering the queue.
  const current=await active.first();
  if(current){
    await resolveDue(db,now,hash);
    return reply({id:current.id,side:current.host===hash?0:1});
  }
  if(m.initial)await resolveDue(db,now);
  const id=crypto.randomUUID().replaceAll('-','').slice(0,24);
  const side=crypto.getRandomValues(new Uint8Array(1))[0]%2;
  const data=initRoom(60);
  data.until=now+setupTime;data.ranked=true;
  const cutoff=now-searchLease;
  // D1 serializes the whole batch. Only a live, distinct second key is
  // eligible. Consume both tickets before another pairing can observe them.
  const batch=await db.batch([
    db.prepare('DELETE FROM seekers WHERE seen<?').bind(now-90000),
    db.prepare('DELETE FROM duels WHERE expires<=? AND ranked<>1').bind(now),
    db.prepare(`INSERT INTO seekers(ticket,player,seen) VALUES(?,?,?)
      ON CONFLICT(ticket) DO UPDATE SET seen=excluded.seen
      WHERE player=excluded.player AND cancelled=0 AND seen<excluded.seen-4000`).bind(m.ticket,hash,now),
    db.prepare(`INSERT INTO duels(id,host,guest,invitation,revision,state,expires,ranked,deadline)
      SELECT ?, CASE WHEN ?=0 THEN ? ELSE other.player END, CASE WHEN ?=1 THEN ? ELSE other.player END,
        'ranked',1,?,?,1,?
      FROM seekers other
      WHERE other.cancelled=0 AND other.seen>=? AND other.player<>?
        AND EXISTS(SELECT 1 FROM seekers WHERE ticket=? AND player=? AND cancelled=0)
        AND NOT EXISTS(SELECT 1 FROM duels WHERE ranked=1 AND (host IN (?,other.player) OR guest IN (?,other.player)))
        AND (SELECT count(*) FROM duels)<2000
      ORDER BY random() LIMIT 1`).bind(id,side,hash,side,hash,JSON.stringify(data),now+lifetime,data.until,cutoff,hash,m.ticket,hash,hash,hash),
    db.prepare(`UPDATE seekers SET cancelled=1 WHERE cancelled=0 AND player IN
      (SELECT host FROM duels WHERE id=? UNION ALL SELECT guest FROM duels WHERE id=?)`).bind(id,id),
    active,
    db.prepare('SELECT cancelled FROM seekers WHERE player=? AND ticket=?').bind(hash,m.ticket),
    db.prepare('SELECT COUNT(*) AS n FROM duels WHERE expires>? OR ranked=1').bind(now)
  ]);
  const match=batch[5].results[0];
  if(match)return reply({id:match.id,side:match.host===hash?0:1});
  if(!batch[6].results[0]||batch[6].results[0].cancelled)return reply({cancelled:true});
  if(batch[7].results[0].n>=2000)return error('full',409);
  return reply({waiting:true,name:alias(hash)});
}

// Rooms only serve public game state and the authenticated player's own ranks.
const versionPath='/v1/duell';
const client='https://42tank.github.io/bannerwacht/';
const lifetime=86400000;
const roomId=x=>typeof x==='string'&&/^[a-f0-9]{24}$/.test(x);
const key=x=>typeof x==='string'&&/^[a-f0-9]{48}$/.test(x);
async function digest(t){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t));
  return [...new Uint8Array(bytes)].map(c=>c.toString(16).padStart(2,'0')).join('');
}
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','X-Content-Type-Options':'nosniff'};
const reply=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers});
const error=(code,status=400)=>reply({error:code},status);
function initRoom(clock,round=1){
  return {game:fresh({mode:'online',clock}),ready:[false,false],repeat:[false,false],until:0,round};
}
function snapshot(data,side,joined,revision,now,known){
  const {game:g,ready,repeat,until,round}=data;
  const left=until?Math.max(0,until-now):g.clock*1000;
  if(known===revision)return {same:true,revision,left};
  const shown=g.phase==='over';
  const board=g.board.map(p=>!p||p.s===side||shown?p:
     {s:p.s,r:p.seen?p.r:null,moved:p.moved,seen:p.seen});
  const moves=g.moves.map(m=>m.s===side||m.known||shown?m:{...m,rank:null});
  const trace=[null,null];trace[side]=g.trace[side];
  return {revision,side,joined,ready,repeat,round,left,duo:data.duo||null,game:{...g,left,board,trace,moves,turn:g.phase==='setup'?side:g.turn,remaining:[counts(g,0),counts(g,1)]}};
}
function setArmy(g,side,line){
  if(!Array.isArray(line)||line.length!==40)return false;
  const q=quantities.slice();
  for(let k=0;k<40;k++){
    const r=line[k],i=(side===0?60:0)+k;
    if(!Number.isInteger(r)||r<0||r>=q.length||--q[r]<0)return false;
    g.board[i]={s:side,r,id:i,moved:false,seen:false};
  }
  return g.board.some((p,i)=>p?.s===side&&targets(g,i).length);
}
async function room(db,m,now){
  if(!roomId(m?.id)||!key(m?.token))return error('invalid');
  const hash=await digest(m.token);
  const wantsSeat=m.op==='join'||m.op==='create';
  if(wantsSeat&&(!key(m.invite)||m.invite===m.token))return error('invalid');
  const invite=wantsSeat?await digest(m.invite):null;
  if(m.op==='create'){
    if(![0,30,60,120].includes(m.clock))return error('clock');
    const data=initRoom(m.clock);
    await resolveDue(db,now);
    await db.prepare('DELETE FROM duels WHERE expires <= ? AND ranked<>1').bind(now).run();
    const res=await db.prepare('INSERT OR IGNORE INTO duels(id,host,invitation,revision,state,expires) SELECT ?,?,?,1,?,? WHERE (SELECT COUNT(*) FROM duels)<2000').bind(m.id,hash,invite,JSON.stringify(data),now+lifetime).run();
    if(res.meta.changes)return reply(snapshot(data,0,false,1,now));
    const previous=await db.prepare('SELECT host FROM duels WHERE id=?').bind(m.id).first();
    if(previous?.host!==hash)return error('full',409);
  }
  // Optimistic, conditional writes serialize moves and simultaneous ready requests.
  for(let retry=0;retry<4;retry++){
    const row=await db.prepare('SELECT * FROM duels WHERE id=? AND expires>?').bind(m.id,now).first();
    if(!row)return error('expired',404);
    const data=JSON.parse(row.state),g=data.game;
    let guest=row.guest,side=row.host===hash?0:guest===hash?1:-1;
    let changed=false;
    if(m.op==='join'&&side===-1){
      if(invite!==row.invitation)return error('invalidLink',403);
      if(guest||g.phase!=='setup')return error('taken',409);
      guest=hash;side=1;changed=true;
    }
    if(side===-1)return error('denied',403);
    if(row.ranked)data.duo=[alias(row.host),alias(row.guest)];
    if(timeout(data,now)){
      changed=true;
    }else if(!['sync','create','join'].includes(m.op)){
      if(m.round!==data.round)return error('stale',409);
      switch(m.op){
        case 'ready':
          if(g.phase!=='setup'||data.ready[side])return error('stale',409);
          if(!setArmy(g,side,m.army))return error('army');
          data.ready[side]=true;changed=true;
          if(guest&&data.ready.every(Boolean)){
            ready(g);data.until=g.clock?now+g.clock*1000:0;
          }
          break;
        case 'move':
          if(g.phase!=='play'||g.turn!==side||g.moves.length!==m.ply)return error('stale',409);
          if(!Number.isInteger(m.a)||!Number.isInteger(m.b)||m.a<0||m.a>99||m.b<0||m.b>99)return error('illegal');
          if(!step(g,m.a,m.b))return error('illegal');
          if(g.phase==='play')data.until=g.clock?now+g.clock*1000:0;
          else data.until=0;
          changed=true;break;
        case 'leave':
          if(g.phase!=='over'){
            if(!guest){
              const d=await db.prepare('DELETE FROM duels WHERE id=? AND revision=?').bind(m.id,row.revision).run();
              if(!d.meta.changes)continue;
              return reply({closed:true});
            }
            finish(g,1-side,g.phase==='play'?'resign':'left');data.until=0;changed=true;
          }
          break;
        case 'again':
          if(row.ranked||g.phase!=='over'||!guest||['left','resign'].includes(g.result?.why))return error('stale',409);
          data.repeat[side]=true;changed=true;
          if(data.repeat.every(Boolean))Object.assign(data,initRoom(g.clock,data.round+1));
          break;
        default:return error('invalid');
      }
    }
    if(!changed)return reply(snapshot(data,side,!!guest,row.revision,now,m.op==='sync'?m.revision:-1));
    if(await saveRoom(db,row,data,guest,now))return reply(snapshot(data,side,!!guest,row.revision+1,now));
  }
  return error('stale',409);
}
export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
    if(request.method==='GET'&&url.pathname==='/')return Response.redirect(client,302);
    if(url.pathname!==versionPath||request.method!=='POST')return error('route',404);
    if(+request.headers.get('content-length')>2048)return error('invalid',413);
    let m;
    try{
      const payload=await request.text();if(payload.length>2048)return error('invalid',413);
      m=JSON.parse(payload);
    }catch{return error('invalid')}
    try{
      if(['search','cancel','ladder'].includes(m?.op))return await arena(env.DB,m,Date.now());
      return await room(env.DB,m,Date.now());
    }catch{return error('retry',503)}
  }
};
