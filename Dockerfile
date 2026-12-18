# CHECK-OUT production image. Node 22.13+ is required for node:sqlite.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN node tools/build.mjs

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production \
    PORT=5178 \
    CHECKOUT_HOST=0.0.0.0 \
    CHECKOUT_ALLOW_PUBLIC=1 \
    CHECKOUT_PAYMENT_PROVIDER=simulator     CHECKOUT_DATA_MODE=demo
# MVP-003: demo (synthetic fixtures + Classic simulator) or production (no demo data at all).
# The mode is sealed into /app/.data on first start; use a separate volume per mode.
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules/tldts ./node_modules/tldts
COPY --from=build /app/apps ./apps
COPY --from=build /app/packages ./packages
COPY --from=build /app/prompts ./prompts
COPY --from=build /app/dist ./dist
RUN mkdir -p /app/.data && chown -R node:node /app/.data
USER node
VOLUME ["/app/.data"]
EXPOSE 5178
HEALTHCHECK --interval=30s --timeout=3s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# CHECKOUT_PUBLIC_ORIGIN must be set at run time, e.g. -e CHECKOUT_PUBLIC_ORIGIN=https://checkout.example.uz
CMD ["node", "apps/api/server.js"]
