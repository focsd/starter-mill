import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const js=path.join(path.dirname(fileURLToPath(import.meta.url)),'..','src','starter_mill','js');
async function sandbox(fn){
  const home=await mkdtemp(path.join(tmpdir(),'mill-'));
  const run=(file,args,input)=>spawnSync(process.execPath,[path.join(js,file),...args],{input,encoding:'utf8',timeout:20000,env:{...process.env,STARTER_MILL_HOME:home}});
  try{return await fn({home,run});}finally{await rm(home,{recursive:true,force:true});}
}

test('install, doctor and uninstall leave nothing behind',()=>sandbox(async({home,run})=>{
  assert.equal(run('starter-mill.mjs',['doctor']).status,1);
  const install=run('starter-mill.mjs',['install','--yes','--agents','all']);
  assert.equal(install.status,0,install.stderr);
  const doctor=run('starter-mill.mjs',['doctor','--agents','all']);
  assert.equal(doctor.status,0,doctor.stdout);
  assert.doesNotMatch(doctor.stderr,/DeprecationWarning/);
  assert.equal(run('starter-mill.mjs',['uninstall','--yes','--agents','all']).status,0);
  assert.deepEqual(await readdir(home),[]);
}));

test('a greeting gets guidance that names no missing command',()=>sandbox(async({home,run})=>{
  const hook=run('hook.mjs',['--provider','claude'],JSON.stringify({prompt:'Hello, let us begin'}));
  assert.match(hook.stdout,/initialization workflow/);
  assert.doesNotMatch(hook.stdout,/begin --dir/);
  assert.equal(run('starter-mill.mjs',['install','--yes']).status,0);
  assert.doesNotMatch(await readFile(path.join(home,'.claude','skills','project-begin','SKILL.md'),'utf8'),/begin --dir/);
}));

test('nothing changes without --yes, and an unknown agent is rejected',()=>sandbox(async({home,run})=>{
  assert.equal(run('starter-mill.mjs',['install']).status,0);
  assert.deepEqual(await readdir(home),[]);
  assert.match(run('starter-mill.mjs',['doctor','--agents','nope']).stderr,/Unknown agent/);
}));
