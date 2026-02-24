FROM node:20-alpine

WORKDIR /app

COPY shared/ /app/shared/
COPY services/whatsapp-service/package*.json ./
RUN npm install --production

COPY services/whatsapp-service/ .

EXPOSE 3002

HEALTHCHECK --interval=30s --timeout=10s --retries=3 \
  CMD wget -qO- http://localhost:3002/health || exit 1

CMD ["node", "server.js"]
