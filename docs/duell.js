// The link only carries a one-use invitation. The two personal seat keys never enter it.
const endpoint='https://bannerwacht-duell.lastcrown5.chatgpt.site/v1/duell';
const prefix='bannerwacht-pvp-v1:';
const root=()=>location.origin+location.pathname;
const secure=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>x.toString(16).padStart(2,'0')).join('');
const messages={
 expired:'Dieses Duell ist abgelaufen oder wurde geschlossen.',
 taken:'Der zweite Platz ist bereits vergeben.',
 denied:'Dieser Zugang ist ungültig. Öffne das Spiel im ursprünglichen Browser.',
 invalidLink:'Der Einladungslink ist ungültig. Lass dir den vollständigen Link schicken.',
 full:'Momentan sind alle Plätze besetzt. Versuche es später erneut.',
 stale:'Die Partie wurde schon aktualisiert.',illegal:'Dieser Zug ist nicht erlaubt.',
 army:'Prüfe deine Aufstellung. Mindestens eine Figur muss ziehen können.',
 network:'Keine Verbindung zum Spielserver.',retry:'Der Spielserver ist vorübergehend nicht erreichbar.'
};
class DuelError extends Error{
  constructor(code){super(messages[code]||'Diese Anfrage ist nicht möglich.');this.code=code}
}
const read=k=>{try{return JSON.parse(localStorage.getItem(prefix+k))}catch{return null}};
function write(k,value){try{if(value==null)localStorage.removeItem(prefix+k);else localStorage.setItem(prefix+k,JSON.stringify(value));return true}catch{return false}}
export function parseLink(hash=location.hash){
  let match=hash.match(/^#duell=([a-f0-9]{24})\.([a-f0-9]{48})$/);
  if(match)return {type:'join',id:match[1],invite:match[2]};
  match=hash.match(/^#partie=([a-f0-9]{24})\.([01])$/);
  if(match)return {type:'resume',id:match[1],side:+match[2]};
  return /^#(duell|partie)=/.test(hash)?{type:'invalid'}:null;
}
export class Duel{
  constructor(id=secure(12),side=0,invite=secure(24),profileToken=null){
    this.id=id;this.side=side;this.invite=invite;
    this.slot=id+'.'+side;
    const saved=read(this.slot);
    this.token=profileToken||saved?.token||secure(24);this.invite=saved?.invite||invite;
    this.draft=saved?.draft;this.draftRound=saved?.draftRound;
    this.revision=0;this.round=1;this.ready=[false,false];this.repeat=[false,false];
    this.retry=0;this.pending=false;this.next=0;this.polling=false;
    this.seated=!!saved?.seated;
  }
  get share(){return root()+'#duell='+this.id+'.'+this.invite}
  get link(){return root()+'#partie='+this.slot}
  save(){
    const {token,invite,draft,draftRound,seated}=this;
    const ok=write(this.slot,{token,invite,draft,draftRound,seated,at:Date.now()});
    if(seated&&!this.finished)write('recent',this.slot);
    else if(read('recent')===this.slot)write('recent',null);
    return ok;
  }
  forget(){
    if(read('recent')===this.slot)write('recent',null);
    write(this.slot,null);
  }
  static recent(){
    const slot=read('recent');
    if(!slot||!/^([a-f0-9]{24})\.([01])$/.test(slot))return null;
    const data=read(slot);
    return data?.seated&&Date.now()-data.at<86400000?'#partie='+slot:null;
  }
  static cleanup(){
    try{
      for(const k of Object.keys(localStorage))if(k.startsWith(prefix)&&k!==prefix+'recent'){
        const data=read(k.slice(prefix.length));
        if(!data||Date.now()-data.at>172800000)localStorage.removeItem(k);
      }
    }catch{}
  }
  async request(op,args={}){
    const {id,token,round,revision}=this;
    const body=JSON.stringify({id,token,round,revision,op,...args,...(['create','join'].includes(op)?{invite:this.invite}:{})});
    const data=await post(body);
    if(!data.same&&!data.closed&&(data.side!==this.side||!Array.isArray(data.game?.board)))throw new DuelError('retry');
    return data;
  }
}
Duel.cleanup();

async function post(body,keepalive=false){
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),10500);
    try{
      const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body,signal:controller.signal,keepalive,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
      const data=await res.json();
      if(!res.ok||data.error)throw new DuelError(data.error||'retry');
      return data;
    }catch(e){if(e instanceof DuelError)throw e;throw new DuelError('network')}
    finally{clearTimeout(timeout)}
}

let profileId;
export function profile(){
  if(!profileId){
    const key='bannerwacht-forest-v1';
    try{profileId=localStorage.getItem(key)}catch{}
    if(!/^[a-f0-9]{48}$/.test(profileId)){
      profileId=secure(24);
      try{localStorage.setItem(key,profileId)}catch{}
    }
  }
  return profileId;
}
export const newTicket=()=>secure(12);
export const arena=(op,ticket,initial=false)=>post(JSON.stringify({op,token:profile(),ticket,initial}),op==='cancel');
