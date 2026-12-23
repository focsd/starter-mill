// Safe user/project agent adapter installer. Existing settings merged, timestamp backups.
import {readFile,writeFile,mkdir,copyFile,unlink,rmdir} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {WORKFLOWS} from './workflows.mjs';
const MARKER='starter-mill-managed-v0.3';
const providers=['claude','codex','gemini'];
export const DEFAULT_AGENTS=['claude','codex'];
const hookEvent=(provider)=>provider==='gemini'?'BeforeAgent':'UserPromptSubmit';
function quoteExecutable(file){
  // Paths in generated commands may contain whitespace. Reject command substitution patterns.
  if(/[\r\n"`$]/.test(file))throw new Error('Unsupported special character in installation path');
  return '"'+file+'"';
}
export function hookDefinition(provider,hookFile){
  const command=`node ${quoteExecutable(hookFile)} --provider ${provider} --starter-mill-managed`;
  const hook={type:'command',command};
  if(provider==='codex')hook.statusMessage='Starter Mill phrase router';
  if(provider==='gemini')hook.name='starter-mill-phrase-router';
  return {hooks:{[provider==='gemini'?'BeforeAgent':'UserPromptSubmit']:[{hooks:[hook]}]}};
}
export function isMillHook(handler){return typeof handler?.command==='string'&&handler.command.includes('--starter-mill-managed')&&handler.command.includes('hook.mjs');}
function scrub(settings,provider){
  const event=provider==='gemini'?'BeforeAgent':'UserPromptSubmit';
  if(!settings.hooks||!Array.isArray(settings.hooks[event]))return settings;
  settings.hooks[event]=settings.hooks[event].map(group=>({...group,hooks:(group.hooks||[]).filter(h=>!isMillHook(h))})).filter(group=>group.hooks.length);
  if(!settings.hooks[event].length)delete settings.hooks[event];
  if(!Object.keys(settings.hooks).length)delete settings.hooks;
  return settings;
}
function merge(settings,provider,hookFile){
  scrub(settings,provider);
  const event=provider==='gemini'?'BeforeAgent':'UserPromptSubmit';
  settings.hooks??={};
  settings.hooks[event]??=[];
  settings.hooks[event].push(hookDefinition(provider,hookFile).hooks[event][0]);
  return settings;
}
function skillText(w,hookFile){
  const dir=path.dirname(hookFile);
  // The installer-only package ships no generator, so its skills must not point at the begin command.
  const begin=existsSync(path.join(dir,'lib','bootstrap.mjs'))
    ?`propose the template, run \`node ${quoteExecutable(path.join(dir,'starter-mill.mjs'))} begin --dir . --dry-run\`, show the plan and get approval before running \`--yes\`. The user must approve Git initialization separately (\`--git\`).`
    :'show the planned files and get approval before creating them. The user must approve Git initialization separately.';
  return `---\nname: project-${w.id}\ndescription: ${JSON.stringify(`Use when asked to ${w.id} a project or when the user says '${w.phrases[0]}'.`)}\n---\n\n<!-- ${MARKER} -->\n# Project ${w.id}\n\n${w.description}.\n\nFor begin: inspect first, ask missing architectural questions, ${begin}\n\nNever overwrite files, change existing Git history, install tooling, push, publish, or expose secrets without authorization. Verify and report results.\n`;
}
async function writeManaged(file,text,{dryRun=false,uninstall=false}={}){
  let existing=null;
  try{existing=await readFile(file,'utf8');}catch(e){if(e.code!=='ENOENT')throw e;}
  if(uninstall){
    if(existing?.includes(MARKER)){
      if(!dryRun){
        await unlink(file);
        // Remove the now-empty project-<workflow> folder; rmdir refuses non-empty folders, so user files are safe.
        try{await rmdir(path.dirname(file));}catch{}
      }
      return 'remove';
    }
    return existing===null?'absent':'preserve-unknown';
  }
  if(existing!==null && !existing.includes(MARKER))return 'preserve-unknown';
  if(existing===text)return 'unchanged';
  if(!dryRun){await mkdir(path.dirname(file),{recursive:true});await writeFile(file,text);}
  return existing===null?'create':'update';
}
function configPath(provider,scope,root,home){
  const base=scope==='user'?home:root;
  if(!base)throw new Error('Project root required');
  return path.join(base,provider==='codex'?'.codex':provider==='claude'?'.claude':'.gemini',provider==='codex'?'hooks.json':'settings.json');
}
function skillRoot(provider,scope,root,home){
  const base=scope==='user'?home:root;
  return path.join(base,provider==='claude'?'.claude':provider==='codex'?'.agents':'.gemini','skills');
}
export async function configureAgents({agents=DEFAULT_AGENTS,scope='user',root,home,hookFile,dryRun=false,uninstall=false}={}){
  if(!['user','project'].includes(scope))throw new Error('scope must be user or project');
  if(agents.some(x=>!providers.includes(x)))throw new Error('Unknown agent');
  const changes=[];
  for(const provider of agents){
    const confFile=configPath(provider,scope,root,home);
    let settings={};let original=null;
    try{original=await readFile(confFile,'utf8');settings=JSON.parse(original);if(!settings||typeof settings!=='object'||Array.isArray(settings))throw new Error('Not an object');}
    catch(e){if(e.code!=='ENOENT')throw new Error(`Invalid existing config ${confFile}: ${e.message}`);}
    const next=uninstall?scrub(settings,provider):merge(settings,provider,hookFile);
    const newText=JSON.stringify(next,null,2)+'\n';
    if(original!==newText && !(uninstall&&original===null)){
      const action=uninstall?'remove-hook':'install-hook';
      changes.push({provider,path:confFile,action});
      if(!dryRun){
        await mkdir(path.dirname(confFile),{recursive:true});
        // A file holding nothing but our hook is deleted on uninstall, so there is nothing of the user's to back up.
        const dropFile=uninstall&&Object.keys(next).length===0;
        if(original!==null&&!dropFile){const backup=confFile+'.starter-mill-backup-'+new Date().toISOString().replace(/[:.]/g,'-');await copyFile(confFile,backup);changes.push({provider,path:backup,action:'backup'});}
        // Uninstall that leaves an empty settings object removes the file (a backup was just made) instead of leaving "{}".
        if(dropFile)await unlink(confFile);
        else await writeFile(confFile,newText);
      }
    }
    for(const w of WORKFLOWS){
      const skillFile=path.join(skillRoot(provider,scope,root,home),`project-${w.id}`,'SKILL.md');
      const action=await writeManaged(skillFile,skillText(w,hookFile),{dryRun,uninstall});
      if(!['unchanged','absent'].includes(action))changes.push({provider,path:skillFile,action});
    }
    if(uninstall&&!dryRun){
      // Tidy folders this installer may have created. rmdir only removes EMPTY folders, so user content is never touched.
      const skills=skillRoot(provider,scope,root,home);
      for(const dir of [skills,path.dirname(skills),path.dirname(confFile)])try{await rmdir(dir);}catch{}
    }
  }
  return changes;
}
// Runs the installed hook exactly as the agent would (stdin JSON in, JSON out) and checks the provider-native reply.
export function hookSelfTest(provider,hookFile){
  const r=spawnSync(process.execPath,[hookFile,'--provider',provider],{
    input:JSON.stringify({prompt:'Hello, let us begin'}),encoding:'utf8',timeout:5000,
    // Point at a folder with no custom phrases so the check always uses the built-in registry.
    env:{...process.env,STARTER_MILL_HOME:path.join(tmpdir(),'starter-mill-selftest-none')}
  });
  if(r.status!==0)return false;
  try{const o=JSON.parse(r.stdout).hookSpecificOutput;return o?.hookEventName===hookEvent(provider)&&/initialization workflow/.test(o.additionalContext||'');}
  catch{return false;}
}
function binaryVersion(name){
  // Windows needs a shell to start .cmd shims. A single string avoids Node's DEP0190; name is a validated provider.
  const options={encoding:'utf8',timeout:5000};
  const r=process.platform==='win32'?spawnSync(`${name} --version`,{...options,shell:true}):spawnSync(name,['--version'],options);
  return r.status===0&&r.stdout?r.stdout.trim().split('\n')[0]:null;
}
export async function agentDoctor({agents=DEFAULT_AGENTS,scope='user',root,home}={}){
  if(agents.some(x=>!providers.includes(x)))throw new Error('Unknown agent');
  const details=[];
  for(const provider of agents){
    const filename=configPath(provider,scope,root,home);
    let hasHook=false,target=null;
    try{
      const settings=JSON.parse(await readFile(filename,'utf8'));
      for(const groups of Object.values(settings.hooks||{}))for(const g of Array.isArray(groups)?groups:[])for(const h of g.hooks||[])
        if(isMillHook(h)){hasHook=true;target=/node "([^"]+)"/.exec(h.command)?.[1]??null;}
    }catch{}
    const skillDir=skillRoot(provider,scope,root,home);
    const skills=WORKFLOWS.filter(w=>existsSync(path.join(skillDir,`project-${w.id}`,'SKILL.md'))).length;
    const hasSkill=existsSync(path.join(skillDir,'project-begin','SKILL.md'));
    // Only meaningful when a hook is installed: does the file it points to still exist, and does it answer correctly?
    const targetOk=hasHook&&!!target&&existsSync(target);
    const selfTest=targetOk&&hookSelfTest(provider,target);
    details.push({provider,config:filename,hook:hasHook,skill:hasSkill,skills,skillsExpected:WORKFLOWS.length,
      target,targetOk,selfTest,binary:binaryVersion(provider),
      ready:hasHook&&skills===WORKFLOWS.length&&targetOk&&selfTest});
  }
  return details;
}
// Removes only the user phrase registry this tool wrote (never other files); drops the folder if it is then empty.
export async function purgeUserData({home,dryRun=false}={}){
  const dir=path.join(home,'.starter-mill'),file=path.join(dir,'workflows.json');
  let parsed;
  try{parsed=JSON.parse(await readFile(file,'utf8'));}catch{return [];}
  if(!parsed||parsed.schemaVersion!==1||!Array.isArray(parsed.workflows))return [];
  if(!dryRun){await unlink(file);try{await rmdir(dir);}catch{}}
  return [{provider:'user',path:file,action:'purge-phrases'}];
}
