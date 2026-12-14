// Keep musical volume independent of short UI cues, including on iOS.
const key='bannerwacht-music-v1';
let saved;
try{saved=JSON.parse(localStorage.getItem(key))}catch{}
export const music={enabled:saved?.enabled??true,volume:saved?.volume??25};
let started=false,ctx,gain,source,loading=false;
const track=document.querySelector('#theme');
export function setMusic(enabled,volume,remember=false){
  music.enabled=!!enabled;music.volume=Math.min(100,Math.max(0,Number(volume)||0));
  if(remember){try{localStorage.setItem(key,JSON.stringify(music))}catch{}}
  const loudness=music.enabled?music.volume/100:0;
  if(gain)gain.gain.setTargetAtTime(loudness,ctx.currentTime,.045);
  else track.volume=loudness;
  if(!loudness||document.hidden){track.pause();return}
  if(!started||!track.paused||loading)return;
  loading=true;
  const done=()=>{loading=false};
  track.play().then(done).catch(done);
}
export function beginMusic(context){
  started=true;
  if(!music.enabled||!music.volume)return;
  if(!source&&context){
    try{
      ctx=context;gain=ctx.createGain();gain.gain.value=0;
      source=ctx.createMediaElementSource(track);source.connect(gain);gain.connect(ctx.destination);
      track.volume=1;
    }catch{gain=null}
  }
  if(ctx&&ctx.state!=='running')ctx.resume().catch(()=>{});
  setMusic(music.enabled,music.volume);
}
document.addEventListener('visibilitychange',()=>setMusic(music.enabled,music.volume));
window.addEventListener('pagehide',()=>track.pause());
window.addEventListener('pageshow',()=>setMusic(music.enabled,music.volume));
