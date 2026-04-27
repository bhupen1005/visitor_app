FROM node:20-alpine AS deps
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile

FROM deps AS build
ARG VITE_BRAND_LOGO_URL
ARG VITE_BRAND_PRIMARY
ARG VITE_BRAND_ON_PRIMARY
ENV VITE_BRAND_LOGO_URL=${VITE_BRAND_LOGO_URL}
ENV VITE_BRAND_PRIMARY=${VITE_BRAND_PRIMARY}
ENV VITE_BRAND_ON_PRIMARY=${VITE_BRAND_ON_PRIMARY}
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/web apps/web
RUN pnpm --filter @visitorapp/shared build && pnpm --filter web build

FROM nginx:1.27-alpine AS runtime
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
COPY infra/nginx/default.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
