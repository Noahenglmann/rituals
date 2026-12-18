const W=require('wordlist-english');
const keys=['english/10','english/20','english/35','english/american/10','english/american/20','english/american/35','english/40'];
const pool=new Set();
for(const k of keys) for(const w of W[k]) if(/^[a-z]{4,}$/.test(w)&&!w.includes('s')) pool.add(w);
const bad=new Set(['nigger','nigga','fuck','shit','cunt','dick','cock','rape','raped','rapist','whore','slut','penis','vagina','fart','damn','hell','kill','killed','dead','death','died','porn','bitch','anal','anus','tits','titty','crap','piss','retard','retarded','fag','faggot','dildo','boob','boobs','nazi','hitler','bomb','murder','corpse','gonna','lemme','gimme','kilning','dammed','wanna','gotta']);
const words=[...pool].filter(w=>!bad.has(w));
const letters=w=>[...new Set(w)].sort().join('');
const pangrams=words.filter(w=>new Set(w).size===7);
const sets=[...new Set(pangrams.map(letters))];
let seed=7; const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
for(let i=sets.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[sets[i],sets[j]]=[sets[j],sets[i]]}
const out=[];const usedSets=new Set();
for(const set of sets){
  if(out.length>=110)break;
  const L=new Set(set);
  const cand=words.filter(w=>[...w].every(c=>L.has(c)));
  let best=null;
  for(const center of set){
    const ans=cand.filter(w=>w.includes(center));
    const n=ans.length; if(n<18||n>55)continue;
    const sc=Math.abs(n-32);
    if(!best||sc<best.sc)best={center,ans,sc};
  }
  if(!best)continue;
  out.push({c:best.center,l:set.replace(best.center,''),w:best.ans.sort()});
}
console.log(out.length, out.slice(0,3).map(p=>p.c+p.l+' '+p.w.length+' '+p.w.slice(0,12).join(',')).join('\n'));
require('fs').writeFileSync('content/js/hive-data.js','/* Honeycomb puzzles, one per day from START. c = center letter, l = outer letters, w = accepted words. */\nwindow.HIVE={START:"2026-12-01",P:'+JSON.stringify(out.slice(0,110))+'};\n');
