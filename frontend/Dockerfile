# --- build: Vite produces a static bundle -------------------------------------
FROM node:24-bookworm-slim AS build
WORKDIR /app

# .npmrc sets ignore-scripts=true; the dependency tree builds without install scripts.
COPY package.json package-lock.json .npmrc ./
RUN npm install

COPY . .
RUN npm run build          # -> /app/dist

# ---------- production stage ----------
FROM nginx:1.29-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
