# The gate. CI and the factory run exactly this.
check:
    npm run check
    git diff --exit-code -- dist
    test -z "$(git status --porcelain -- dist)"
