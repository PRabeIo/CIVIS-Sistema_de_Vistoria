# O2: imagem de produção da API. Build com tsc; roda `node dist/server.js` (sem tsx nem devDependencies).
# Na subida aplica as migrations pendentes (idempotente) e inicia o servidor.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/migrations ./migrations
# migrate.js usa dist/config/db (src/ é TypeScript e não vai para a imagem)
COPY --from=build /app/scripts/migrate.js ./scripts/migrate.js
# storage privado (STORAGE_DIR, relatórios e fotos) e avatares/imagens públicas
RUN mkdir -p storage uploads/clientes uploads/funcionarios uploads/empreendimentos && chown -R node:node storage uploads
USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh", "-c", "node scripts/migrate.js && node dist/server.js"]
