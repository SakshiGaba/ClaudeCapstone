# Rule: secrets

- Never write credentials, tokens, private keys, or connection strings with
  real values into any file, log, artifact, PR description, or chat output.
- Real values live in `.env` (gitignored). Document the variable name in
  `.env.example` with a placeholder or safe default.
- `.claude/hooks/check-secrets.sh` blocks Write/Edit calls whose content
  matches common credential patterns. It is a safety net, not a substitute
  for review: a clean hook run does not mean the content is safe.
- If a secret is found in committed history, stop, report it to the human,
  and rotate the credential. Do not just delete it in a new commit.
