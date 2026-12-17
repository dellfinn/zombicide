FROM node:24-alpine AS base
WORKDIR /game
COPY package*.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/engine/package.json packages/engine/
FROM base AS build
RUN --mount=type=secret,id=ca NODE_EXTRA_CA_CERTS=/run/secrets/ca npm ci --no-audit --no-fund
COPY apps apps
COPY packages packages
RUN npm test && npm run build
FROM base
RUN --mount=type=secret,id=ca NODE_EXTRA_CA_CERTS=/run/secrets/ca npm ci --no-audit --no-fund --omit=dev -w apps/server && npm cache clean --force
COPY apps/server apps/server
COPY packages/engine packages/engine
COPY --from=build /game/apps/web/dist /game/public
ENV WEB_DIST=/game/public PORT=3001 NODE_ENV=production
USER node
EXPOSE 3001
HEALTHCHECK --interval=10s --timeout=3s CMD wget -qO- http://127.0.0.1:3001/health || exit 1
CMD ["node","apps/server/index.ts"]
