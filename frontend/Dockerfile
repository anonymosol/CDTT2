FROM node:22-alpine AS build

WORKDIR /app
COPY frontend/package*.json ./frontend/
WORKDIR /app/frontend

RUN npm ci
COPY frontend ./
COPY docs/openapi.yaml /app/docs/openapi.yaml
RUN npm run build

FROM nginx:stable-alpine
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html
EXPOSE 80
