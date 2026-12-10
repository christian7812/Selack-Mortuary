FROM node:22-bookworm-slim

WORKDIR /app

# Copy workspace manifests first for dependency caching
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json

# Install dependencies
RUN npm ci

# Copy application source
COPY . .

# Build backend and frontend
RUN npm run build

EXPOSE 8000

# Apply database migrations before starting the application
CMD ["sh", "-c", "node backend/dist/migrate.js && node backend/dist/index.js"]
