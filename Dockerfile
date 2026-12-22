# Builds the lobby and jamma with Node, then serves the files with nginx.
# Both images are pinned by tag and digest. Dependabot proposes new ones.

# The build runs on the machine doing the building, whichever platform the image is for.
# What it makes is plain files, the same for amd64 and arm64.
# Node's version is also in mise.toml: change both together.
FROM --platform=$BUILDPLATFORM node:26.15.1-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS build
WORKDIR /lobby
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# pnpm, at the version package.json names, so it is written down once. pnpm's install
# script puts its real program in place, and npm only runs such a script when told it may.
RUN npm install --global --allow-scripts=pnpm "$(node --print "require('./package.json').packageManager")"
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm run build

# Nothing below runs a command, so the arm64 image needs no emulation to build.
FROM nginxinc/nginx-unprivileged:1.31.7-alpine@sha256:b5047b9b76845eac124358373c6852377c52e4b05834a47647e955dd91cb8f1e
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /lobby/dist /srv/lobby

# Ties the published image to this repository on GitHub.
LABEL org.opencontainers.image.source="https://github.com/regal-beagle-dev/lobby"

# The base image already runs as nginx, user 101, and listens on 8080.
# Both are said again here because the arcade counts on them.
USER 101
EXPOSE 8080
