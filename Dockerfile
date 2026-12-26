# For MCP registries that start the server to list its tools. Driving a phone needs adb access to it.
FROM node:20-alpine
RUN apk add --no-cache android-tools
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY bin bin
COPY lib lib
COPY samples samples
ENTRYPOINT ["node", "bin/mcp.mjs"]
