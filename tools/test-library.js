// Checks moving, merging, failures and backups in throwaway folders: node tools/test-library.js
const L=require('../shell/library'),fs=require('fs'),path=require('path'),os=require('os'),assert=require('assert');
let n=0;
function mk(){const b=fs.realpathSync(fs.mkdtempSync(os.tmpdir()+'/lib-'));const u=b+'/user',d=b+'/Documents',T=b+'/Trash';[u,d,T].forEach(x=>fs.mkdirSync(x));
 fs.mkdirSync(d+'/Daily Writing');for(let i=1;i<=28;i++)fs.writeFileSync(`${d}/Daily Writing/2026-11-${String(i).padStart(2,'0')}.txt`,'Intention: x\n· · ·\npage '+i+' é✦ '.repeat(i*50));
 fs.writeFileSync(d+'/Daily Writing/2026-11-05-2.txt','second');fs.writeFileSync(u+'/bubsy-data.json',JSON.stringify({tarot:{a:1},n:42}));
 const opt={userData:u,documents:d,trash:async p=>{fs.renameSync(p,T+'/'+(n++)+path.basename(p))}};return{b,u,d,T,opt,l:L.create(opt)}}
const pages=l=>fs.readdirSync(l.writingDir()).filter(x=>x.endsWith('.txt')).length;
const t=async(name,f)=>{try{await f();console.log('ok  ',name)}catch(e){console.log('FAIL',name,e);process.exitCode=1}};
(async()=>{
await t('move to busy folder, then again, reopen',async()=>{const x=mk();const X=x.b+'/Stuff';fs.mkdirSync(X);fs.writeFileSync(X+'/other.txt','hi');const p=x.l.plan(X);assert.equal(p.kind,'new');assert.equal(p.dest,X+'/Rituals');const ev=[];const r=await x.l.move(p.dest,e=>ev.push(e));assert.equal(r.oldLeft,null);assert.equal(r.pages,29);assert.equal(pages(x.l),29);assert(!fs.existsSync(x.d+'/Daily Writing'));assert.equal(ev.at(-1).phase,'finish');assert(!fs.existsSync(p.dest+'/.rituals-moving'));
 const l2=L.create(x.opt);assert.equal(l2.loadStore().n,42);l2.saveStore({n:43});assert.equal(l2.plan(X).kind,'same');
 const Y=x.b+'/empty';fs.mkdirSync(Y);const q=l2.plan(Y);assert.equal(q.dest,Y);await l2.move(q.dest);assert.equal(l2.loadStore().n,43);assert.equal(pages(l2),29);assert(!fs.existsSync(X+'/Rituals'));assert(fs.existsSync(X+'/other.txt'));
 assert.throws(()=>l2.plan(Y+'/Daily Writing'),/already part/)});
await t('failures leave everything as it was',async()=>{const x=mk();const X=x.b+'/Ro';fs.mkdirSync(X);const before=fs.readdirSync(x.d+'/Daily Writing').length;
 for(const at of[3,20,31,45,59]){let c=0;const p=x.l.plan(X);await assert.rejects(x.l.move(p.dest,()=>{if(++c===at)throw Object.assign(new Error('x'),{code:'ENOSPC'})}));assert.equal(x.l.root(),null);assert.deepEqual(fs.readdirSync(X),[]);assert.equal(fs.readdirSync(x.d+'/Daily Writing').length,before)}
 // fails while putting in place
 const real=fs.renameSync;let k=0;fs.renameSync=(a,b)=>{if(a.includes('.rituals-moving')&&++k===10)throw Object.assign(new Error('io'),{code:'EIO'});return real(a,b)};try{await assert.rejects(x.l.move(X))}finally{fs.renameSync=real}assert.deepEqual(fs.readdirSync(X),[]);assert.equal(pages(x.l),before);
 // changed mid-copy
 let c=0;await assert.rejects(x.l.move(X,e=>{if(e.phase==='check'&&!c++)fs.writeFileSync(x.d+'/Daily Writing/2026-11-09.txt','edited')}),/changed/);assert.deepEqual(fs.readdirSync(X),[]);
 // config cannot be written
 fs.mkdirSync(x.u+'/library.json.tmp');await assert.rejects(x.l.move(X));assert.deepEqual(fs.readdirSync(X),[]);assert.equal(x.l.root(),null);fs.rmdirSync(x.u+'/library.json.tmp');
 await x.l.move(X);assert.equal(pages(x.l),before)});
await t('trash fails: moved, old kept and reported',async()=>{const x=mk();const l=L.create({...x.opt,trash:async()=>{throw 1}});const X=x.b+'/E';fs.mkdirSync(X);const r=await l.move(X);assert(r.oldLeft);assert.equal(pages(l),29);assert(fs.existsSync(x.d+'/Daily Writing/2026-11-01.txt'))});
await t('folder with data: merge keeps both; adopt uses theirs',async()=>{const x=mk(),X=x.b+'/Old';fs.mkdirSync(X+'/Daily Writing',{recursive:true});fs.writeFileSync(X+'/Daily Writing/2026-11-05.txt','THEIRS');fs.writeFileSync(X+'/Daily Writing/2025-01-01.txt','old');fs.writeFileSync(X+'/bubsy-data.json','{"n":1}');const p=x.l.plan(X);assert.equal(p.kind,'has');assert.equal(p.pages,2);
 // failing merge restores theirs
 const real=fs.renameSync;let k=0;fs.renameSync=(a,b)=>{if(a.includes('.rituals-moving')&&++k===29)throw Object.assign(new Error('io'),{code:'EIO'});return real(a,b)};try{await assert.rejects(x.l.move(X))}finally{fs.renameSync=real}assert.equal(fs.readFileSync(X+'/Daily Writing/2026-11-05.txt','utf8'),'THEIRS');assert.equal(fs.readdirSync(X+'/Daily Writing').length,2);
 await x.l.move(X);assert.equal(fs.readFileSync(X+'/Daily Writing/2026-11-05-3.txt','utf8'),'THEIRS');assert.equal(pages(x.l),31);assert.equal(x.l.loadStore().n,42);assert(fs.existsSync(X+'/bubsy-data (2).json'));
 const y=mk(),Z=y.b+'/Z';fs.cpSync(X,Z,{recursive:true});await y.l.adopt(y.l.plan(Z).dest);assert.equal(pages(y.l),31);assert(fs.existsSync(y.d+'/Daily Writing/2026-11-01.txt'));assert.equal(JSON.parse(fs.readFileSync(y.u+'/bubsy-data.json')).n,42)});
await t('drive unplugged: nothing remade, progress kept',async()=>{const x=mk(),X=x.b+'/Drive';fs.mkdirSync(X);await x.l.move(X);fs.renameSync(X,X+'-gone');assert.equal(x.l.state(),'missing');assert.throws(()=>x.l.ensureWritingDir());x.l.saveStore({n:99});assert(!fs.existsSync(X));fs.renameSync(X+'-gone',X);const l=L.create(x.opt);assert.equal(l.loadStore().n,99);assert.equal(JSON.parse(fs.readFileSync(X+'/bubsy-data.json')).n,99)});
await t('backup: copy, keep deleted, burn, offline burn, rebuild',async()=>{const x=mk(),X=x.b+'/L',B=x.b+'/B';fs.mkdirSync(X);fs.mkdirSync(B);await x.l.move(X);const i=await x.l.setBackup(B);const R=B+'/Rituals Backup';assert.equal(i.dir,R);assert.equal(fs.readdirSync(R+'/Daily Writing').length,29);assert.equal(fs.readdirSync(R+'/Earlier days').length,1);
 fs.writeFileSync(X+'/Daily Writing/2026-11-01.txt','new words');fs.rmSync(X+'/Daily Writing/2026-11-02.txt');await x.l.backup();assert.equal(fs.readFileSync(R+'/Daily Writing/2026-11-01.txt','utf8'),'new words');assert(fs.existsSync(R+'/Daily Writing/2026-11-02.txt'));
 fs.rmSync(X+'/Daily Writing/2026-11-03.txt');x.l.burned('2026-11-03.txt');await x.l.backup();assert(!fs.existsSync(R+'/Daily Writing/2026-11-03.txt'));
 fs.renameSync(B,B+'x');fs.rmSync(X+'/Daily Writing/2026-11-04.txt');x.l.burned('2026-11-04.txt');const m=await x.l.backup();assert.equal(m.state,'missing');assert(!fs.existsSync(B));fs.renameSync(B+'x',B);await x.l.backup();assert(!fs.existsSync(R+'/Daily Writing/2026-11-04.txt'));
 assert.throws(()=>x.l.plan(R),/backup folder/);await assert.rejects(x.l.setBackup(X),/inside/);assert.equal(x.l.backupInfo().dir,R);
 fs.rmSync(X,{recursive:true});const N=x.b+'/N';fs.mkdirSync(N);const l=L.create(x.opt);assert.equal(l.state(),'missing');await l.rebuild(l.plan(N).dest);assert.equal(l.state(),'ok');assert.equal(pages(l),27);assert.equal(l.loadStore().n,42)});
await t('backup only, default place',async()=>{const x=mk(),B=x.b+'/B';fs.mkdirSync(B);await x.l.setBackup(B);assert.equal(fs.readdirSync(B+'/Rituals Backup/Daily Writing').length,29);const y=mk();await y.l.setBackup(B);assert.equal(y.l.backupInfo().dir,B+'/Rituals Backup 2');
 await x.l.setBackup(x.d);assert.equal(x.l.root(),null)});
})();
