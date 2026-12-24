FROM node:24-bookworm-slim

ENV NODE_ENV=production \
    PORT=3001

WORKDIR /app

# Install production dependencies first so Docker can cache this layer
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy application files (see .dockerignore for exclusions)
COPY . .

# uploads is a mounted volume at runtime; make sure it exists and is writable by the node user
RUN mkdir -p uploads && chown -R node:node /app

USER node

EXPOSE 3001

CMD ["node", "src/server.js"]
