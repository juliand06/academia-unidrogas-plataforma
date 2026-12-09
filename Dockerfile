FROM node:22-alpine AS builder
WORKDIR /app
COPY frontend/package*.json ./frontend/
RUN npm --prefix frontend ci
COPY frontend/ ./frontend/
RUN npm --prefix frontend run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY src/ ./src/
COPY database/ ./database/
COPY knowledge_base/ ./knowledge_base/
COPY assets/ ./assets/
COPY scripts/ ./scripts/
COPY --from=builder /app/public ./public

RUN mkdir -p /app/database /app/output && chown -R node:node /app
USER node

EXPOSE 3001
VOLUME ["/app/database", "/app/output"]
CMD ["npm", "start"]
