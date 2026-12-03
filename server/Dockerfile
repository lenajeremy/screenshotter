# The server, as Pier builds and runs it (pier deploy, from this folder).
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npx tsc -p tsconfig.build.json && cp -r src/web dist/web && chmod -R a+rX dist

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN chmod 644 package.json package-lock.json && npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
# The website served at / (copied from the repo's site/ by scripts/site.mjs). Readable by the
# node user, whatever modes the files arrived with.
COPY site ./site
RUN chmod -R a+rX site
ENV PORT=8080
EXPOSE 8080
USER node
# otel.ts starts OpenTelemetry first, when Pier gives the deployment OTEL_EXPORTER_OTLP_ENDPOINT.
CMD ["node", "--import", "./dist/otel.js", "dist/main.js"]
