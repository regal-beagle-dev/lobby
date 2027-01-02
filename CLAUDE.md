# lobby

The arcade's front page, and the home of `jamma`, the script every game loads. The lobby
is React with TanStack Router. `jamma` is plain TypeScript with no framework, built as
one ES module. Both ship in one image of static files.

## Read first

- `README.md`: what works so far, what is where, and how to run and check it.
- The contract, `../arcade/docs/api.md`, in the arcade repository
  (`regal-beagle-dev/arcade`), checked out beside this one. It says what `jamma` gives a
  game, what the lobby shows, and what conduit answers. Build exactly that.
- `../arcade/docs/decisions.md`: how the arcade behaves on purpose, and why.
- `../arcade/CLAUDE.md`: which repository is which, and how a release is pinned.

## Rules

- **The contract changes first.** Anything a game can call on `jamma`, and anything the
  lobby asks of conduit, is on the contract page before it is in the code: a pull request
  in the arcade repository, merged first. If the page is missing something, wrong or
  undecided, stop and ask.
- **Projects agree through the contract**, and never by reading each other's source.
  Don't open a game or conduit to decide how the lobby or `jamma` behaves.
- **Every game loads the newest `jamma` the moment it ships**, and a game released long
  ago has to keep playing. So nothing a game can call is taken away, or changes what it
  answers, unless the contract page says so first.
- **A game never waits.** Every `jamma` call returns at once, as the contract says.
- **Never point any of this at the arcade itself.** Everything conduit receives is kept
  for good. `pnpm conduit` runs one of your own.
- **The repository and its image are public.** No real names, photographs or recordings
  of anybody go in them.
- **Every version stays pinned.** Dependabot proposes the updates.
- **Build what was asked for**, and nothing for later.

## Check it

```sh
pnpm lint          # Biome
pnpm typecheck
pnpm test          # Vitest, beside the code as *.test.ts
pnpm test:browser  # Playwright, in Chromium and WebKit, against a real conduit in Docker
docker build -t lobby:dev . && bin/smoke-image lobby:dev
```

Run all of them before calling work done: CI does, on every pull request. Anything that
is seen is looked at too, in both browsers, and not only tested.

## Getting a change to the arcade

1. **Branch** off `main` as `crr/<what-it-does>`. Commit as you go, one thing to a
   commit: a subject that starts with what the commit does, and a body that says why.
2. **Raise `VERSION`** in the pull request that should ship: the middle number for
   something new, the last for a fix.
3. **Push the branch and open a pull request.** The owner merges it. Don't merge it
   yourself.
4. **Merging is the release.** The `release` workflow runs every check, publishes
   `ghcr.io/regal-beagle-dev/lobby:<version>` and tags the commit. Watch it finish:
   `gh run list --repo regal-beagle-dev/lobby --workflow release --branch main --limit 1`.
   Its browser tests have hung while installing the browsers before now. When only that
   step timed out, `gh run rerun <id> --failed` is the fix.
5. **Pin it.** Nothing reaches the arcade until the arcade repository names the new
   version, in `deploy/lobby/deployment.yaml`. `../arcade/CLAUDE.md` says how that pull
   request is made and who merges it.
6. **A game that needs what this release adds is pinned after it**, never before.

A release isn't done until step 5 is merged. When handing work back, finish with
numbered steps and the exact commands: what to merge, then what to look at.
