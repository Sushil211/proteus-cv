FROM node:20-alpine

WORKDIR /app

COPY apps/web/package.json /app/package.json
COPY apps/web /app

RUN npm install

CMD ["npm", "run", "dev"]
