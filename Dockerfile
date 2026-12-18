# SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
# SPDX-License-Identifier: Apache-2.0

# Build stage: exact dev install from the lock file, then the bundles in dist/.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

# Run stage: production dependencies and the bundles only, run as the unprivileged `node` user.
FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /app/dist ./dist
USER node

# The HTTP server (dist/map-server-http.esm.js) listens on 3000; run it with MCP_HOST=0.0.0.0.
EXPOSE 3000

# Default: the stdio server, with source maps for readable stack traces.
CMD ["node", "--enable-source-maps", "dist/map-server.esm.js"]
