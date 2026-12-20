# lobby

The arcade's front page, and the home of `jamma`, the script every game loads.

What both do is written down in the arcade repository, in
[`docs/api.md`](https://github.com/regal-beagle-dev/arcade/blob/main/docs/api.md). That page
is the contract: it changes first, and this code follows. How they are built, and in what
order, is in [Lobby and jamma: architecture](https://claude.ai/artifact/Nt5H7wWzwubp9Xq4BAivNg).

## What works so far

- The lobby, at `/`, is a placeholder where the shelf of games will be.
- `jamma`, at `/jamma.js`, is a module a game can import. It has no calls yet.

## What is where

| Path                   | What it is                                                                  |
| ---------------------- | --------------------------------------------------------------------------- |
| `lobby/`               | The lobby: React, with TanStack Router for its pages. `index.html` loads it |
| `jamma/`               | `jamma`: plain TypeScript with no framework, built as one ES module         |
| `tests/`               | Browser tests, run by Playwright in Chromium and WebKit                     |
| `nginx/`, `Dockerfile` | The image: nginx serving the built files                                    |
| `bin/`                 | Scripts that check the image and the pinned versions                        |

Unit tests sit beside the code they test, as `*.test.ts`.

## Run it

You need [mise](https://mise.jdx.dev/), which installs the Node named in `mise.toml`, and
Docker for the image.

```sh
mise install
npm ci
npm run dev                         # the lobby, rebuilt as you edit
```

`npm run dev` doesn't serve `/jamma.js`. To see everything as the image serves it:

```sh
npm run build                       # the lobby, then jamma, into dist/
npm run preview                     # serves dist/ at http://localhost:4173
```

## Check it

```sh
npm run lint                        # Biome: lint and format. `npm run format` fixes what it can
npm run typecheck
npm test                            # unit tests, with Vitest
npx playwright install chromium webkit   # once, and again after Playwright changes version
npm run test:browser                # builds, then runs the browser tests
```

CI runs the same commands on every pull request, then builds the image and checks it.

## The container

One image of plain files, served by nginx on port 8080 as user 101. Nothing in it runs Node.

```sh
docker build -t lobby:dev .
bin/smoke-image lobby:dev           # runs the image and checks what the arcade counts on
```

- `/` is the lobby and `/jamma.js` is jamma.
- Everything is served with `Cache-Control: no-cache`, so a new `jamma` reaches every game
  as soon as it ships. Only the lobby's own files under `/assets/`, which have a hash in
  their names, are kept by the browser.
- A file that isn't there is a 404.
- It runs with a read-only filesystem, as long as `/tmp` can be written to.
- It needs no settings and reads nothing from the environment.

A tag such as `v1.0.0` publishes `ghcr.io/regal-beagle-dev/lobby:v1.0.0`, for amd64 and
arm64, after every check has passed.

## Versions

Every version is pinned: packages in `package-lock.json`, images in the `Dockerfile`, and
actions in `.github/workflows/` by commit. Dependabot proposes new ones each week, and
merging its pull request is the upgrade.

Node's version is written twice, in `mise.toml` and in the `Dockerfile`, and Dependabot can
only change the second. `bin/check-node-version` fails in CI until the two match, so a pull
request that moves Node needs the same version put in `mise.toml`.
