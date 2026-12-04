import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  API_PREFIX: z.string().default('/api/v1'),
  APP_BASE_DOMAIN: z.string().default('localhost'),
  CLIENT_ORIGIN_ALLOWLIST: z.string().default('http://localhost:5173'),

  MONGODB_URI: z
    .string()
    .min(1, 'MONGODB_URI is required')
    .default('mongodb://127.0.0.1:27017/alumninet_dev'),
  REDIS_URL: z.string().optional().transform((v) => (v && v.trim() !== '' ? v.trim() : undefined)),

  JWT_ACCESS_SECRET: z
    .string()
    .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters')
    .default('dev-only-access-secret-change-in-production-32chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),

  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),

  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default('AlumniNet <noreply@alumninet.app>'),

  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

if (parsed.data.NODE_ENV === 'production') {
  const missingProdSecrets: string[] = [];
  if (!process.env.MONGODB_URI) missingProdSecrets.push('MONGODB_URI');
  if (!process.env.JWT_ACCESS_SECRET) missingProdSecrets.push('JWT_ACCESS_SECRET');
  if (missingProdSecrets.length > 0) {
    console.error('Missing mandatory production environment variables:', missingProdSecrets);
    process.exit(1);
  }
}

export const env = parsed.data;
