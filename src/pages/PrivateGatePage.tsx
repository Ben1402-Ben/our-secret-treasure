import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Compass, KeyRound, Lock } from 'lucide-react';
import { useAuth } from '../context/auth-context';
import { WaxSealEmblem } from '../components/vintage/WaxSealEmblem';
import { OrnamentalDivider } from '../components/vintage/OrnamentalDivider';
import { AtmosphereLayer } from '../components/world/AtmosphereLayer';
import { playDiscoveryChord, playPaperRustle, playWrongChime } from '../lib/sound';
import type { VerifyHuntSlugResponse } from '../types/database';

export function PrivateGatePage() {
  const { slug: urlSlug } = useParams<{ slug?: string }>();
  const navigate = useNavigate();
  const {
    user,
    profile,
    verifyPrivateSlug,
    signInPlayerWithSlug,
    signInWithEmail,
  } = useAuth();

  const [slugInput, setSlugInput] = useState(urlSlug ?? '');
  const [password, setPassword] = useState('');
  const [slugLookup, setSlugLookup] = useState<{
    slug: string;
    info: VerifyHuntSlugResponse;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const checkingSlug = Boolean(urlSlug && slugLookup?.slug !== urlSlug);
  const slugInfo =
    urlSlug && slugLookup?.slug === urlSlug ? slugLookup.info : null;

  useEffect(() => {
    if (user && profile) {
      navigate(profile.role === 'game_master' ? '/gm' : '/expedition', {
        replace: true,
      });
    }
  }, [user, profile, navigate]);

  useEffect(() => {
    if (!urlSlug) return;

    let cancelled = false;
    verifyPrivateSlug(urlSlug).then((res) => {
      if (cancelled) return;
      setSlugLookup({ slug: urlSlug, info: res });
    });

    return () => {
      cancelled = true;
    };
  }, [urlSlug, verifyPrivateSlug]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    const activeSlug = (urlSlug ?? slugInput).trim();
    if (!activeSlug) {
      setErrorMessage('Inscribe your private voyage code to find your letter.');
      playWrongChime();
      return;
    }
    if (!password) {
      setErrorMessage('Inscribe your secret passphrase to break the wax seal.');
      playWrongChime();
      return;
    }

    playPaperRustle();
    setSubmitting(true);
    const { error } =
      urlSlug && slugInfo?.valid && slugInfo.login_email
        ? await signInWithEmail(slugInfo.login_email, password)
        : await signInPlayerWithSlug(activeSlug, password);
    setSubmitting(false);

    if (error) {
      playWrongChime();
      setErrorMessage(
        urlSlug && slugInfo?.valid
          ? 'The secret passphrase does not match this wax seal.'
          : error
      );
      return;
    }

    playDiscoveryChord();
    navigate('/expedition', { replace: true });
  }

  const isRecognizedUrl = Boolean(urlSlug && slugInfo?.valid);
  const isInvalidUrl = Boolean(
    urlSlug && !checkingSlug && slugInfo && !slugInfo.valid
  );

  return (
    <main className="min-h-dvh relative flex flex-col items-center justify-between px-4 py-7 sm:py-10 overflow-hidden">
      {/* Full-Bleed Captain's Cabin Wooden Desk Environment */}
      <div
        className="fixed inset-0 bg-cover bg-center scale-[1.02]"
        style={{ backgroundImage: 'url(/assets/cabin-desk.jpg)' }}
        aria-hidden="true"
      />
      <div
        className="fixed inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(6,16,23,0.68) 0%, rgba(16,11,7,0.52) 48%, rgba(6,16,23,0.88) 100%)',
        }}
        aria-hidden="true"
      />

      <AtmosphereLayer variant="cabin" />

      {/* Title Floating Above the Desk */}
      <motion.header
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7 }}
        className="relative z-10 text-center max-w-lg mt-1"
      >
        <p className="text-[11px] uppercase tracking-[0.34em] text-[#f6c46d]/90 font-medium drop-shadow">
          Aboard the Midnight Compass • Private Passage
        </p>
        <h1 className="mt-2 text-4xl sm:text-5xl font-semibold text-[#faf4e6] tracking-[0.04em] drop-shadow-[0_4px_18px_rgba(0,0,0,0.8)]">
          {isRecognizedUrl ? slugInfo?.hunt_title : 'Our Secret Treasure'}
        </h1>
        <p className="mt-1.5 text-base sm:text-lg italic text-[#f4e2b0]/90 drop-shadow">
          {isRecognizedUrl
            ? `A wax-sealed letter rests on the captain's desk for ${slugInfo?.player_name}`
            : 'Step inside the captain’s cabin and unseal the letter awaiting you'}
        </p>
      </motion.header>

      {/* Wax-Sealed Handwritten Letter Resting Directly on the Oak Desk */}
      <motion.section
        initial={{ opacity: 0, y: 20, rotate: -0.7 }}
        animate={{ opacity: 1, y: 0, rotate: -0.4 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-md my-6"
      >
        <div className="parchment-sheet brass-double-frame rounded-sm p-6 sm:p-8">
          <div className="relative z-10">
            <div className="flex flex-col items-center text-center">
              <WaxSealEmblem size="lg" interactive />
              <p className="mt-4 text-[11px] uppercase tracking-[0.28em] text-[#785720] font-semibold">
                {checkingSlug
                  ? 'Inspecting Wax Seal…'
                  : isRecognizedUrl
                    ? 'Private Seal Verified'
                    : 'Sealed Dispatch'}
              </p>
              <p className="mt-1.5 text-[16px] italic text-[#493624] leading-relaxed">
                {isRecognizedUrl
                  ? `Welcome aboard, ${slugInfo?.player_name}. Whisper your secret passphrase to break the seal.`
                  : 'Enter your private voyage code and secret passphrase to break the seal.'}
              </p>
            </div>

            <OrnamentalDivider tone="ink" />

            {isInvalidUrl && (
              <div
                role="alert"
                className="mb-4 border-l-2 border-[#8f222a] bg-[#8f222a]/10 px-3.5 py-2.5 text-sm text-[#581117]"
              >
                This wax seal code was not found in the ship’s manifest. Enter
                your private code below.
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              {(!isRecognizedUrl || isInvalidUrl) && (
                <div>
                  <label
                    htmlFor="private-code-input"
                    className="block text-[11px] uppercase tracking-[0.22em] font-semibold text-[#493624] mb-1"
                  >
                    Private Voyage Code
                  </label>
                  <div className="relative flex items-center">
                    <Compass
                      className="w-4 h-4 text-[#785720] absolute left-1 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="private-code-input"
                      type="text"
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={slugInput}
                      onChange={(e) => setSlugInput(e.target.value)}
                      placeholder="Enter your private voyage code…"
                      className="ink-line-input w-full pl-7 pr-2 py-2 placeholder:text-[#91765a]/70 placeholder:italic placeholder:text-base"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="player-password-input"
                  className="block text-[11px] uppercase tracking-[0.22em] font-semibold text-[#493624] mb-1"
                >
                  Secret Passphrase
                </label>
                <div className="relative flex items-center">
                  <KeyRound
                    className="w-4 h-4 text-[#785720] absolute left-1 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="player-password-input"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Inscribe your passphrase…"
                    className="ink-line-input w-full pl-7 pr-2 py-2 placeholder:text-[#91765a]/70 placeholder:italic placeholder:text-base"
                  />
                </div>
              </div>

              {errorMessage && (
                <div
                  id="gate-error-alert"
                  role="alert"
                  className="border-l-2 border-[#8f222a] bg-[#8f222a]/10 px-3.5 py-2.5 text-sm text-[#581117]"
                >
                  {errorMessage}
                </div>
              )}

              <button
                id="unseal-expedition-btn"
                type="submit"
                disabled={submitting || checkingSlug}
                className="btn-wax w-full rounded-sm py-3.5 px-5 font-display text-base sm:text-lg font-semibold tracking-[0.14em] uppercase whitespace-nowrap flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
              >
                <Lock className="w-4 h-4" aria-hidden="true" />
                {submitting ? 'Breaking Wax Seal…' : 'Unseal the Expedition'}
              </button>
            </form>
          </div>
        </div>
      </motion.section>

      {/* Discreet Game Master Desk Entrance */}
      <footer className="relative z-10 text-center">
        <Link
          id="gm-login-link"
          to="/gm/login"
          className="text-xs uppercase tracking-[0.24em] text-[#e3c178]/75 hover:text-[#faf4e6] transition-colors py-2 px-4 inline-block drop-shadow"
        >
          Cartographer&apos;s Desk • Game Master Access
        </Link>
      </footer>
    </main>
  );
}
