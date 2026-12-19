FROM node:22-bookworm-slim

WORKDIR /app

# Install native build tools for better-sqlite3 + Python 3 for @EpickV2 Telethon Userbot
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-venv \
    python3-pip \
    build-essential \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Copy package manifests first for Docker layer caching
COPY package.json ./
COPY backend/package.json backend/package-lock.json ./backend/
COPY frontend/package.json frontend/package-lock.json ./frontend/

# Install Node dependencies
RUN npm ci --prefix backend && npm ci --prefix frontend

# Install Python Userbot dependencies in isolated venv
COPY userbot/requirements.txt ./userbot/
RUN python3 -m venv /app/userbot/.venv \
    && /app/userbot/.venv/bin/pip install --no-cache-dir -r /app/userbot/requirements.txt

# Copy source code & assets
COPY backend ./backend
COPY frontend ./frontend
COPY userbot ./userbot
COPY start.sh ./start.sh

# Build frontend & backend production bundles
RUN npm run build && chmod +x /app/start.sh

# Create default data directory (overridden by Render Persistent Disk at /var/data)
RUN mkdir -p /app/backend/data /var/data

ENV NODE_ENV=production
ENV PORT=10000

EXPOSE 10000

CMD ["/app/start.sh"]
