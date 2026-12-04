import swaggerJsdoc from 'swagger-jsdoc';
import { env } from './env.js';

export const swaggerSpec = swaggerJsdoc({
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'AlumniNet Multi-Tenant SaaS API',
      version: '0.1.0',
      description:
        'Production-oriented multi-tenant alumni networking, mentorship, jobs, events, and institutional SaaS API.',
    },
    servers: [
      {
        url: `http://localhost:${env.PORT}${env.API_PREFIX}`,
        description: 'Local Development Server',
      },
    ],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
        TenantSlugHeader: {
          type: 'apiKey',
          in: 'header',
          name: 'X-Tenant-Slug',
          description: 'Institution slug for tenant resolution in dev/API clients',
        },
      },
    },
  },
  apis: ['./src/modules/**/*.routes.ts'],
});
