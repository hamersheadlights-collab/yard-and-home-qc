{
const $=i=>document.getElementById(i),T=['Tree removal','Concrete','Landscaping','Gutters'];let key='';
const el=(t,x,c)=>{const e=document.createElement(t);if(x!=null)e.textContent=x;if(c)e.className=c;return e};
const ST={trial:'Free leads',waiting:'Free leads used. Waiting for you to start their plan',active:'On a plan',paused:'Paused'},LS={held:'Waiting for a company',sent:'Sent',expired:'No company found',duplicate:'Repeat, not sent'};
$('trades').append(...T.map((t,i)=>{const l=el('label'),b=el('input');b.type='checkbox';b.value=t;b.id='t'+i;l.append(b,t);return l}));
const call=async body=>{const r=await fetch('/api/admin',{method:body?'POST':'GET',headers:{Authorization:'Bearer '+key,...(body?{'Content-Type':'application/json'}:{})},body:body&&JSON.stringify(body)});const d=await r.json().catch(()=>({error:'Something went wrong. Try again.'}));if(!r.ok)throw Error(d.error||'Something went wrong. Try again.');draw(d)};
let busy=false;const run=async(body,ok)=>{if(busy)return false;busy=true;$('msg').textContent='Working…';try{await call(body);$('msg').textContent=ok||'';return true}catch(e){$('msg').textContent=e.message;scrollTo(0,0);return false}finally{busy=false}};
const contact=l=>{const p=el('p',l.name+', '),t=el('a',l.phone.replace(/^(\d{3})(\d{3})(\d{4})$/,'$1-$2-$3'));t.href='tel:'+l.phone;p.append(t);if(l.email){const m=el('a',l.email);m.href='mailto:'+l.email;p.append(', ',m)}return p};
const clear=()=>{$('co').reset();$('id').value='';$('ft').textContent='Add a company'};
function draw(d){$('login').hidden=true;$('app').hidden=false;
$('cos').replaceChildren(...(d.emailReady?[]:[el('p','Emails are off until RESEND_API_KEY is set in Netlify. Leads will wait here.','msg')]),...(d.companies.length?d.companies.map(c=>{const b=el('div',null,'co'),a=el('div',null,'acts');b.append(el('h3',c.name),el('p',ST[c.status]+'. '+c.left+' leads left now, '+c.total+' sent in total.'),el('p',c.trades.join(', ')+' in '+(c.zips.length?c.zips.join(', '):'all ZIP codes')),el('p',c.email+', '+c.phone),a);
const add=(t,f)=>{const x=el('button',t,'sm');x.type='button';x.onclick=f;a.append(x)};
if(c.status!=='active'&&!(c.status==='paused'&&c.planStart))add('Start plan',()=>run({action:'start',id:c.id},c.name+' is on a plan.'));
if(c.status==='trial'||c.status==='active')add('Pause',()=>run({action:'pause',id:c.id},c.name+' is paused.'));if(c.status==='paused')add('Resume',()=>run({action:'resume',id:c.id},c.name+' is getting leads again.'));
add('Edit',()=>{for(const k of['id','name','phone','email','monthly'])$(k).value=c[k];$('zips').value=c.zips.join(', ');T.forEach((t,i)=>$('t'+i).checked=c.trades.includes(t));$('ft').textContent='Edit '+c.name;$('name').focus()});
let sure=0;const x=el('button','Remove','sm');x.type='button';x.onclick=()=>{if(sure++)run({action:'remove',id:c.id},c.name+' was removed.');else x.textContent='Press again to remove'};a.append(x);return b}):[el('p','No companies yet. Add the first one below.')]));
$('leads').replaceChildren(...(d.leads.length?d.leads.map(l=>{const b=el('div',null,'co');b.append(el('h3',l.job+' in '+l.zip),el('p',LS[l.status]+(l.companyName?' to '+l.companyName:'')+'. '+new Date(l.at).toLocaleString()),contact(l),el('p',l.details));return b}):[el('p','No leads yet.')]))}
$('login').addEventListener('submit',e=>{e.preventDefault();key=$('key').value;run().then(ok=>{if(ok)$('key').value=''})});
$('co').addEventListener('submit',e=>{e.preventDefault();run({action:'save',company:{id:$('id').value,name:$('name').value,phone:$('phone').value,email:$('email').value,zips:$('zips').value,monthly:+$('monthly').value,trades:T.filter((t,i)=>$('t'+i).checked)}},'Saved.').then(ok=>ok&&clear())});
$('clear').onclick=clear}