import { NextRequest, NextResponse } from 'next/server';
import { createClient, User } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

// Service-role Supabase client for administrative/bypass operations on server
export const adminSupabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

export interface AuthContext {
  user: User;
  profile?: {
    id: string;
    role: 'user' | 'runner' | 'admin';
    verification_status: string;
    account_status?: string;
    full_name?: string;
  };
}

/**
 * Checks whether a request carries a valid CRON_SECRET Bearer token.
 */
export function isCronAuthorized(request: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get('authorization');
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) return true;
  if (process.env.NODE_ENV === 'development' && !cronSecret) return true;
  return false;
}

function decodeSupabaseCookieValue(raw: string): string | null {
  try {
    let value = raw;
    if (value.startsWith('base64-')) {
      value = Buffer.from(value.slice('base64-'.length), 'base64').toString('utf8');
    }
    if (value.startsWith('[')) {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed) && typeof parsed[0] === 'string') return parsed[0];
    } else if (value.startsWith('{')) {
      const parsed = JSON.parse(value);
      if (parsed?.access_token) return String(parsed.access_token);
    } else if (value.length > 20) {
      return value;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Extracts and cryptographically verifies the Supabase session token from the incoming request.
 * Checks Authorization header: 'Bearer <token>' or fallback to cookie tokens.
 */
export async function getAuthenticatedUser(request: NextRequest): Promise<{ user: User | null; error?: string }> {
  try {
    let token: string | null = null;

    const authHeader = request.headers.get('authorization');
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7).trim();
    }

    // Fallback: check Supabase cookie tokens if bearer header not present
    if (!token) {
      for (const cookie of request.cookies.getAll()) {
        if (cookie.name.includes('-auth-token') || cookie.name === 'sb-access-token') {
          const decoded = decodeSupabaseCookieValue(cookie.value);
          if (decoded) {
            token = decoded;
            break;
          }
        }
      }
    }

    if (!token) {
      return { user: null, error: 'No authorization token provided' };
    }

    // Verify token with Supabase Auth server
    const authClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data, error } = await authClient.auth.getUser(token);

    if (error || !data.user) {
      return { user: null, error: error?.message || 'Invalid or expired session token' };
    }

    return { user: data.user };
  } catch (err: any) {
    return { user: null, error: err?.message || 'Authentication error' };
  }
}

/**
 * Middleware function that mandates an authenticated user session.
 * Returns either AuthContext or an immediate 401 NextResponse.
 */
export async function requireAuth(
  request: NextRequest
): Promise<{ auth: AuthContext; response?: never } | { auth?: never; response: NextResponse }> {
  const { user, error } = await getAuthenticatedUser(request);

  if (!user || error) {
    return {
      response: NextResponse.json(
        { success: false, error: 'Unauthorized: Authentication required', details: error },
        { status: 401 }
      ),
    };
  }

  // Fetch verified profile role & account status from database using service client
  let profile: any = null;
  const fullProf = await adminSupabase
    .from('profiles')
    .select('id, role, verification_status, account_status, full_name')
    .eq('id', user.id)
    .maybeSingle();

  if (!fullProf.error) {
    profile = fullProf.data;
  } else {
    const baseProf = await adminSupabase
      .from('profiles')
      .select('id, role, verification_status, full_name')
      .eq('id', user.id)
      .maybeSingle();
    profile = baseProf.data;
  }

  if (profile?.role === 'suspended' || profile?.account_status === 'suspended') {
    return {
      response: NextResponse.json(
        { success: false, error: 'Forbidden: Account suspended by administrator' },
        { status: 403 }
      ),
    };
  }

  return {
    auth: {
      user,
      profile: profile || {
        id: user.id,
        role: 'user',
        verification_status: 'unverified',
      },
    },
  };
}

/**
 * Enforces that the request caller is an authenticated Administrator.
 * Returns 401 if unauthenticated, 403 if authenticated but not admin.
 */
export async function requireAdmin(
  request: NextRequest
): Promise<{ auth: AuthContext; response?: never } | { auth?: never; response: NextResponse }> {
  const authResult = await requireAuth(request);
  if (authResult.response) {
    return authResult;
  }

  const { auth } = authResult;
  if (auth.profile?.role !== 'admin') {
    return {
      response: NextResponse.json(
        { success: false, error: 'Forbidden: Administrator privileges required' },
        { status: 403 }
      ),
    };
  }

  return { auth };
}

/**
 * Enforces that the request caller is a registered Runner or Admin.
 */
export async function requireRunner(
  request: NextRequest
): Promise<{ auth: AuthContext; response?: never } | { auth?: never; response: NextResponse }> {
  const authResult = await requireAuth(request);
  if (authResult.response) {
    return authResult;
  }

  const { auth } = authResult;
  if (auth.profile?.role !== 'runner' && auth.profile?.role !== 'admin') {
    return {
      response: NextResponse.json(
        { success: false, error: 'Forbidden: Runner permissions required' },
        { status: 403 }
      ),
    };
  }

  return { auth };
}

/**
 * Enforces that the request caller is a verified student or admin.
 */
export async function requireVerifiedStudent(
  request: NextRequest
): Promise<{ auth: AuthContext; response?: never } | { auth?: never; response: NextResponse }> {
  const authResult = await requireAuth(request);
  if (authResult.response) {
    return authResult;
  }

  const { auth } = authResult;
  if (auth.profile?.verification_status !== 'verified' && auth.profile?.role !== 'admin') {
    return {
      response: NextResponse.json(
        { success: false, error: 'Forbidden: Verified student status required' },
        { status: 403 }
      ),
    };
  }

  return { auth };
}
