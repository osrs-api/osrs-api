FROM node:22-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages/server/package.json packages/server/
RUN pnpm install --frozen-lockfile
COPY packages/server packages/server
RUN pnpm --filter @osrs-api/server build && pnpm prune --prod

FROM node:22-slim
COPY --from=build /app /app
RUN mkdir /data && chown node:node /data
WORKDIR /app/packages/server
ENV PORT=3000 DB_PATH=/data/osrs.db
EXPOSE 3000
USER node
HEALTHCHECK --interval=30s CMD node -e "fetch('http://localhost:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "dist/index.js"]
