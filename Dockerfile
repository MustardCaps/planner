# syntax=docker/dockerfile:1
# The `container` host: builds the web app and the API, and runs the API (which also serves the web
# app) as a non-root user. See docs/deploying.md.
#
#   docker build -t planner --build-arg PLANNER_CONFIG_FILE=deploy/<company>/planner.config.json \
#     --build-arg PLANNER_SDKS="@aws-sdk/client-s3" .
#
# PLANNER_CONFIG_FILE holds no secrets (it only names environment variables), so it is baked in.
# PLANNER_SDKS lists the cloud SDKs that config's adapters need (see docs/adapters.md).

FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json tsconfig.json ./
COPY apps ./apps
COPY packages ./packages
RUN npm ci
RUN npm run build

FROM node:24-slim
ARG PLANNER_CONFIG_FILE=planner.config.example.json
ARG PLANNER_SDKS=""
ENV NODE_ENV=production PORT=8787 PLANNER_CONFIG=/app/planner.config.json
WORKDIR /app
RUN if [ -n "$PLANNER_SDKS" ]; then npm install --no-save --no-package-lock --omit=dev $PLANNER_SDKS; fi
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/web/dist ./apps/web/dist
COPY ${PLANNER_CONFIG_FILE} ./planner.config.json
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/api/dist/main.js"]
