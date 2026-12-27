import { createRequire } from 'node:module';
import { Router } from 'express';
import helmet from 'helmet';
import { createOpenApi } from './OpenApi.ts';

export function createDocsRoutes() {
  // A imagem de produção não instala o Swagger UI.
  const swagger: typeof import('swagger-ui-express') = createRequire(
    import.meta.url,
  )('swagger-ui-express');
  const router = Router({ caseSensitive: true, strict: true });
  const spec = createOpenApi();
  const options = {
    customSiteTitle: 'Kanban API',
    swaggerUrl: '/api/docs/openapi.json',
    swaggerOptions: { validatorUrl: null, queryConfigEnabled: false },
  };

  router.use(
    helmet.contentSecurityPolicy({
      directives: { upgradeInsecureRequests: null, connectSrc: ["'self'"] },
    }),
  );
  router.get('/openapi.json', (_request, response) => response.json(spec));
  router.use(...swagger.serveFiles(undefined, options));
  router.get('/', swagger.setup(null, options));
  return router;
}
