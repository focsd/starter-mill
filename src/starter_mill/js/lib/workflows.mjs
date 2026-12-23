// Public-agnostic registry: hooks only inject guidance, never invoke a mutation.
export const WORKFLOWS = [
  {id:'begin',phrases:['hello, let us begin','hello let us begin','let us begin','start a project','initialize project'],description:'Inspect workspace; ask remaining architecture questions; run the explicit bootstrap command'},
  {id:'status',phrases:['what have we got','project status'],description:'Inspect Git, scripts and docs and explain the current state'},
  {id:'audit',phrases:['check project health','audit the project'],description:'Inventory repository structure, risk and missing tests without changing anything'},
  {id:'verify',phrases:['check your work','verify the project'],description:'Run available tests and lint; show real results'},
  {id:'handoff',phrases:['prepare a handoff','pass it on'],description:'Create a reproducible handoff document'},
  {id:'plan',phrases:['let us plan this','let us plan','plan the work'],description:'Plan work and ask for architecture decisions'},
  {id:'implement',phrases:['time to build','implement the plan'],description:'Implement approved plan, then validate and document'},
  {id:'document',phrases:['document everything','update the documentation'],description:'Update README, architecture and changelog based on actual code'},
  {id:'release',phrases:['let us release','prepare a release'],description:'Check release readiness; never publish without approval'},
  {id:'close',phrases:['we are done for today','close this session'],description:'Summarize decisions, tests and next actions'}
];
export function matchWorkflow(prompt,registry=WORKFLOWS){
  const text=String(prompt||'').toLowerCase().trim().replace(/[.!?]+$/,'').replace(/\s+/g,' ');
  if(!text)return null;
  return registry.find(w=>w.phrases.some(p=>text===p.toLowerCase()||text.startsWith(p.toLowerCase()+' ')))||null;
}
export function workflowContext(workflow,toolkitPath){
  const quoted=JSON.stringify(toolkitPath);
  // toolkitPath is null in the installer-only package, which has no generator to run.
  if(workflow.id==='begin'&&!toolkitPath)return `Starter Mill: initialization workflow. First inspect the existing workspace. Ask only missing questions: purpose, project type, IDE, target OS, quality profile and deployment. Offer a sensible default. Show the planned files and get user approval before creating them. Never overwrite existing files, initialize Git, install SDKs, push or publish without consent. If this is an existing project, preserve files and explain conflicts. Activate project-begin skill if present.`;
  if(workflow.id==='begin')return `Starter Mill: initialization workflow. First inspect the existing workspace. Ask only missing questions: purpose, project type, IDE, target OS, quality profile and deployment. Offer a sensible default. Show a dry-run plan using: node ${quoted} begin --dir . --dry-run [--template python-cli] [--name "Name"] [--config path.json]. To apply, ask user approval, then use the same command with --yes and optional --git. Never overwrite existing files, initialize Git, install SDKs, push or publish without consent. If this is an existing project, preserve files and explain conflicts. Activate project-begin skill if present.`;
  return `Starter Mill workflow '${workflow.id}' requested. ${workflow.description}. Activate project-${workflow.id} skill if present. Inspect the workspace first; do not claim unverified results. Never delete, publish or push without approval.`;
}
