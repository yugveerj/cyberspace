FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --chown=node:node src ./src
COPY --chown=node:node migrations ./migrations
COPY --chown=node:node public ./public
COPY --chown=node:node scripts/migrate.js scripts/create-account.js ./scripts/
RUN mkdir -p /app/data/uploads && chown -R node:node /app/data
USER node
ENV NODE_ENV=production DEMO_MODE=false HOST=0.0.0.0 PORT=3000 DATA_DIR=/app/data
EXPOSE 3000
CMD ["npm", "start"]
