// The install, uninstall, doctor and phrases commands.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createInterface} from 'node:readline/promises';
import {stdin,stdout} from 'node:process';
import path from 'node:path';
import {configureAgents,agentDoctor,purgeUserData,DEFAULT_AGENTS} from './install.mjs';
import {WORKFLOWS} from './workflows.mjs';

export const AGENT_COMMANDS=['install','uninstall','doctor','phrases'];
export async function agree(question,assumeYes=false){
  if(assumeYes)return true;
  if(!stdin.isTTY)return false;
  const rl=createInterface({input:stdin,output:stdout});
  try{return /^y(es)?$/i.test((await rl.question(question+' [y/N] ')).trim());}
  finally{rl.close();}
}
export async function runAgentCommand(cmd,{args,home,root,hookFile,toolkit}){
  const opt=(key,defaultValue)=>{const i=args.indexOf('--'+key);return i<0?defaultValue:(args[i+1]&&!args[i+1].startsWith('--')?args[i+1]:true);};
  const flag=(name)=>args.includes('--'+name);
  // Claude Code and Codex by default; Gemini CLI is opt-in (--agents gemini, or --agents all for every adapter).
  const agentsArg=String(opt('agents',DEFAULT_AGENTS.join(',')));
  const agents=agentsArg==='all'?['claude','codex','gemini']:agentsArg.split(',').map(s=>s.trim()).filter(Boolean);
  const scope=String(opt('scope','user'));
  const dryRun=flag('dry-run');
  if(cmd==='install')return agentConfig(false);
  if(cmd==='uninstall')return agentConfig(true);
  if(cmd==='phrases')return phraseCommands();
  if(cmd==='doctor')return doctor();

  async function doctor(){
    const rows=await agentDoctor({agents,scope,root,home});
    if(flag('json'))console.log(JSON.stringify({node:process.version,toolkit,agents:rows},null,2));
    else{
      console.log('Tooling: Node '+process.version+'; toolkit '+toolkit);
      for(const r of rows){
        console.log(`${r.provider}: ${r.ready?'READY':'INCOMPLETE'} (hook=${r.hook}, skills=${r.skills}/${r.skillsExpected}, hook-file=${r.targetOk?'ok':'missing'}, self-test=${r.selfTest?'pass':'fail'}) ${r.config}`);
        console.log(`  agent CLI on PATH: ${r.binary??'not found'}`);
        if(r.hook&&!r.targetOk)console.log(`  hook points to a missing file (${r.target}); the toolkit was moved. Re-run install --yes from the new location.`);
      }
    }
    // Non-zero exit so scripts and CI can gate on a healthy installation.
    if(rows.some(r=>!r.ready))process.exitCode=1;
  }
async function agentConfig(uninstall){
  const purge=uninstall&&flag('purge');
  const changes=await configureAgents({agents,scope,root,home,hookFile,dryRun:true,uninstall});
  if(purge)changes.push(...await purgeUserData({home,dryRun:true}));
  console.log(`${uninstall?'Uninstall':'Install'} ${scope} adapter plan for ${agents.join(', ')}: ${changes.length} changes`);
  for(const c of changes)console.log(`${c.provider}: ${c.action}: ${c.path}`);
  if(dryRun){console.log('Dry run only: nothing was changed. Add --yes to apply.');return;}
  if(!await agree('Apply agent configuration changes?',flag('yes'))){console.log('No changes applied. Use --yes after reviewing the plan.');return;}
  const results=await configureAgents({agents,scope,root,home,hookFile,uninstall});
  if(purge)results.push(...await purgeUserData({home}));
  console.log(`Completed ${results.length} actions; settings backups created before modifications.`);
  if(uninstall)console.log('Restart agent sessions. Backups (*.starter-mill-backup-*) are kept; delete them by hand if you no longer need them.');
  else console.log('Restart agent sessions. Claude Code loads hooks on start; in Codex open /hooks to review and trust the hook. Check with: doctor');
}
async function phraseCommands(){
  const file=path.join(home,'.starter-mill','workflows.json');
  const action=args[0]||'list';
  let workflows=WORKFLOWS;
  try{const parsed=JSON.parse(await readFile(file,'utf8'));if(Array.isArray(parsed.workflows))workflows=parsed.workflows;}catch{}
  if(action==='list'){
    for(const w of workflows)console.log(`${w.id}: ${w.phrases.join(' | ')}`);
  }else if(action==='add'){
    const id=args[1];const end=args.findIndex((a,i)=>i>=2&&a.startsWith('--'));const phrase=args.slice(2,end<0?undefined:end).join(' ').trim();
    if(!workflows.some(w=>w.id===id))throw new Error('Unknown workflow: '+id);
    if(!phrase||phrase.length>120||/[\r\n]/.test(phrase))throw new Error('Phrase must be 1-120 characters');
    workflows=structuredClone(workflows);
    const w=workflows.find(x=>x.id===id);
    if(!w.phrases.includes(phrase))w.phrases.push(phrase);
    if(dryRun){console.log(`Would add phrase ${JSON.stringify(phrase)} to ${id}`);return;}
    if(!await agree('Save user-level phrase registry?',flag('yes')))return;
    await mkdir(path.dirname(file),{recursive:true});
    await writeFile(file,JSON.stringify({schemaVersion:1,workflows},null,2)+'\n');
    console.log('Saved '+file);
  }else throw new Error('Usage: phrases list | phrases add <workflow> <phrase> [--yes]');
}
}
