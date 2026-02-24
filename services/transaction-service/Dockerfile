FROM node:20-alpine

WORKDIR /app

COPY shared/ /app/shared/
COPY services/transaction-service/package*.json ./
RUN npm install --production

COPY services/transaction-service/ .

EXPOSE 3003

HEALTHCHECK --interval=30s --timeout=10s --retries=3 \
  CMD wget -qO- http://localhost:3003/health || exit 1

CMD ["node", "server.js"]
