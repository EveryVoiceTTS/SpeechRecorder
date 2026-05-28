# STAGE 1: Build Environment
FROM node:lts-alpine3.23 AS builder

ARG VITE_COMMUNITY_CONFIG
WORKDIR /app

COPY SpeechRecorderUI/package*.json ./SpeechRecorderUI/
RUN cd SpeechRecorderUI && npm ci

COPY StorageAdaptor/package*.json ./StorageAdaptor/
RUN cd StorageAdaptor && npm install # npm ci fails due to missing gcc/g++ toolchain

COPY . .
RUN cd SpeechRecorderUI && \
    echo "VITE_COMMUNITY_CONFIG=${VITE_COMMUNITY_CONFIG}" > .env.production && \
    npm run build

# STAGE 2: Runtime Environment
FROM docker.io/nginx:1.31.1-alpine3.23
COPY --from=builder /app/SpeechRecorderUI/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
