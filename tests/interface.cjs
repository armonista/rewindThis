const { chromium }=require("playwright");
const os=require('node:os');
const assert=require("node:assert");
(async()=>{
const browser=await chromium.launch({channel:'msedge',headless:true});
try{
const p=await browser.newPage({viewport:{width:1366,height:1050}}),errors=[];
p.setDefaultTimeout(5000);
p.on("pageerror",e=>errors.push(e.message));
const shot=async (name)=>{if(process.env.REWIND_SHOTS)await p.screenshot({path:os.tmpdir()+'/rewind-'+name+'.png',fullPage:true})};
const click=sel=>p.locator(sel).first().click();
const has=async s=>p.locator('main :is(h1,h2,h3,p,span,strong,div.over,td):visible').filter({hasText:s}).first().waitFor();
await p.goto('http://127.0.0.1:8787/');await has("The wrong burger");await shot('lab');
await click('#replay'); await has('Intent restored');await shot('repair');
await p.selectOption('#case','3');await has('Two errors in one cart');await click('#search');await has('Intent restored');await has('Planner + Tool call');
const download=p.waitForEvent('download');await click('#export');assert.ok((await download).suggestedFilename().endsWith('.json'));await click('#custom');await click('#generate');await has('Intent matched');
await click('[data-tab="1"]');await click('#newgame');await click('[data-test="2"]');await has("Evidence");await shot('game');await click('[data-guess]');await has('Round complete');
await click('[data-tab="2"]');await has('81.9%');await shot("bench");await click('[data-signal="1"]');await has("53.5%");
await click('[data-tab="3"]');if(process.env.REWIND_LIVE){await click('#run');await p.locator('code').first().waitFor({timeout:95000});await shot("llm")}
await click('[data-tab="0"]');await p.selectOption('#case','0');await has('The wrong burger');
await p.setViewportSize({width:410,height:910});await shot('mobile');
for(let w of [360,390,768,980]){await p.setViewportSize({width:w,height:900});for(let i=0;i<4;i++){await click('[data-tab="'+i+'"]');let overflow=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth);if(overflow)errors.push('overflow '+w+' '+i)}}
await p.setViewportSize({width:665,height:850});await click('[data-tab="0"]');await click('#mode');await shot('dark');await click('#mode');
assert.deepStrictEqual(errors,[]);console.log("All interface checks passed.");
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
