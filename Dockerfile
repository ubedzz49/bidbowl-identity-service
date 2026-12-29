# syntax=docker/dockerfile:1
# docker build --build-context engine=../engine .
FROM node:22-alpine AS engine-build
WORKDIR /src/engine
COPY --from=engine package.json package-lock.json tsconfig.json tsconfig.build.json ./
RUN npm ci --ignore-scripts
COPY --from=engine src ./src
# npm runs the prepare script of a linked package even with --ignore-scripts, and it needs tsc
RUN npm run build && npm pkg delete scripts.prepare

FROM node:22-alpine AS build
WORKDIR /src/engine
COPY --from=engine-build /src/engine/package.json ./
COPY --from=engine-build /src/engine/dist ./dist
WORKDIR /src/service
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

FROM node:22-alpine
ENV NODE_ENV=production
# file:../engine is a symlink, so the engine has to sit next to the service
WORKDIR /app/engine
COPY --from=engine-build /src/engine/package.json ./
COPY --from=engine-build /src/engine/dist ./dist
WORKDIR /app/service
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /src/service/dist ./dist
COPY migrations ./migrations
USER node
EXPOSE 4000
CMD ["node", "dist/index.js"]
