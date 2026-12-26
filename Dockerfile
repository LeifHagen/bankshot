FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY server/*.ts ./server/
COPY src ./src
COPY assets ./assets
COPY tools/build.cjs tools/boundaries.cjs ./tools/
RUN node tools/build.cjs --site-only

FROM node:22-alpine AS runtime
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --omit=dev --no-audit --no-fund
COPY --from=build /app/dist/server/online.cjs ./dist/server/
COPY --from=build /app/dist/site ./dist/site
USER node
ENV HOST=0.0.0.0 PORT=8787
EXPOSE 8787
CMD ["node", "dist/server/online.cjs"]
