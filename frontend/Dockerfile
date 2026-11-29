# O2: frontend estático (vite build) servido pelo nginx. Os endereços da API entram no build.
FROM node:22-slim AS build
WORKDIR /app
ARG VITE_SERVER_URL=http://localhost:3001
ARG VITE_API_URL=http://localhost:3001/api
ENV VITE_SERVER_URL=$VITE_SERVER_URL VITE_API_URL=$VITE_API_URL
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
