FROM node:20-alpine

WORKDIR /app

# Copy shared libraries
COPY shared/ /app/shared/

# Copy service files
COPY services/sms-service/package*.json ./
RUN npm install --production

COPY services/sms-service/ .

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=10s --retries=3 \
  CMD wget -qO- http://localhost:3001/health || exit 1

CMD ["node", "server.js"]
