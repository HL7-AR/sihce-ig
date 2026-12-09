FROM node:22-slim

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src
COPY public ./public
COPY conformance ./conformance

USER node
ENV PORT=8080
EXPOSE 8080
CMD ["node", "src/server.js"]
