# Build from the repository's root: docker build -f deploy/check/Dockerfile .
FROM docker.io/library/node:26.13.1-alpine@sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5 AS dependencies
WORKDIR /orchestra
COPY package.json package-lock.json ./
COPY deploy/bootstrap/package.json deploy/bootstrap/
COPY deploy/check/package.json deploy/check/
COPY deploy/config/package.json deploy/config/
RUN npm ci --omit=dev --ignore-scripts --workspace @orchestra/check

FROM docker.io/library/node:26.13.1-alpine@sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5
WORKDIR /orchestra
COPY --from=dependencies /orchestra/node_modules node_modules
COPY deploy/check/package.json deploy/check/
COPY deploy/check/src deploy/check/src
USER 1000
ENTRYPOINT ["node", "deploy/check/src/main.ts"]
