FROM node:22-bookworm-slim

WORKDIR /app

COPY . .

RUN yarn install --frozen-lockfile

EXPOSE 3001

CMD ["yarn", "dev", "-H", "0.0.0.0", "-p", "3001"]
