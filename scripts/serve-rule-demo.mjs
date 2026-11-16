// Keep the local fork's parent session alive, and serve the static demo if no matching server exists.
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { serveBuild } from '../web/test-server.mjs';
const cfg=JSON.parse(readFileSync('web/dist/config.json','utf8'));
let running=false;
try {
  const response=await fetch('http://localhost:8080/config.json',{signal:AbortSignal.timeout(2000)});
  const served=await response.json();
  if(served.registry!==cfg.registry||served.rpcs[0]!==cfg.rpcs[0]) throw new Error('Port8080 serves another site');
  running=true;
}catch(error){if(error.message==='Port8080 serves another site') throw error;}
if(!running) await serveBuild('web/dist',undefined,{port:8080});
console.log('Full local draft catalog: http://localhost:8080/ — keep this terminal open. Ctrl+C stops this demo session.');
setInterval(()=>{},60000);
let closing=false;
for(const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>{
  if(closing) return;
  closing=true;
  const save=spawn('node',['scripts/save-rule-demo.mjs'],{stdio:'inherit'});
  save.once('exit',()=>process.exit(0));
});
