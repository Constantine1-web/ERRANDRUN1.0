export type AppRole = 'user' | 'runner' | 'admin' | string;
export type LoginIntent = 'auto' | 'user' | 'runner';

export interface RoleRouteResolution {
  destination: string;
  requiresRunnerVerification: boolean;
}

export function isSafeRelativePath(path?: string | null): path is string {
  if (!path) return false;
  const trimmed = path.trim();
  return trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.startsWith('/\\');
}

export function normalizeLoginIntent(raw?: string | null): LoginIntent {
  if (raw === 'runner') return 'runner';
  if (raw === 'user' || raw === 'requester' || raw === 'client') return 'user';
  return 'auto';
}

/**
 * Deterministic single source of truth for routing users after login, signup, or OAuth callback.
 * Preserves admin/runner separation while preventing unverified accounts from bypassing verification.
 */
export function resolvePostAuthRoute(params: {
  profileRole?: AppRole | null;
  verificationStatus?: string | null;
  intendedRole?: AppRole | null;
  preferredIntent?: LoginIntent;
  explicitNext?: string | null;
}): RoleRouteResolution {
  const {
    profileRole,
    intendedRole,
    preferredIntent = 'auto',
    explicitNext,
  } = params;

  const isPrivilegedRunner = profileRole === 'runner' || profileRole === 'admin';

  // 1. Honor explicit safe deep links first (never loop back onto auth pages)
  const isAuthLoopPath =
    explicitNext === '/login' ||
    explicitNext === '/signup' ||
    explicitNext?.startsWith('/auth/callback');

  if (isSafeRelativePath(explicitNext) && !isAuthLoopPath) {
    if (explicitNext.startsWith('/dashboard/admin') && profileRole !== 'admin') {
      return {
        destination: profileRole === 'runner' ? '/dashboard/runner' : '/dashboard/user',
        requiresRunnerVerification: false,
      };
    }
    if (
      explicitNext.startsWith('/dashboard/runner') &&
      !explicitNext.startsWith('/dashboard/runner/apply') &&
      !isPrivilegedRunner
    ) {
      return {
        destination: '/dashboard/verify',
        requiresRunnerVerification: true,
      };
    }
    return {
      destination: explicitNext,
      requiresRunnerVerification: false,
    };
  }

  // 2. Honor explicit intent selected during login / OAuth / signup
  if (preferredIntent === 'runner') {
    if (isPrivilegedRunner) {
      return { destination: '/dashboard/runner', requiresRunnerVerification: false };
    }
    return { destination: '/dashboard/verify', requiresRunnerVerification: true };
  }

  if (preferredIntent === 'user') {
    return { destination: '/dashboard/user', requiresRunnerVerification: false };
  }

  // 3. Auto-allocate strictly by verified database role first, then runner onboarding intent
  if (profileRole === 'admin') {
    return { destination: '/dashboard/admin', requiresRunnerVerification: false };
  }

  if (profileRole === 'runner') {
    return { destination: '/dashboard/runner', requiresRunnerVerification: false };
  }

  if (intendedRole === 'runner') {
    return { destination: '/dashboard/verify', requiresRunnerVerification: true };
  }

  return { destination: '/dashboard/user', requiresRunnerVerification: false };
}
