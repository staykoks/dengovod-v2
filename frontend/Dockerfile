# Этап 1: Сборка
FROM node:20-slim AS build

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .
RUN npm run build

# Этап 2: Раздача через Nginx
FROM nginx:alpine

# Копируем результат сборки
COPY --from=build /app/dist /usr/share/nginx/html

# Копируем конфиг nginx (если он есть в папке frontend)
# COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]