FROM node:20-alpine

WORKDIR /app

COPY shared/ /app/shared/
COPY services/notification-aggregator/package*.json ./
RUN npm install --production

COPY services/notification-aggregator/ .

EXPOSE 3004

HEALTHCHECK --interval=30s --timeout=10s --retries=3 \
  CMD wget -qO- http://localhost:3004/health || exit 1

CMD ["node", "server.js"]
