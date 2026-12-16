import {
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { Profile, VerifyHuntSlugResponse } from '../types/database';
import { AuthContext } from './auth-context';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (userId: string): Promise<Profile | null> => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error || !data) {
      setProfile(null);
      return null;
    }

    const typedProfile = data as Profile;
    setProfile(typedProfile);
    return typedProfile;
  }, []);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      const {
        data: { session: initialSession },
      } = await supabase.auth.getSession();

      if (!active) return;
      setSession(initialSession);
      setUser(initialSession?.user ?? null);

      if (initialSession?.user) {
        await loadProfile(initialSession.user.id);
      } else {
        setProfile(null);
      }

      if (active) setLoading(false);
    }

    bootstrap();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);

      if (nextSession?.user) {
        // Defer DB fetch outside auth callback to avoid lock contention
        setTimeout(() => {
          void loadProfile(nextSession.user.id);
        }, 0);
      } else {
        setProfile(null);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadProfile]);

  const verifyPrivateSlug = useCallback(
    async (slug: string): Promise<VerifyHuntSlugResponse> => {
      const { data, error } = await supabase.rpc('verify_hunt_access_slug', {
        p_slug: slug,
      });

      if (error || !data) {
        return { valid: false };
      }

      return data as VerifyHuntSlugResponse;
    },
    []
  );

  const signInPlayerWithSlug = useCallback(
    async (slug: string, password: string): Promise<{ error: string | null }> => {
      const verification = await verifyPrivateSlug(slug);
      if (!verification.valid || !verification.login_email) {
        return {
          error:
            'This private invitation seal could not be recognized. Check your private URL or code.',
        };
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: verification.login_email,
        password,
      });

      if (error || !data.user) {
        return {
          error: 'The secret passphrase does not match this wax seal.',
        };
      }

      const loadedProfile = await loadProfile(data.user.id);
      if (!loadedProfile) {
        await supabase.auth.signOut();
        return { error: 'Expedition profile could not be verified.' };
      }

      return { error: null };
    },
    [loadProfile, verifyPrivateSlug]
  );

  const signInWithEmail = useCallback(
    async (
      email: string,
      password: string
    ): Promise<{ error: string | null; role?: Profile['role'] }> => {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error || !data.user) {
        return { error: 'Invalid credentials. Please verify your email and password.' };
      }

      const loadedProfile = await loadProfile(data.user.id);
      if (!loadedProfile) {
        await supabase.auth.signOut();
        return { error: 'Account profile not found.' };
      }

      return { error: null, role: loadedProfile.role };
    },
    [loadProfile]
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setProfile(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        loading,
        verifyPrivateSlug,
        signInPlayerWithSlug,
        signInWithEmail,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
