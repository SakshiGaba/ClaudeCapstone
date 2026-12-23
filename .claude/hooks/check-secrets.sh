#!/usr/bin/env bash
# PreToolUse hook (matcher: Write|Edit).
# Blocks a write when the new content looks like it contains a credential.
# Receives the tool call as JSON on stdin. Exit 2 blocks the call; exit 0 allows it.
# This is a pattern check, not a full secret scanner. See .claude/rules/secrets.md.

INPUT="$(cat)"

if printf '%s' "$INPUT" | grep -qiE 'AKIA[0-9A-Z]{16}|-----BEGIN ((RSA|EC|OPENSSH|DSA) )?PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{36}|sk-[A-Za-z0-9]{20,}|(api[_-]?key|secret|token|passw(or)?d)[\\"[:space:]]*[:=][\\"[:space:]]*[A-Za-z0-9/+_-]{16,}'; then
  echo "BLOCKED: the content looks like it contains a credential. Use an environment variable (documented in .env.example) instead. See .claude/rules/secrets.md." >&2
  exit 2
fi
exit 0
