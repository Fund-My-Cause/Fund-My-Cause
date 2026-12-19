# Git Hooks Setup

This project uses Husky and lint-staged to enforce code quality standards through pre-commit hooks.

## Installed Hooks

### pre-commit
Runs linting and formatting checks before each commit:
- ESLint for TypeScript/TSX files
- Prettier for code formatting
- Cargo fmt and clippy for Rust files

### commit-msg
Validates commit messages follow conventional commits format:
- Type: feat, fix, docs, style, refactor, perf, test, chore, ci, revert
- Format: `type(scope): subject`
- Example: `feat(wallet): add freighter integration`

### Secret scanning (gitleaks)
The pre-commit hook runs `gitleaks protect --staged` using `.gitleaks.toml`. CI runs
`gitleaks detect` with the same config on every PR (`.github/workflows/secrets-scanning.yml`).

- Install gitleaks locally (v8.18.2 is the version CI pins): https://github.com/gitleaks/gitleaks#installing
- If gitleaks is not installed, the hook prints a warning and skips the local scan. CI still blocks the PR.

#### Handling false positives
1. Confirm it really is a false positive. A real credential must be rotated, not allowlisted.
2. Prefer changing the code: load the value from the environment, or use an obvious placeholder such as `your-secret-here`.
3. If it must stay, add the narrowest possible entry to `[allowlist]` in `.gitleaks.toml`
   (an exact value or a specific pattern, not a broad path). Add a comment that says why.
4. Do not use `git commit --no-verify` to get around a finding. The CI scan will still fail.

#### Baseline (issue #1951)
The first full scan found 13 hits. 9 were false positives and are allowlisted: public Soroban
contract IDs, the Stellar SDK mock placeholder, and sample token IDs in docs, examples and scripts.
4 are weak dev-only default passwords (`fundmycause123` in `docker-compose.full.yml`, and
`admin123` / `filebeat123` / `kibana123` in `k8s/*.yaml`). They are allowlisted by exact value
and tracked for removal, so do not reuse them. Any new hit on those values is still a finding.

## Configuration Files

- `.husky/` - Hook scripts
- `commitlint.config.js` - Commit message validation rules
- `package.json` - lint-staged configuration

## Bypassing Hooks

To skip hooks (not recommended):
```bash
git commit --no-verify
```

## Manual Hook Execution

Run linting manually:
```bash
npm run lint
npm run format
```

## Troubleshooting

If hooks don't run:
1. Ensure husky is installed: `npm install`
2. Reinstall hooks: `npx husky install`
3. Check hook permissions: `ls -la .husky/`

## Conventional Commits

Follow this format for commit messages:

```
<type>(<scope>): <subject>

<body>

<footer>
```

### Types
- **feat**: A new feature
- **fix**: A bug fix
- **docs**: Documentation only changes
- **style**: Changes that don't affect code meaning (formatting, etc.)
- **refactor**: Code change that neither fixes a bug nor adds a feature
- **perf**: Code change that improves performance
- **test**: Adding or updating tests
- **chore**: Changes to build process, dependencies, etc.
- **ci**: Changes to CI/CD configuration
- **revert**: Reverts a previous commit

### Examples
```
feat(components): add error boundary component
fix(wallet): resolve connection timeout issue
docs(readme): update installation instructions
refactor(types): improve type safety across frontend
```

## Secrets Scanning

The pre-commit hook scans staged files for common secret patterns before each commit.

### What It Checks

- `PRIVATE_KEY` / `SECRET_KEY` assignments
- `AWS_SECRET_ACCESS_KEY`
- GitHub Personal Access Tokens (`ghp_...`)
- Hardcoded passwords in assignment expressions

Binary files, lock files, markdown, and docs are skipped automatically.

### Remediation Steps

If the hook blocks your commit:

1. **Identify the secret** — the hook prints the filename(s) containing the match.
2. **Remove the secret** from the file. Never commit real credentials.
3. **Use environment variables** — store secrets in `.env.local` (gitignored) and reference them via `process.env.VAR_NAME`.
4. **For false positives** — add an allowlist entry to `.gitleaks.toml`:
   ```toml
   [allowlist]
   regexes = ['''your-false-positive-pattern''']
   ```
5. **Rotate any exposed secret immediately** — even if only committed locally, treat it as compromised.

### Gitleaks (Full Scan)

If [gitleaks](https://github.com/gitleaks/gitleaks) is installed, run a full repo scan:

```bash
gitleaks detect --config .gitleaks.toml --verbose
```

Configuration lives in `.gitleaks.toml` at the repo root. It extends the default gitleaks ruleset and adds a Stellar private key rule.

### CI Secret Scanning

`.github/workflows/secrets-scanning.yml` runs Gitleaks on every push and PR to `main` and `develop`, scanning the full commit history (`fetch-depth: 0`).
