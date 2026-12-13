#!/bin/sh
# Install this repo's git hooks (hooks aren't versioned by git):
#   pre-commit  restamps design.html + js/design/assets.js (tools/bump.py) whenever design files are committed
#   pre-push    runs the smoke test (tools/smoke_test.mjs); skip once with  SKIP_SMOKE=1 git push
cd "$(git rev-parse --show-toplevel)" || exit 1
cat > .git/hooks/pre-commit <<'H'
#!/bin/sh
if git diff --cached --name-only | grep -qE '^(js/design/|js/vendor/|css/design\.css|data/design/|design\.html|design-sw\.js)'; then
  python3 tools/bump.py >/dev/null || exit 1
  git add design.html js/design/assets.js
fi
H
cat > .git/hooks/pre-push <<'H'
#!/bin/sh
[ -n "$SKIP_SMOKE" ] && exit 0
if git diff --name-only @{push}.. 2>/dev/null | grep -qE '^(js/|css/design|data/design/|design)' || ! git rev-parse @{push} >/dev/null 2>&1; then
  echo "pre-push: smoke test (SKIP_SMOKE=1 to skip)"; node tools/smoke_test.mjs || exit 1
fi
H
chmod +x .git/hooks/pre-commit .git/hooks/pre-push
echo "hooks installed"
