FROM node:22-slim

WORKDIR /app

COPY package*.json ./

RUN npm install --ignore-scripts

COPY . .

# Create an empty version.json before the build to prevent errors
RUN mkdir -p dist && echo '{"sha":"unknown","tag":"unknown","branch":"docker","version":"1.0.0"}' > dist/version.json

RUN npm run build

# Run the server with source maps for better stack traces
CMD ["node", "--enable-source-maps", "dist/map-server.esm.js"]
