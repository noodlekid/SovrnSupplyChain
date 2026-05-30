# Next.js frontend for the provenance demo.
# The server-side BFF (app/api/* + the verify page) calls the backend container-to-container,
# so there is no CORS and the browser only ever talks to this same origin.
FROM node:22-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# Install ALL deps — tailwind/postcss/typescript are devDependencies but are required to build.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# Production mode only at runtime (next start serves the prebuilt app).
ENV NODE_ENV=production
EXPOSE 3000
CMD ["npx", "next", "start", "-H", "0.0.0.0", "-p", "3000"]
