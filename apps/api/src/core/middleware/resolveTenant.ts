import type { NextFunction, Request, Response } from 'express';
import { ERROR_CODES } from '@alumninet/shared';
import { env } from '../../config/env.js';
import { TenantModel } from '../../modules/tenants/tenant.model.js';
import { tenantContext } from '../context/tenantContext.js';
import { AppError } from '../errors/AppError.js';

const RESERVED_SUBDOMAINS = new Set(['www', 'app', 'api', 'admin']);

function extractSlugFromHost(hostHeader: string | undefined): string | null {
  if (!hostHeader) return null;
  const hostname = hostHeader.split(':')[0]?.toLowerCase();
  if (!hostname || hostname === 'localhost' || hostname === '127.0.0.1') {
    return null;
  }

  const baseDomain = env.APP_BASE_DOMAIN.toLowerCase();
  if (hostname.endsWith(`.${baseDomain}`)) {
    const sub = hostname.slice(0, -(baseDomain.length + 1));
    if (sub && !sub.includes('.') && !RESERVED_SUBDOMAINS.has(sub)) {
      return sub;
    }
  }
  return null;
}

export async function resolveTenant(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const headerSlug = req.header('x-tenant-slug')?.trim().toLowerCase();
    const subdomainSlug = extractSlugFromHost(req.header('host'));
    const slug = headerSlug || subdomainSlug;

    let tenant = slug ? await TenantModel.findOne({ slug }).lean() : null;

    if (!tenant && req.header('host')) {
      const hostname = req.header('host')!.split(':')[0]?.toLowerCase();
      if (hostname && hostname !== 'localhost' && hostname !== '127.0.0.1') {
        tenant = await TenantModel.findOne({ customDomain: hostname }).lean();
      }
    }

    if (!tenant) {
      throw new AppError({
        message: slug
          ? `Institution workspace "${slug}" was not found`
          : 'Institution identifier (subdomain or X-Tenant-Slug header) is required',
        statusCode: slug ? 404 : 400,
        code: slug ? ERROR_CODES.TENANT_NOT_FOUND : ERROR_CODES.TENANT_REQUIRED,
      });
    }

    if (tenant.status === 'SUSPENDED') {
      throw new AppError({
        message: 'This institution workspace is currently suspended',
        statusCode: 403,
        code: ERROR_CODES.TENANT_SUSPENDED,
      });
    }

    req.tenant = tenant;
    tenantContext.update({
      tenantId: tenant._id.toString(),
      tenantSlug: tenant.slug,
    });

    next();
  } catch (err) {
    next(err);
  }
}
