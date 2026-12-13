import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  Briefcase,
  Building2,
  Calendar,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  ShieldCheck,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { USER_ROLES, type UserRole } from '@alumninet/shared';
import { useAuth } from '@/app/providers/AuthProvider';
import { useTenant } from '@/app/providers/TenantProvider';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/cn';

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
  roles?: UserRole[];
  badge?: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    label: 'Dashboard',
    to: '/app',
    icon: LayoutDashboard,
    end: true,
  },
  {
    label: 'Alumni Directory',
    to: '/app/directory',
    icon: Users,
    roles: [USER_ROLES.INSTITUTION_ADMIN, USER_ROLES.ALUMNI, USER_ROLES.STUDENT],
    badge: 'Phase 2',
  },
  {
    label: 'Mentorship',
    to: '/app/mentorship',
    icon: GraduationCap,
    roles: [USER_ROLES.ALUMNI, USER_ROLES.STUDENT],
    badge: 'Phase 4',
  },
  {
    label: 'Jobs & Internships',
    to: '/app/jobs',
    icon: Briefcase,
    roles: [USER_ROLES.INSTITUTION_ADMIN, USER_ROLES.ALUMNI, USER_ROLES.STUDENT],
    badge: 'Phase 5',
  },
  {
    label: 'Events',
    to: '/app/events',
    icon: Calendar,
    roles: [USER_ROLES.INSTITUTION_ADMIN, USER_ROLES.ALUMNI, USER_ROLES.STUDENT],
    badge: 'Phase 5',
  },
  {
    label: 'Messages',
    to: '/app/messages',
    icon: MessageSquare,
    roles: [USER_ROLES.INSTITUTION_ADMIN, USER_ROLES.ALUMNI, USER_ROLES.STUDENT],
    badge: 'Phase 6',
  },
  {
    label: 'Institution Admin',
    to: '/app/admin',
    icon: ShieldCheck,
    roles: [USER_ROLES.INSTITUTION_ADMIN],
    badge: 'Phase 3',
  },
  {
    label: 'Platform Console',
    to: '/app/platform',
    icon: Building2,
    roles: [USER_ROLES.SUPER_ADMIN],
    badge: 'Phase 3',
  },
  {
    label: 'My Profile',
    to: '/app/profile',
    icon: UserCircle,
    badge: 'Phase 2',
  },
];

export function AppLayout() {
  const { user, logout } = useAuth();
  const { tenant } = useTenant();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const visibleNavItems = NAV_ITEMS.filter(
    (item) => !item.roles || (user && item.roles.includes(user.role)),
  );

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav className="flex-1 space-y-1 px-3 py-4">
      {visibleNavItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
              )
            }
          >
            <span className="flex items-center gap-2.5">
              <Icon className="h-4 w-4 shrink-0" />
              {item.label}
            </span>
            {item.badge && (
              <span className="rounded bg-secondary/80 px-1.5 py-0.5 text-[10px] font-normal text-muted-foreground">
                {item.badge}
              </span>
            )}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-card lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-border px-4">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <GraduationCap className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <Link to="/" className="block truncate text-sm font-bold text-foreground">
              {tenant?.name ?? 'AlumniNet'}
            </Link>
            <p className="truncate text-[11px] text-muted-foreground">
              {tenant?.planCode ?? 'SAAS'} Workspace
            </p>
          </div>
        </div>

        {renderNavLinks()}

        <div className="border-t border-border p-4">
          <div className="mb-3 rounded-md bg-secondary/60 p-2.5">
            <p className="truncate text-xs font-semibold text-foreground">
              {user?.profile.fullName}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">{user?.email}</p>
            <span className="mt-1 inline-block rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
              {user?.role}
            </span>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start"
            onClick={() => void logout()}
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-foreground/30 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 flex w-64 flex-col bg-card shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <span className="truncate text-sm font-bold">{tenant?.name ?? 'AlumniNet'}</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md p-1 text-muted-foreground hover:bg-secondary"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border bg-card px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{tenant?.name ?? 'AlumniNet'}</span>
              <span>/</span>
              <span className="rounded bg-secondary px-2 py-0.5 font-mono text-[11px]">
                {tenant?.slug}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-muted-foreground sm:inline">
              {user?.profile.fullName}
            </span>
            <Button variant="ghost" size="sm" onClick={() => void logout()} className="lg:hidden">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}