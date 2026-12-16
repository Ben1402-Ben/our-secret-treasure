import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, KeyRound, Mail, Shield } from 'lucide-react';
import { useAuth } from '../context/auth-context';
import { BrassCompassBadge } from '../components/vintage/BrassCompassBadge';
import { OrnamentalDivider } from '../components/vintage/OrnamentalDivider';

export function GmLoginPage() {
  const navigate = useNavigate();
  const { user, profile, signInWithEmail, signOut } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (user && profile) {
      if (profile.role === 'game_master') {
        navigate('/gm/content', { replace: true });
      } else {
        navigate('/expedition', { replace: true });
      }
    }
  }, [user, profile, navigate]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    if (!email.trim() || !password) {
      setErrorMessage('Enter both Game Master email and password.');
      return;
    }

    setSubmitting(true);
    const { error, role } = await signInWithEmail(email, password);
    setSubmitting(false);

    if (error) {
      setErrorMessage(error);
      return;
    }

    if (role !== 'game_master') {
      await signOut();
      setErrorMessage(
        'Access denied: this desk is reserved exclusively for the Game Master.'
      );
      return;
    }

    navigate('/gm/content', { replace: true });
  }

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center px-4 py-10 relative">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55 }}
        className="w-full max-w-md velvet-panel brass-double-frame rounded-xl p-7 sm:p-9"
      >
        <div className="relative z-10">
          <div className="flex flex-col items-center text-center">
            <BrassCompassBadge size="md" bearing={320} />
            <p className="mt-4 text-[11px] uppercase tracking-[0.28em] text-[#d4ae60]">
              Restricted Cartographer&apos;s Ledger
            </p>
            <h1 className="mt-1.5 text-3xl sm:text-4xl font-semibold text-[#f4ebda]">
              Game Master Desk
            </h1>
            <p className="mt-2 text-sm italic text-[#f4ebda]/70">
              Authenticate to oversee Mie&apos;s expedition in real time.
            </p>
          </div>

          <OrnamentalDivider tone="gold" />

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="gm-email-input"
                className="block text-xs uppercase tracking-[0.2em] text-[#e2c27a] mb-1.5"
              >
                Game Master Email
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 text-[#c7a052] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="gm-email-input"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="gamemaster@oursecrettreasure.local"
                  className="input-velvet w-full rounded-lg pl-10 pr-4 py-3 placeholder:text-[#f4ebda]/35"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="gm-password-input"
                className="block text-xs uppercase tracking-[0.2em] text-[#e2c27a] mb-1.5"
              >
                Vault Password
              </label>
              <div className="relative">
                <KeyRound
                  className="w-4 h-4 text-[#c7a052] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="gm-password-input"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter Game Master password"
                  className="input-velvet w-full rounded-lg pl-10 pr-4 py-3 placeholder:text-[#f4ebda]/35"
                />
              </div>
            </div>

            {errorMessage && (
              <div
                id="gm-login-error"
                role="alert"
                className="rounded-lg border border-[#b2343d]/60 bg-[#761a21]/30 px-4 py-3 text-sm text-[#f7d2d5]"
              >
                {errorMessage}
              </div>
            )}

            <button
              id="gm-signin-btn"
              type="submit"
              disabled={submitting}
              className="btn-brass w-full rounded-lg py-3.5 px-5 font-display text-lg font-bold tracking-[0.12em] uppercase flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Shield className="w-4 h-4" aria-hidden="true" />
              {submitting ? 'Authenticating…' : 'Enter Control Ledger'}
            </button>
          </form>

          <div className="mt-6 text-center">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.2em] text-[#d4ae60]/75 hover:text-[#f1dfa9] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Return to Private Invitation Gate
            </Link>
          </div>
        </div>
      </motion.div>
    </main>
  );
}
