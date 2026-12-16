# The server, as Pier builds and runs it (pier deploy, from this folder).
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npx tsc -p tsconfig.build.json && cp -r src/web dist/web && cp -r src/mcp/studio dist/mcp/studio && chmod -R a+rX dist

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
# Draws boards for apps connected over MCP (src/mcp/render/browser.ts): a headless Chromium, and
# fonts for what web fonts don't cover (Arial and Helvetica, emoji, other scripts; Inter for the system's own).
RUN apt-get update && apt-get install -y --no-install-recommends chromium-headless-shell fonts-liberation fonts-inter fonts-noto-color-emoji fonts-noto-core fonts-noto-cjk && rm -rf /var/lib/apt/lists/*
COPY fonts.conf /etc/fonts/local.conf
COPY package.json package-lock.json ./
RUN chmod 644 package.json package-lock.json && npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
# The website served at / (copied from the repo's site/ by scripts/site.mjs). Readable by the
# node user, whatever modes the files arrived with.
COPY site ./site
# The design guide agents read (copied from the repo's skills/ by scripts/shared.mjs).
COPY skills ./skills
RUN chmod -R a+rX site skills
ENV PORT=8080
EXPOSE 8080
# As root only to start Chrome and the server, each as a user of its own.
RUN useradd --create-home --shell /usr/sbin/nologin browser
COPY start.sh ./
CMD ["sh", "start.sh"]
