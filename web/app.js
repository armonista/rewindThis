'use strict';
const $=id=>document.getElementById(id);
const icons={
help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 2.83q-1 .4-1 2M12 17h.01',
moon:'M20.8 14A9 9 0 0 1 10 3a9 9 0 1 0 10.8 11Z',sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5',
lab:'M2 12h4l3-9 5 18 3-9h5',target:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 12h.01',
chart:'M4 19V9m8 10V4m8 15v-6',chip:'M4 5h16v14H4zM8 2v3m8-3v3M8 19v3m8-3v3M1 9h3m-3 6h3m16-6h3m-3 6h3M9 9h6v6H9z',
add:'M12 5v14M5 12h14',down:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',undo:'M4 10a8 8 0 1 1 1.6 7M4 4v6h6',close:'M6 6l12 12M6 18 18 6',check:'M4 12l5 5L20 6',search:'M18 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M16 15l5 6',
0:'M9 6a3 3 0 1 1 6 0v5a3 3 0 0 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6',
1:'M2 5h12M8 2v3m4 0q-1 9-9 12M5 9q2 4 6 6m1 6 5-12 5 12m-8-4h6',
2:'M4 6c0-4 16-4 16 0s-16 4-16 0v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0',
3:'M9 3h6v5H9zM2 16h6v5H2zm14 0h6v5h-6zM12 8v4M5 16v-4h14v4',
4:'M7 6l-5 6 5 6M17 6l5 6-5 6M14 3l-4 18',
5:'M10 4H5v16h14v-8M9 11l4 4 8-11'
};
const icon=k=>'<svg aria-hidden="true" class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[k]+'"/></svg>';
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const pct=x=>(x*100).toFixed(1)+'%';
const opt=(a,v)=>a.map((t,i)=>`<option value="${i}" ${i===v?'selected':''}>${esc(t)}</option>`).join('');
const btn=(id,k,t,style='primary')=>`<button id="${id}" class="${style}">${k!==null?icon(k):''}${t}</button>`;
const pill=(pass,yes,no)=>`<span class="pill ${pass?'good':'bad'}">${pass?yes:no}</span>`;
const budgets=v=>Array.from({length:8},(_,i)=>`<option ${v==i+3?'selected':''} value="${i+3}">${i+3} credits</option>`).join('');
const state={tab:0,query:{case:0},focus:1,rank:'linear',weak:false,budget:8,challenge:7};
let setup,trace,game,localAnswer,busy=false,loading=false,timer;
const pages=['Trace lab','Challenge','Benchmarks','Local LLM'];
function toast(t){clearTimeout(timer);$('toast').textContent=t;timer=setTimeout(()=>$('toast').textContent='',5300)}
async function api(path,obj){
 const r=await fetch('/api/'+path,obj?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(obj)}:{});
 const data=await r.json();if(!r.ok)throw Error(data.error||'Request failed');return data;
}
function theme(d){document.body.classList.toggle('dark',d);$('mode').innerHTML=icon(d?'sun':'moon');localStorage.setItem('rewind-dark',d?'yes':'no')}
function modal(title,body){
 $('dialog').innerHTML=`<div class="row"><h2>${title}</h2>${btn('close','close','','circle')}</div>`+body;
 $('close').setAttribute('aria-label','Close');$('dialog').showModal();
}
const options=['Compare the requested and recorded actions. Select each stage to see what it received and what it passed on.','The ranking uses noisy measurements. Try a repair by making a stage preserve the incoming intent. Replaying a later step cannot fix an earlier mistake.','Challenge hides one error. Spend credits on yes-or-no checks and compare your answer with a learned policy. Benchmarks shows its performance across budgets.','All traces are simulated. Only the optional Local LLM tab calls a real language model on this machine.'];
function wave(){
 let lines='';
 for(let j=0;j<48;j++){
 let d='',t=j/47;
 for(let x=0;x<=760;x+=4){
 const a=x/760, y=113+(67*Math.sin(a*8.8-4.7+t*2.9)+21*Math.sin(a*17+t*3.9))*Math.sin(.4+a*2.4)+(t-.5)*90;
 d+=(x?'L':'M')+x+','+y.toFixed(1)+' ';
 }
 lines+='<path d="'+d+'" stroke="url(#flow)" opacity="'+(.23+Math.abs(.5-t)*.89)+'"/>';
 }
 return '<svg class="wave" aria-hidden="true" viewBox="0 0 760 230" preserveAspectRatio="none" fill="none"><defs><linearGradient id="flow"><stop stop-color="#727eff"/><stop offset=".34" stop-color="#67f1ff"/><stop offset=".67" stop-color="#fee6ff"/><stop offset="1" stop-color="#ffa7e9"/></linearGradient></defs>'+lines+'</svg>';
}
const waves=wave();
function hero(k,title,body){return `<section class="hero">${waves}<div class="over">${k}</div><h2>${title}</h2>${body}</section>`}
async function update(q,focus=true){
 trace=await api('trace',q);state.query={...q,bypass:trace.bypass,search:false};
 if(focus){const arr=trace.prediction[state.rank].slice(1);state.focus=arr.indexOf(Math.max(...arr))}
 render();
}
function render(){
 $('tabs').innerHTML=pages.map((page,i)=>`<button data-tab="${i}" aria-pressed="${state.tab===i}" class="${state.tab===i?'on':''}">${icon(['lab','target','chart','chip'][i])}${page}</button>`).join('');
 $('main').innerHTML=[lab,challenge,bench,local][state.tab]();
}
function lab(){
 const t=trace,i=state.focus,st=setup.stages,query=state.query,custom=query.case==='custom',active=t.bypass.length>0,chosen=t.bypass.includes(i);
 const ranked=t.prediction[state.rank].map((p,j)=>({p,j})).sort((a,b)=>b.p-a.p);
 const path=st.map((s,j)=>`<button class="stage ${j===i?'on':''}" data-focus="${j}" aria-pressed="${j===i}"><em>0${j+1}</em><span class="stamp">${icon(j)}</span>${s}${t.bypass.includes(j)?'<span class="tick">'+icon('check')+'</span>':''}</button>`).join('');
 const ranks=ranked.map(({p,j},k)=>`<button class="rank ${k?'':'focus'}" data-rank="${j}"><span>${setup.metrics.labels[j]}</span><span class="track"><i style="width:${p*100}%"></i></span><b>${pct(p)}</b></button>`).join('');
 return `<div class="row top"><h1>Trace lab</h1><div class="group"><select aria-label="Choose incident" id="case">${opt(setup.scenarios,query.case)}${custom?'<option selected>Custom trace</option>':''}</select>${btn('custom','add','New trace')}</div></div>
 <section class="hero">${waves}<div class="row"><div class="over">${t.domain} &nbsp; / &nbsp; Simulation ${custom?'· '+t.seed:'0'+(query.case+1)}</div><span class="pill">${active?(t.restored?'Replay matched':'Replay failed'):(t.match?'Intent matched':'Intent mismatch')}</span></div>
 <h2>${esc(t.title)}</h2><p><span>Requested</span><b>${esc(t.request)}</b></p><p><span>${active?'Replayed':'Recorded'}</span><b>${esc((active?t.replay:t.original)[5].replace('Recorded  ·  ',''))}</b></p></section>
 <section class="panel"><div class="row"><h2>Execution trace</h2><div class="group">${active?btn('reset','undo','Reset','mini'):''}${btn('export','down','Export JSON','mini')}</div></div>
 <div class="path">${path}</div>
 ${active||query.search||t.probes?`<div class="extract"><div class="row wrap">${pill(t.restored,'Intent restored','Mismatch remains')}<strong>${t.bypass.map(j=>st[j]).join(' + ')} ${t.probes?'· '+t.probes+' trials':''}</strong></div><p class="small hint">Original result · ${esc(t.original[5])}</p><p class="small">Replay result · ${esc(t.replay[5])}</p></div>`:''}</section>
 <div class="grid"><section class="panel"><div class="row"><div class="group"><span class="stamp">${icon(i)}</span><h2>${st[i]}</h2></div><span class="pill">Stage 0${i+1} / 06</span></div>
 <div class="extract"><div class="over">Original input</div><strong>${esc(i?t.original[i-1]:t.request)}</strong><div class="line"></div><div class="over">Original output</div><strong>${esc(t.original[i])}</strong>
 ${active?`<div class="line"></div><div class="over">Replay output</div><strong class="signal">${esc(t.replay[i])}</strong>`:''}</div>
 <div class="tele">${['Latency ratio','Drift score','Uncertainty'].map((s,j)=>`<div><small>${s}</small><b>${t.telemetry[i][j].toFixed(2)}${j?'':'×'}</b></div>`).join('')}</div>
 <div class="group">${btn('replay','undo',chosen?'Remove repair':'Repair & replay')}${btn('search','search','Find smallest fix','sub')}</div>
 <p class="small spacer">A repair makes the selected stage preserve its input. Replay runs every later stage again.</p>
 </section>
 <section class="panel"><div class="row"><h2>Model ranking</h2><div class="toggle">${['linear','classes'].map((m,j)=>`<button class="${state.rank===m?'on':''}" data-model="${m}">${j?'Neural':'Linear'}</button>`).join('')}</div></div>
 <p class="small hint">Estimated cause from the original 18 measurements</p><div style="margin-top:9px">${ranks}</div>
 <div class="line"></div><div class="row wrap"><strong>Failure score &nbsp; ${pct(t.prediction.failure)}</strong><label class="inline small"><input id="weak" type="checkbox" ${query.weak?'checked':''}>Weaker signals</label></div><p class="small hint">The separate detector often flags healthy traces. Check the replay before trusting a score.</p></section></div>`;
}
function custom(){
 modal('Simulate a trace',`<p>Change the workload and insert up to two errors. Leave all stages unchecked for a healthy run.</p>
 <label for="domain">Workload</label><select class="full" id="domain">${opt(setup.domains,0)}</select>
 <label for="seed">Seed</label><input class="full" type="number" id="seed" min="1" max="999999" value="${Math.floor(Math.random()*99000)+100}">
 <h3>Faults</h3><div class="checks">${setup.stages.map((s,i)=>`<label class="inline"><input type="checkbox" value="${i}">${s}</label>`).join('')}</div><div class="spacer" id="warning"></div>${btn('generate','lab','Generate trace','full primary')}`);
}
function log(steps){
 return steps.length?'<ol class="steps">'+steps.map(s=>`<li>${setup.stages[s.stage]} · <b>${s.drift?'Already wrong':'Still correct'}</b> · ${setup.costs[s.stage]} credits</li>`).join('')+'</ol>':'<p class="spacer">No checkpoints inspected.</p>';
}
function challenge(){
 const done=game?.agent,st=setup.stages;
 const intro=`<div class="row top"><h1>Challenge</h1><div class="group"><select id="budget" aria-label="Next round budget">${budgets(state.challenge)}</select>${btn('newgame','target',game?'New round':'Start round')}</div></div>`;
 if(!game)return intro+hero('You vs. Q-learning','Find the first wrong step','<p>Six stages. One hidden error. A limited budget.</p>')+`<section class="panel"><h2>How to play</h2><ol class="steps"><li>Buy a check to learn whether a stage’s output is already wrong.</li><li>If it is wrong, the mistake began there or earlier. A correct result rules out that stage and everything before it.</li><li>Pick the stage that caused the failure. Compare your checks with the trained agent’s.</li></ol><p>The final output is known to be wrong, so checking it would add no information. Each round has exactly one lasting error.</p></section>`;
 if(done)return intro+hero('Round complete',game.correct?'You found the fault':'The fault got away',`<p>Actual cause · ${st[game.target]} &nbsp; / &nbsp; ${game.budget} credits available</p>`)+`<div class="grid equal">${[game,done].map((r,i)=>`<section class="panel"><div class="row"><h2>${i?'Q-learning':'Your investigation'}</h2>${pill(r.correct,'Correct','Missed')}</div><p class="spacer">Picked ${st[r.guess]} · Spent ${r.cost} credits</p>${log(r.steps)}${i&&!r.resolved?'<small>The agent guessed among the remaining possibilities.</small>':''}</section>`).join('')}</div>`;
 const [lo,hi,b]=game.state;
 return intro+hero('Active round · '+game.budget+' credits',b+' credits left',`<p>${hi-lo+1} possible stage${lo===hi?'':'s'} · ${game.available.length?'Check an output or make a guess.':'Choose your final answer.'}</p>`)+
 `<div class="grid"><section class="panel"><h2>Inspect an output</h2><p class="small hint">Already wrong means the error started here or earlier.</p><div class="checks spacer">${st.map((s,i)=>`<button class="plain" data-test="${i}" ${game.available.includes(i)?'':'disabled'}>${icon(i)}${s} · ${i===5?'Known':setup.costs[i]}</button>`).join('')}</div><div class="line"></div><h3>Where did the error start?</h3><div class="group spacer">${st.map((s,j)=>j>=lo&&j<=hi?`<button class="sub" data-guess="${j}">${s}</button>`:'').join('')}</div></section><section class="panel"><h2>Evidence</h2><p class="hint">Execution · Wrong</p>${log(game.steps)}</section></div>`;
}
function table(head,rows){return '<div class="scroll spacer"><table><thead><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function bench(){
 const m=setup.metrics,r=state.weak?m.weak:m.calendar;
 return `<div class="row top"><h1>Benchmarks</h1><div class="toggle"><button data-signal="0" class="${state.weak?'':'on'}">Calendar</button><button data-signal="1" class="${state.weak?'on':''}">Weaker signals</button></div></div>`+
 hero('Offline experiment · Synthetic data',pct(r.linear.accuracy)+' attribution accuracy','<p>Linear classifier · 5,000 held-out Calendar traces</p>')+
 `<div class="grid equal"><section class="panel"><h2>Which stage failed?</h2><p class="small hint">Seven classes, including healthy. Trained on 20,000 examples across four other workloads.</p>${table(['Model','Accuracy','Macro F1'],['majority','linear','mlp'].map((key,i)=>[['Majority','Linear','Neural network'][i],pct(r[key].accuracy),r[key].macro_f1.toFixed(3)]))}
 <details><summary>Linear confusion matrix</summary><p class="small hint">Rows show actual labels. Columns show predictions in the same order.</p>${table(['Label',...m.labels.map((_,i)=>i)],r.linear.matrix.map((row,i)=>[i+' '+m.labels[i],...row]))}</details>
 <div class="line"></div><h3>Binary failure detector</h3><div class="statgrid">${[['ROC AUC',r.auc.toFixed(3)],['Accuracy',pct(r.detection)],['False alarms',pct(r.false_positive)]].map(([k,v])=>`<div><small>${k}</small><strong>${v}</strong></div>`).join('')}</div><p class="small">False alarms are measured among 978 healthy traces at a 0.5 threshold. The weaker condition changes drift and uncertainty on the same examples.</p></section>
 <section class="panel"><div class="row wrap"><h2>Investigation policy</h2><select id="cost" aria-label="Evaluation budget">${budgets(state.budget)}</select></div><p class="small hint">3,000 single-fault trials per strategy and budget. Q-learning trained on 70,000 simulated episodes.</p>${table(['Strategy','Correct','Resolved','Avg. cost'],m.policy.filter(v=>v.budget===state.budget).map(v=>[v.strategy,pct(v.accuracy),pct(v.resolved),v.cost.toFixed(2)]))}
 <p class="spacer">Resolved means the checks narrowed the cause to one stage. Correct guesses also count toward accuracy.</p><div class="extract"><h3>Try a smaller budget</h3><p class="hint">Compare seven and eight credits. Which strategy spends the least to isolate the same number of faults?</p></div></section></div>`;
}
const defaults=['Order two cheese burgers.','Order two paneer burgers, no cheese.'];
let phrases=defaults.slice();
function local(){
 return `<div class="row top"><h1>Local LLM</h1><span class="pill">Ollama · qwen2.5:3b</span></div>`+
 hero('Live model experiment','Can a rewrite fix the order?','<p>Reference order · Two paneer burgers, no cheese</p>')+
 `<div class="grid equal"><section class="panel"><h2>Run a pair of prompts</h2><p class="small hint">The same model extracts the item and quantity twice. Only the input phrase changes.</p>
 ${phrases.map((p,i)=>`<label for="p${i}">${i?'Rewritten phrase':'Original phrase'}</label><textarea maxlength="300" rows="2" id="p${i}" ${loading?'disabled':''}>${esc(p)}</textarea>`).join('')}
 <div class="group spacer"><button class="primary" id="run" ${loading?'disabled':''}>${icon('chip')}${loading?'Running locally…':'Run comparison'}</button><button class="sub" id="hindi" ${loading?'disabled':''}>Try Hinglish</button></div>
 <p class="small spacer">Requires the local Ollama service and qwen2.5:3b. No account or cloud key is used by REWIND. Use fictional orders only.</p></section>
 <section class="panel"><h2>Raw model output</h2>${loading?'<p class="spacer">Waiting for both responses…</p>':Array.isArray(localAnswer)?localAnswer.map((o,i)=>`<div class="extract"><div class="row"><strong>${i?'Rewrite':'Original'}</strong>${pill(o.match,'Matches','Mismatch')}</div><p class="small">${esc(o.text)}</p><code>${esc(o.raw)}</code></div>`).join(''):'<p class="spacer">'+esc(localAnswer||'Run a comparison to see both JSON responses. An exact match needs the item paneer and quantity 2.')+'</p>'}
 <div class="line"></div><p>The model’s responses are separate from the simulator benchmark. One successful rewrite provides evidence for this pair only.</p></section></div>`;
}
document.addEventListener('input',e=>{if(['p0','p1'].includes(e.target.id))phrases[+e.target.id[1]]=e.target.value});
document.addEventListener('change',async e=>{
 try{const {id,value,checked}=e.target;
 if(id==='case')await update({case:+value});
 if(id==='weak')await update({...state.query,weak:checked},false);
 if(id==='cost'){state.budget=+value;render()}
 if(id==='budget')state.challenge=+value;
 }catch(err){toast(err.message)}
});
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b||busy)return;
 const d=b.dataset,id=b.id;busy=true;
 try{
 if(d.tab!==undefined){state.tab=+d.tab;render()}
 if(d.focus!==undefined||d.rank!==undefined){
 const i=d.rank!==undefined?d.rank-1:+d.focus;
 if(i<0)toast('Healthy means no stage changed the reference intent.');
 else {state.focus=i;render();if(innerWidth<760)document.querySelector('.grid').scrollIntoView({block:'start'})}
 }
 if(d.model){state.rank=d.model;render()}
 if(d.signal!==undefined){state.weak=!!+d.signal;render()}
 if(id==='info')modal('Investigating a failure',options.map(x=>'<p>'+x+'</p>').join(''));
 if(id==='close')$('dialog').close();
 if(id==='mode')theme(!document.body.classList.contains('dark'));
 if(id==='custom')custom();
 if(id==='generate'){
 const faults=[...$('dialog').querySelectorAll('input:checked')].map(el=>+el.value);
 const seed=+$('seed').value;
 if(faults.length>2||!Number.isInteger(seed)||seed<1||seed>999999){$('warning').textContent='Choose up to two faults and an integer seed from 1 to 999999.';return}
 await update({case:'custom',domain:setup.domains[+$('domain').value],seed,faults});$('dialog').close();
 }
 if(['search','reset','replay'].includes(id)){
 const stages=new Set(trace.bypass);if(stages.has(state.focus))stages.delete(state.focus);else stages.add(state.focus);
 await update({...state.query,search:id==='search',bypass:id==='replay'?[...stages]:[]},false);
 if(id==='search'&&trace.match)toast('This trace already matches the original intent.');
 }
 if(id==='export'){
 const a=document.createElement('a');a.download='rewind-'+trace.seed+'.json';
 a.href=URL.createObjectURL(new Blob([JSON.stringify({simulation:true,query:state.query,stages:setup.stages,labels:setup.metrics.labels,trace},null,2)],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
 }
 if(id==='newgame'||d.test!==undefined||d.guess!==undefined){
 game=await api('game',id==='newgame'?{action:'new',budget:state.challenge}:{action:d.test!==undefined?'check':'guess',stage:+(d.test??d.guess),token:game.token});render();
 }
 if(id==='hindi'){phrases=[defaults[0],'Do paneer burgers, cheese wala nahi.'];localAnswer=null;render()}
 if(id==='run'){
 loading=true;render();busy=false;
 try{localAnswer=await api('local',{original:phrases[0],corrected:phrases[1]})}catch(e){localAnswer=e.message}
 finally{loading=false;if(state.tab===3)render()}
 }
 }catch(err){toast(err.message)}finally{busy=false}
});
(async()=>{$('info').innerHTML=icon('help');theme(localStorage.getItem('rewind-dark')==='yes');setup=await api('start');await update(state.query)})().catch(e=>$('main').textContent='Lab unavailable. '+e.message);
