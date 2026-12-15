# port/

Copies of the code kage-ui is built from, so a task can read them with no network. Nothing
here is built, type-checked, tested or packaged: `tsconfig.json`, `vite.config.ts` and
`svelte-package` only look at `src/` and `tests/`.

| Folder | Repository | Commit |
|---|---|---|
| `kage-recorder/` | NinjaGoldfinch/kage-recorder (MIT, its `LICENSE` is beside the files) | `84e9a693776a` |
| `kage-api-web/` | NinjaGoldfinch/kage-api, `web/` | `c402cb5498fc` |

U-02 deletes this folder in the change that finishes the port. Never edit a file here.
