# ------------------------------------------------------------------
# Nestar ai-service
#   Job:      AI assistant: builds the prompt from real listings and calls Ollama (llama3.2)
#   Port:     TCP 4005
#   Database: none (asks property-service)
#
# Build (run from the backend/nestar folder, so the shared libs/ folder is included):
#   docker build -f apps/ai-service/Dockerfile -t nestar/ai-service:1.0 .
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
COPY apps/ai-service ./apps/ai-service
RUN npx nest build ai-service

# ---------- Stage 2: run ----------
# Fresh image: production packages + compiled code only (no TypeScript sources, no dev tools)
FROM node:22-bookworm-slim
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=build /app/dist/apps/ai-service ./dist/apps/ai-service

# Run as the unprivileged 'node' user, not root
USER node

EXPOSE 4005

# Docker marks the container healthy/unhealthy: checks that port 4005 accepts connections
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "require('net').connect(4005,'127.0.0.1').on('connect',()=>process.exit(0)).on('error',()=>process.exit(1))"

CMD ["node", "dist/apps/ai-service/main"]
