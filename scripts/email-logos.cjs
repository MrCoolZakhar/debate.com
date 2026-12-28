const {createRequire}=require('module');const r=createRequire('/Users/peterzakhar/debate.com/');const sharp=r('sharp'),fs=require('fs'),crypto=require('crypto');
const env=Object.fromEntries(fs.readFileSync('/Users/peterzakhar/debate.com/.env.local','utf8').split('\n').filter(l=>/^[A-Z]/.test(l)).map(l=>[l.slice(0,l.indexOf('=')),l.slice(l.indexOf('=')+1).replace(/^"|"$/g,'').trim()]));
const U=env.NEXT_PUBLIC_SUPABASE_URL,K=env.NEXT_PUBLIC_SUPABASE_ANON_KEY||env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;const H={apikey:K,Authorization:'Bearer '+K};
(async()=>{const t=new Date().toISOString().slice(0,10);
const rows=await (await fetch(`${U}/rest/v1/conferences?select=id,logo_url&is_public=eq.true&listed_by=eq.organiser&start_date=gte.${t}&logo_url=ilike.*.webp*&limit=1000`,{headers:H})).json();
const out=[];let solid=0,fail=[];
const work=async c=>{const src=c.logo_url.split('?')[0];if(!src.startsWith(U)){fail.push('ext '+src);return}
 try{const b=Buffer.from(await (await fetch(src)).arrayBuffer());const s=await sharp(b).stats();if(s.isOpaque){solid++;return}
 const png=await sharp(b).resize(256,256,{fit:'contain',background:{r:255,g:255,b:255,alpha:1}}).flatten({background:'#fff'}).png({palette:true,quality:90}).toBuffer();
 const p=`session-documents/email-assets/logos/${c.id}-${crypto.createHash('md5').update(src).digest('hex').slice(0,8)}.png`;
 const q=await fetch(`${U}/storage/v1/object/${p}`,{method:'POST',headers:{...H,'Content-Type':'image/png','cache-control':'max-age=31536000'},body:png});
 if(!q.ok){const e=await q.text();if(!/exist|Duplicate/i.test(e)){fail.push(q.status+' '+e.slice(0,90));return}}
 out.push([src,`${U}/storage/v1/object/public/${p}`,png.length])}catch(e){fail.push(c.id+' '+e.message)}};
const q=[...rows];await Promise.all([...Array(6)].map(async()=>{while(q.length)await work(q.pop())}));
fs.writeFileSync('/private/tmp/claude-501/s/731714809588/scratchpad/logos.json',JSON.stringify(out));
console.log({rows:rows.length,transparent:out.length,solid,fail:fail.slice(0,5),nfail:fail.length,kb:Math.round(out.reduce((a,x)=>a+x[2],0)/1024)});})();
