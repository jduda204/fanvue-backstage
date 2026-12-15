# Backstage web edition. One image, one shared site for many creators.
#   docker build -t backstage-web .
#   docker run -d --name backstage -p 8080:8080 -v backstage-data:/data --env-file .env.web backstage-web

FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json vite.config.ts index.html ./
COPY public ./public
COPY src ./src
RUN npm run build

FROM node:22-slim
ENV NODE_ENV=production \
    PORT=8080 \
    BIND=0.0.0.0 \
    DATA_DIR=/data \
    TRUST_PROXY=1
WORKDIR /app
COPY package.json ./
COPY server ./server
COPY legal ./legal
COPY scripts/admin.mjs ./scripts/admin.mjs
COPY --from=build /app/dist ./dist
RUN mkdir -p /data && chown -R node:node /data /app
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server/web.mjs"]
