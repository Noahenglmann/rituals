const fs=require('fs');
const bank=[];const seen=new Set();
for(const line of fs.readFileSync('tools/clues.txt','utf8').split('\n')){const [w,c]=line.split('|');if(!w||!c)continue;const W=w.trim().toUpperCase();if(seen.has(W)||!/^[A-Z]{3,9}$/.test(W))continue;seen.add(W);bank.push({w:W,q:c.trim()})}
let seed=1218;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
const use={};const N=8;
function gen(){
  for(let attempt=0;attempt<200;attempt++){
    const g=Array.from({length:N},()=>Array(N).fill(null));const placed=[];
    const order=bank.slice().sort((a,b)=>((use[a.w]||0)-(use[b.w]||0))||(rnd()-0.5));
    const first=order.find(x=>x.w.length>=5&&x.w.length<=7);
    const fr=Math.floor(N/2),fc=Math.floor((N-first.w.length)/2);
    put(g,first.w,fr,fc,0);placed.push({...first,r:fr,c:fc,d:0});
    for(let pass=0;pass<3;pass++){
      for(const cand of order){
        if(placed.length>=10)break;
        if(placed.some(p=>p.w.includes(cand.w)||cand.w.includes(p.w)))continue;
        const opts=[];
        for(let r=0;r<N;r++)for(let c=0;c<N;c++)for(const d of [0,1]){const x=fits(g,cand.w,r,c,d);if(x>0)opts.push([r,c,d,x])}
        if(!opts.length)continue;
        opts.sort((a,b)=>b[3]-a[3]||rnd()-0.5);
        const [r,c,d]=opts[0];put(g,cand.w,r,c,d);placed.push({...cand,r,c,d});
      }
    }
    if(process.env.DBG)console.error('placed',placed.length);
    if(placed.length<7)continue;
    // crop
    let r0=N,r1=0,c0=N,c1=0;for(let r=0;r<N;r++)for(let c=0;c<N;c++)if(g[r][c]){r0=Math.min(r0,r);r1=Math.max(r1,r);c0=Math.min(c0,c);c1=Math.max(c1,c)}
    if(r1-r0>7||c1-c0>7)continue;
    for(const p of placed)use[p.w]=(use[p.w]||0)+1;
    const rows=[];for(let r=r0;r<=r1;r++){let s='';for(let c=c0;c<=c1;c++)s+=g[r][c]||'.';rows.push(s)}
    return {g:rows,w:placed.map(p=>({w:p.w,q:p.q,r:p.r-r0,x:p.c-c0,d:p.d?"D":"A"}))};
  }
  throw new Error('fail');
}
function put(g,w,r,c,d){for(let i=0;i<w.length;i++){g[r+(d?i:0)][c+(d?0:i)]=w[i]}}
function at(g,r,c){return r>=0&&c>=0&&r<N&&c<N?g[r][c]:null}
function fits(g,w,r,c,d){
  const dr=d?1:0,dc=d?0:1;const er=r+dr*(w.length-1),ec=c+dc*(w.length-1);
  if(er>=N||ec>=N)return 0;
  if(at(g,r-dr,c-dc)||at(g,er+dr,ec+dc))return 0;
  let cross=0;
  for(let i=0;i<w.length;i++){const rr=r+dr*i,cc=c+dc*i;const ch=g[rr][cc];
    if(ch){if(ch!==w[i])return 0;cross++;}
    else{ // perpendicular neighbors must be empty
      if(at(g,rr+dc,cc+dr)||at(g,rr-dc,cc-dr))return 0;}
  }
  if(cross===0||cross===w.length)return 0;
  return cross;
}
// Fix placed-object: we used p.c for clue; store col separately
const puzzles=[];
for(let i=0;i<110;i++){puzzles.push(gen())}
fs.writeFileSync('content/js/cross-data.js','/* Daily mini crosswords from START. g = grid rows (. = block), w = words {w,q:clue,r,x,d}. */\nwindow.CROSS={START:"2026-12-01",P:'+JSON.stringify(puzzles)+'};\n');
console.log(puzzles[0].g.join('\n'));console.log(puzzles[0].w);
const counts=Object.values(use);console.log('distinct',Object.keys(use).length,'max use',Math.max(...counts));
