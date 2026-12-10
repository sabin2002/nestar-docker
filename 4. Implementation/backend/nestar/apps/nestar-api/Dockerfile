# ------------------------------------------------------------------
# Nestar api-gateway
#   Job:      API gateway: GraphQL for the website, login check, image uploads, WebSocket chat
#   Port:     HTTP 3000
#   Database: none (calls the services over TCP)
#
# Build (run from the backend/nestar folder, so the shared libs/ folder is included):
#   docker build -f apps/nestar-api/Dockerfile -t nestar/api-gateway:1.0 .
# ------------------------------------------------------------------

# ---------- Stage 1: build ----------
# Official Node.js 22 LTS image, Debian "slim" variant (small, but has the tools npm needs)
FROM node:22-bookworm-slim AS build
WORKDIR /app

# Install all packages first. This layer is cached, so it is only redone when package.json changes.
COPY package.json package-lock.json ./
RUN npm ci

# Copy ONLY this service's code and the shared library, then compile just this service
COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY libs ./libs
COPY apps/nestar-api ./apps/nestar-api
RUN npx nest build nestar-api

# ---------- Stage 2: run ----------
# Fresh image: production packages + compiled code only (no TypeScript sources, no dev tools)
FROM node:22-bookworm-slim
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=build /app/dist/apps/nestar-api ./dist/apps/nestar-api

# Folder for uploaded images (mounted as the backend_uploads volume in compose.yaml)
RUN mkdir -p uploads

EXPOSE 3000

# Docker marks the container healthy/unhealthy: asks GraphQL for {__typename}
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/graphql',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({query:'{__typename}'})}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/apps/nestar-api/main"]
