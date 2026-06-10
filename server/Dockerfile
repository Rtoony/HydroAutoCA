FROM node:22-alpine AS base
WORKDIR /app
COPY package*.json ./
COPY server/package*.json ./server/
RUN npm ci
COPY . .
RUN npm run prisma:generate
RUN npm run build:server

FROM node:22-alpine
WORKDIR /app/server

# Install Python + GIS deps for the export worker
RUN apk add --no-cache python3 py3-pip py3-numpy py3-scipy py3-matplotlib \
    py3-shapely geos geos-dev proj proj-dev gdal gdal-dev \
    gcc g++ musl-dev python3-dev && \
    python3 -m pip install --no-cache-dir --break-system-packages \
      geopandas pyproj ezdxf contextily psycopg2-binary && \
    apk del --no-cache gcc g++ musl-dev python3-dev geos-dev proj-dev gdal-dev

ENV NODE_ENV=production
ENV PYTHON_BIN=/usr/bin/python3
ENV WORKER_CWD=/app/python
ENV EXPORT_STORAGE_DIR=/app/var/output
ENV UPLOAD_STORAGE_DIR=/app/var/uploads
ENV HYDROAUTOCA_TILE_CACHE_DIR=/app/var/tile-cache
ENV BRANDING_STORAGE_DIR=/app/var/branding
COPY --from=base /app/node_modules /app/node_modules
COPY --from=base /app/server/package.json ./package.json
COPY --from=base /app/server/dist ./dist
COPY --from=base /app/server/prisma ./prisma
COPY --from=base /app/python /app/python
EXPOSE 3001
CMD ["node", "dist/index.js"]
