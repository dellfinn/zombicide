FROM node:24-alpine AS build
WORKDIR /game
COPY . .
RUN --mount=type=secret,id=ca export NODE_EXTRA_CA_CERTS=/run/secrets/ca && \
    npm ci --no-audit --no-fund && npm test && npm run build && \
    mv apps/web/dist public && npm ci --omit=dev -w apps/server --no-audit --no-fund && \
    chmod -R a+rX apps packages public package.json

FROM node:24-alpine
WORKDIR /game
COPY --from=build /game/node_modules node_modules
COPY --from=build /game/apps/server apps/server
COPY --from=build /game/packages/engine packages/engine
COPY --from=build /game/public public
ENV WEB_DIST=/game/public PORT=3001 NODE_ENV=production
USER node
EXPOSE 3001
HEALTHCHECK --interval=5s --timeout=3s CMD wget -Y off -qO- http://127.0.0.1:3001/health || exit 1
CMD ["node","apps/server/index.ts"]
