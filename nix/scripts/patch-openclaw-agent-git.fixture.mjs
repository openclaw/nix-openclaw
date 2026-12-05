// Audited 2026.12.2 resolver and installer; the Git policy body is tested upstream.
const quoteCliArg = (value) => "'" + value.replaceAll("'", "'\"'\"'") + "'";
const AGENT_GIT_SANDBOX_BIN=`/openclaw/git-tools`;const AGENT_GIT_SANDBOX_SCRIPT=`/tmp/openclaw-agent-git/git`;const RESOLVE_AGENT_GIT=`
remaining=$PATH
while :; do
  entry=\${remaining%%:*}
  case $entry in (/*) ;; (*) entry=$PWD/\${entry:-.} ;; esac
  candidate=$entry/git
  if [ "$entry" != "$wrapper_bin" ]; then
    resolved=$(command -p realpath -- "$candidate" 2>/dev/null) || resolved=
    if [ -f "$resolved" ] && [ -x "$resolved" ]; then
      # Reject scripts and symlinks to wrappers without executing candidates.
      magic=$(command -p od -An -tx1 -N4 "$resolved" 2>/dev/null)
      set -- $magic
      case "$*" in
        ('7f 45 4c 46'|'ce fa ed fe'|'cf fa ed fe'|'fe ed fa ce'|'fe ed fa cf'|'ca fe ba be'|'be ba fe ca'|'ca fe ba bf'|'bf ba fe ca')
          printf '%s\\n' "$candidate"
          exit 0 ;;
      esac
    fi
  fi
  case $remaining in (*:*) remaining=\${remaining#*:} ;; (*) exit 0 ;; esac
done
`;const AGENT_GIT_SHIM = `exec "$git" "$@"`;
function buildAgentGitShimInstallCommand(e,t){return`set -e
wrapper_bin=${quoteCliArg(e)}
git=$(${RESOLVE_AGENT_GIT})
command -p mkdir -p -- "$wrapper_bin"
temporary=$(command -p mktemp "$wrapper_bin/git.XXXXXXXX")
trap 'command -p rm -f -- "$temporary"' 0
{
  printf '#!/bin/sh\\ngit="'
  printf '%s' "$git" | command -p sed 's/[\\\\$\`"]/\\\\&/g'
  printf '"\\n'
  ${t?`command -p tail -n +3 ${quoteCliArg(t)}`:`command -p cat <<'AGENT_GIT_BODY'
${AGENT_GIT_SHIM}
AGENT_GIT_BODY`}
} > "$temporary"
command -p chmod 755 "$temporary" "$wrapper_bin"
command -p mv -f -- "$temporary" "$wrapper_bin/git"
${t?``:`# The executable resource mount sources preparation output from noexec /tmp.
command -p mkdir -p -- "$wrapper_bin/container"
temporary=$(command -p mktemp "$wrapper_bin/container/git.XXXXXXXX")
printf '%s\\n' '#!/bin/sh' '. ${AGENT_GIT_SANDBOX_SCRIPT}' > "$temporary"
command -p chmod 755 "$temporary" "$wrapper_bin/container"
command -p mv -f -- "$temporary" "$wrapper_bin/container/git"`}
trap - 0
`}export{AGENT_GIT_SANDBOX_BIN as n,AGENT_GIT_SANDBOX_SCRIPT as r,buildAgentGitShimInstallCommand as t};
