FROM node:20-alpine AS deps
RUN corepack enable && apk add --no-cache python3 make g++ libc6-compat
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @visitorapp/shared build && \
    pnpm --filter api exec prisma generate && \
    pnpm --filter api build

FROM node:20-alpine AS runtime
RUN corepack enable
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /repo/node_modules /app/node_modules
COPY --from=build /repo/packages/shared /app/packages/shared
COPY --from=build /repo/apps/api/dist /app/apps/api/dist
COPY --from=build /repo/apps/api/prisma /app/apps/api/prisma
COPY --from=build /repo/apps/api/prisma.config.ts /app/apps/api/prisma.config.ts
COPY --from=build /repo/apps/api/package.json /app/apps/api/package.json
# pnpm puts per-workspace symlinks under each app's local node_modules — copy
# those so `pnpm exec prisma` resolves the locally installed binary.
COPY --from=build /repo/apps/api/node_modules /app/apps/api/node_modules
COPY --from=build /repo/packages/shared/node_modules /app/packages/shared/node_modules
COPY --from=build /repo/package.json /app/package.json
COPY --from=build /repo/pnpm-workspace.yaml /app/pnpm-workspace.yaml

WORKDIR /app/apps/api

# Photo upload directory (mounted as a volume in compose)
RUN mkdir -p /var/lib/visitorapp/photos && chown -R node:node /var/lib/visitorapp/photos
USER node

EXPOSE 4000
# Run migrations on boot, then start the server.
# `pnpm exec` finds the locally installed prisma binary (avoids npx pulling
# a different major version and skips its TypeScript-config issues).
CMD ["sh", "-c", "pnpm exec prisma migrate deploy && node dist/server.js"]
