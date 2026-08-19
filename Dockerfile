# STAGE 1: Build Environment
FROM node:lts-alpine3.23 AS builder

ARG NG_BUILD_CONFIG=production
WORKDIR /app

COPY SpeechRecorderUI/package*.json ./SpeechRecorderUI/
RUN cd SpeechRecorderUI && npm ci --ignore-scripts


COPY StorageAdaptor/package*.json ./StorageAdaptor/
RUN cd StorageAdaptor && npm install # npm ci fails due to missing gcc/g++ toolchain

COPY . .
RUN cd StorageAdaptor && npm run build
RUN cd SpeechRecorderUI && npm run build -- --configuration=${NG_BUILD_CONFIG}


# STAGE 2: Runtime Environment
FROM docker.io/nginx:1.31.1-alpine3.23
COPY --from=builder /app/SpeechRecorderUI/dist/speech-recorder-ui/browser/* /usr/share/nginx/html
COPY deploy/nginx/* /etc/nginx/conf.d/
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
