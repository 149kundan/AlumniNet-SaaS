import { Router } from 'express';
import {
  acceptInviteSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from '@alumninet/shared';
import { authenticate } from '../../core/middleware/authenticate.js';
import { authRateLimiter } from '../../core/middleware/rateLimiter.js';
import { resolveTenant } from '../../core/middleware/resolveTenant.js';
import { validate } from '../../core/middleware/validate.js';
import { authController } from './auth.controller.js';

export const authRouter = Router();

authRouter.post(
  '/register',
  resolveTenant,
  authRateLimiter,
  validate({ body: registerSchema }),
  authController.register,
);

authRouter.post(
  '/verify-email',
  resolveTenant,
  validate({ body: verifyEmailSchema }),
  authController.verifyEmail,
);

authRouter.post(
  '/login',
  resolveTenant,
  authRateLimiter,
  validate({ body: loginSchema }),
  authController.login,
);

authRouter.post('/refresh', resolveTenant, authController.refresh);

authRouter.post('/logout', resolveTenant, authController.logout);

authRouter.post(
  '/forgot-password',
  resolveTenant,
  authRateLimiter,
  validate({ body: forgotPasswordSchema }),
  authController.forgotPassword,
);

authRouter.post(
  '/reset-password',
  resolveTenant,
  authRateLimiter,
  validate({ body: resetPasswordSchema }),
  authController.resetPassword,
);

authRouter.post(
  '/accept-invite',
  resolveTenant,
  authRateLimiter,
  validate({ body: acceptInviteSchema }),
  authController.acceptInvite,
);

authRouter.get('/me', resolveTenant, authenticate(), authController.me);
