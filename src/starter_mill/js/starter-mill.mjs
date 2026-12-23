#!/usr/bin/env node
// Entry point of the public installer package: agent hooks and skills only, no project generator.
import path from 'node:path';
import {homedir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {AGENT_COMMANDS,runAgentCommand} from './lib/commands.mjs';

const VERSION='0.1.0';
const cmd=process.argv[2]||'help';
const args=process.argv.slice(3);
const opt=(key,fallback)=>{const i=args.indexOf('--'+key);return i<0||!args[i+1]||args[i+1].startsWith('--')?fallback:args[i+1];};
// STARTER_MILL_TOOLKIT lets a package manager give a path that survives upgrades (Homebrew's opt prefix).
const toolkit=process.env.STARTER_MILL_TOOLKIT||path.dirname(fileURLToPath(import.meta.url));
const context={
  args,toolkit,hookFile:path.join(toolkit,'hook.mjs'),
  root:path.resolve(opt('dir','.')),
  home:path.resolve(opt('home',process.env.STARTER_MILL_HOME||homedir()))
};
const HELP=`Starter Mill ${VERSION}: phrase hooks and project skills for coding agents

starter-mill install --dry-run          preview (Claude Code + Codex; --agents all adds Gemini CLI)
starter-mill install --yes              apply
starter-mill doctor [--json]            exit 1 if not ready
starter-mill phrases list
starter-mill phrases add begin "begin our session" --yes
starter-mill uninstall --yes [--purge]  run this before removing the package
starter-mill --version

--scope user (default) or --scope project --dir PATH. Nothing changes without --yes or your confirmation.`;
try{
  if(AGENT_COMMANDS.includes(cmd))await runAgentCommand(cmd,context);
  else if(cmd==='--version'||cmd==='version')console.log(VERSION);
  else{console.log(HELP);if(!['help','--help','-h'].includes(cmd))process.exitCode=2;}
}catch(e){console.error('ERROR:',e.message);process.exitCode=1;}
