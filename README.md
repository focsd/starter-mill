# starter-mill

Phrase-triggered hooks and project skills for Claude Code and Codex (Gemini CLI is opt-in). Say "Hello, let us begin"
in your agent and it is guided to inspect the workspace, ask what is missing and get your approval before changing files.

**Requires Node.js 22 or newer**, also when installed with `pipx`.

```sh
pipx install starter-mill        # or: brew install focsd/tap/starter-mill
starter-mill install --dry-run   # preview
starter-mill install --yes
starter-mill doctor
```

Before removing the package, run `starter-mill uninstall --yes`, or the agent settings keep pointing at deleted files.

Use `pipx` or `uv tool install`, not `uvx` or `pipx run`: the installed hook needs files that stay in place.
If `doctor` reports a missing hook file after an upgrade, run `starter-mill install --yes` again.

This package contains the agent installer only, not the Starter Mill project generator. License: Apache-2.0.
Source and issues: https://github.com/focsd/starter-mill
