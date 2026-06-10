FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
COPY client/package*.json ./client/
COPY server/package*.json ./server/
RUN npm ci
COPY . .
ARG VITE_API_BASE_URL=/api
ARG VITE_DEMO_USER_EMAIL=engineer@hydroautoca.local
ARG VITE_DEMO_USER_NAME=HydroAuto Engineer
ARG VITE_DEMO_ORGANIZATION=HydroAutoCA
ARG VITE_MAPTILER_KEY=
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
ENV VITE_DEMO_USER_EMAIL=${VITE_DEMO_USER_EMAIL}
ENV VITE_DEMO_USER_NAME=${VITE_DEMO_USER_NAME}
ENV VITE_DEMO_ORGANIZATION=${VITE_DEMO_ORGANIZATION}
ENV VITE_MAPTILER_KEY=${VITE_MAPTILER_KEY}
RUN npm run build:client

FROM nginx:1.27-alpine
COPY nginx/hydroautoca.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/client/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
