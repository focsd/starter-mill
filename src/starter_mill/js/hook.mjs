#!/usr/bin/env node
// Provider-native, side-effect-free hook output. stdin: agent event JSON.
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {homedir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {matchWorkflow,WORKFLOWS,workflowContext} from './lib/workflows.mjs';
const provider=process.argv.includes('--provider')?process.argv[process.argv.indexOf('--provider')+1]:'codex';
let raw=''; for await(const chunk of process.stdin){raw+=chunk;if(raw.length>64000)break;}
let event={};try{event=JSON.parse(raw);}catch{}
let registry=WORKFLOWS;
try{
  const userDir=process.env.STARTER_MILL_HOME||homedir();
  const c=JSON.parse(await readFile(path.join(userDir,'.starter-mill','workflows.json'),'utf8'));
  if(Array.isArray(c.workflows)&&c.workflows.every(w=>typeof w.id==='string'&&Array.isArray(w.phrases)&&w.phrases.every(p=>typeof p==='string')))registry=c.workflows;
}catch{}
const workflow=matchWorkflow(event.prompt,registry);
const hasGenerator=existsSync(new URL('./lib/bootstrap.mjs',import.meta.url));
const text=workflow?workflowContext(workflow,hasGenerator?fileURLToPath(new URL('./starter-mill.mjs',import.meta.url)):null):'';
if(provider==='claude'){
  console.log(JSON.stringify(text?{hookSpecificOutput:{hookEventName:'UserPromptSubmit',additionalContext:text}}:{}));
}else if(provider==='gemini'){
  console.log(JSON.stringify(text?{hookSpecificOutput:{hookEventName:'BeforeAgent',additionalContext:text}}:{}));
}else{
  console.log(JSON.stringify(text?{hookSpecificOutput:{hookEventName:'UserPromptSubmit',additionalContext:text}}:{}));
}
