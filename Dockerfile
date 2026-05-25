# STAGE 1: Build Environment
FROM node:lts-alpine3.23 AS builder
WORKDIR /app
COPY SpeechRecorderUI/package*.json ./SpeechRecorderUI/
RUN cd SpeechRecorderUI && npm ci

COPY StorageAdaptor/package*.json ./StorageAdaptor/
RUN cd StorageAdaptor && npm ci

COPY . .
RUN cd SpeechRecorderUI && npm run build

# STAGE 2: Runtime Environment
FROM docker.io/nginx:1.31.1-alpine3.23
COPY --from=builder /app/SpeechRecorderUI/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
