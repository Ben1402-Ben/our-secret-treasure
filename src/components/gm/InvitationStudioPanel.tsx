import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Lock,
  Save,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { FinalInvitationCard } from '../game/FinalInvitationCard';
import type { InvitationContentPayload } from '../../types/database';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

interface InvitationStudioPanelProps {
  sessionId: string;
}

const EMPTY_INVITATION: InvitationContentPayload = {
  headline: '',
  date_time_label: '',
  venue_name: '',
  venue_address: '',
  dress_code: '',
  romantic_message: '',
  image_storage_path: null,
  is_released: false,
  invitation_mode: 'demo',
};

export function InvitationStudioPanel({ sessionId }: InvitationStudioPanelProps) {
  const [form, setForm] = useState<InvitationContentPayload>(EMPTY_INVITATION);
  const [publishedState, setPublishedState] =
    useState<InvitationContentPayload | null>(null);
  const [hasDraft, setHasDraft] = useState(false);
  const [mode, setMode] = useState<'demo' | 'real'>('demo');
  const [confirmRelease, setConfirmRelease] = useState(false);
  const [showPreview, setShowPreview] = useState(true);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const applyStudioData = useCallback(
    (payload: {
      published: InvitationContentPayload;
      draft: Partial<InvitationContentPayload> | null;
    }) => {
      const pub = payload.published;
      setPublishedState(pub);
      setHasDraft(Boolean(payload.draft));
      const active = payload.draft ? { ...pub, ...payload.draft } : pub;
      setForm(active);
      setMode(active.invitation_mode === 'real' ? 'real' : 'demo');
      setConfirmRelease(false);
    },
    []
  );

  const loadState = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const { data, error } = await supabase.rpc('gm_get_invitation_studio_state', {
      p_session_id: sessionId,
    });
    setLoading(false);

    if (error) {
      setErrorMsg(error.message);
      return;
    }

    applyStudioData(
      data as {
        published: InvitationContentPayload;
        draft: Partial<InvitationContentPayload> | null;
      }
    );
  }, [sessionId, applyStudioData]);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data, error } = await supabase.rpc(
        'gm_get_invitation_studio_state',
        { p_session_id: sessionId }
      );
      if (!active) return;
      setLoading(false);
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      applyStudioData(
        data as {
          published: InvitationContentPayload;
          draft: Partial<InvitationContentPayload> | null;
        }
      );
    })();
    return () => {
      active = false;
    };
  }, [sessionId, applyStudioData]);

  // Resolve short-lived signed URL for Owner Preview when an image_storage_path is set
  useEffect(() => {
    const path = form.image_storage_path;
    if (!path) {
      return;
    }
    let active = true;
    (async () => {
      const { data } = await supabase.storage
        .from('memories')
        .createSignedUrl(path, 300);
      if (active) {
        setPreviewImageUrl(data?.signedUrl ?? null);
      }
    })();
    return () => {
      active = false;
    };
  }, [form.image_storage_path]);

  const effectivePreviewUrl = form.image_storage_path ? previewImageUrl : null;

  async function handleSaveDraft() {
    setBusy('draft');
    setErrorMsg(null);
    setStatusMsg(null);
    const draftPayload: InvitationContentPayload = {
      ...form,
      invitation_mode: mode,
    };
    const { error } = await supabase.rpc('gm_save_invitation_draft', {
      p_session_id: sessionId,
      p_draft_json: draftPayload,
    });
    setBusy(null);
    if (error) {
      setErrorMsg(error.message);
      return;
    }
    setHasDraft(true);
    setStatusMsg(
      'Invitation draft saved safely. Mie’s Final Sanctuary state was not changed.'
    );
  }

  async function handlePublish(release: boolean) {
    if (release && !confirmRelease) {
      setErrorMsg(
        'Please check the explicit release confirmation box before releasing the invitation to Mie.'
      );
      return;
    }
    setBusy(release ? 'release' : 'seal');
    setErrorMsg(null);
    setStatusMsg(null);

    const { error } = await supabase.rpc('gm_publish_invitation', {
      p_session_id: sessionId,
      p_invitation_json: {
        headline: form.headline,
        date_time_label: form.date_time_label,
        venue_name: form.venue_name,
        venue_address: form.venue_address,
        dress_code: form.dress_code,
        romantic_message: form.romantic_message,
        image_storage_path: form.image_storage_path,
      },
      p_release: release,
      p_mode: mode,
      p_confirm_release: release ? confirmRelease : false,
    });

    setBusy(null);
    if (error) {
      setErrorMsg(error.message);
      return;
    }

    setConfirmRelease(false);
    setStatusMsg(
      release
        ? `Invitation published and RELEASED (${mode === 'real' ? 'Real' : 'Fictional Demo'} mode). Mie can now unseal it once she finishes all 12 trials, 3 fragments, and map assembly.`
        : 'Invitation saved and Sanctuary kept SEALED. Mie cannot view it until you explicitly release it.'
    );
    await loadState();
  }

  async function handleUploadPicture(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setErrorMsg(
        'Unsupported file type. Upload a PNG, JPEG, or WebP picture only (video is not supported).'
      );
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setErrorMsg('Picture exceeds the 10 MB limit.');
      return;
    }

    const ext =
      file.type === 'image/png'
        ? 'png'
        : file.type === 'image/webp'
          ? 'webp'
          : 'jpg';
    const path = `rewards/invitation-${Date.now()}.${ext}`;

    setBusy('upload');
    setErrorMsg(null);
    setStatusMsg(null);

    const { error } = await supabase.storage.from('memories').upload(path, file, {
      contentType: file.type,
      upsert: false,
    });

    setBusy(null);
    if (error) {
      setErrorMsg(error.message);
      return;
    }

    setForm((prev) => ({ ...prev, image_storage_path: path }));
    setStatusMsg(
      'Private invitation picture uploaded to the locked memories vault. Save draft or publish to apply.'
    );
  }

  if (loading) {
    return (
      <div className="velvet-panel rounded-xl p-6 text-center text-sm text-[#f4ebda]/80">
        Loading Final Sanctuary Invitation Studio…
      </div>
    );
  }

  return (
    <div
      id="studio-invitation-panel"
      className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start"
    >
      {/* Left Column: Editor + Explicit Release Controls */}
      <div className="velvet-panel rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#c7a052]/25">
          <div>
            <h3 className="font-display text-xl font-semibold text-[#f4ebda]">
              Final Sanctuary Invitation
            </h3>
            <p className="text-xs text-[#e2c27a]/80">
              Draft and preview safely. Owner preview never unlocks the
              Sanctuary for Mie.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {publishedState?.is_released ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#173526] border border-[#52c784]/60 px-2.5 py-1 text-[11px] font-semibold text-[#9ae6b4]">
                <Unlock className="w-3 h-3" />
                Released ({publishedState.invitation_mode})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#4f161b] border border-[#e07076]/50 px-2.5 py-1 text-[11px] font-semibold text-[#ffd2d5]">
                <Lock className="w-3 h-3" />
                Sealed (Not Released)
              </span>
            )}
            {hasDraft && (
              <span className="rounded-full bg-[#3a2a12] border border-[#d4ae60]/50 px-2 py-0.5 text-[10px] uppercase tracking-wider text-[#f4d78e]">
                Draft Saved
              </span>
            )}
          </div>
        </div>

        {statusMsg && (
          <div className="rounded-lg bg-[#173526] border border-[#52c784]/50 px-3.5 py-2.5 text-xs text-[#c6f6d5] flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{statusMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="rounded-lg bg-[#4f161b] border border-[#e07076]/60 px-3.5 py-2.5 text-xs text-[#ffd2d5] flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Invitation Mode Selector */}
        <div className="space-y-1.5">
          <label className="block text-[11px] uppercase tracking-wider text-[#e2c27a] font-semibold">
            Invitation Mode
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              id="studio-invitation-mode-demo"
              type="button"
              onClick={() => setMode('demo')}
              className={`rounded-lg px-3 py-2 text-xs font-semibold border cursor-pointer transition ${
                mode === 'demo'
                  ? 'bg-[#d4ae60] text-[#171007] border-[#f4d78e]'
                  : 'bg-[#10241b] text-[#f4ebda]/80 border-[#c7a052]/30 hover:border-[#e5c278]'
              }`}
            >
              Fictional Demo Invitation
            </button>
            <button
              id="studio-invitation-mode-real"
              type="button"
              onClick={() => setMode('real')}
              className={`rounded-lg px-3 py-2 text-xs font-semibold border cursor-pointer transition ${
                mode === 'real'
                  ? 'bg-[#8d232b] text-[#faf4e6] border-[#f4d78e]'
                  : 'bg-[#10241b] text-[#f4ebda]/80 border-[#c7a052]/30 hover:border-[#e5c278]'
              }`}
            >
              Real Private Invitation
            </button>
          </div>
        </div>

        {/* Editable Invitation Fields */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label
              htmlFor="studio-inv-headline"
              className="block text-[11px] uppercase tracking-wider text-[#e2c27a] mb-1"
            >
              Invitation Title / Headline
            </label>
            <input
              id="studio-inv-headline"
              type="text"
              value={form.headline}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, headline: e.target.value }))
              }
              className="w-full rounded-lg bg-[#0c1d16] border border-[#c7a052]/35 px-3 py-2 text-sm text-[#f4ebda]"
            />
          </div>

          <div>
            <label
              htmlFor="studio-inv-datetime"
              className="block text-[11px] uppercase tracking-wider text-[#e2c27a] mb-1"
            >
              Date &amp; Time
            </label>
            <input
              id="studio-inv-datetime"
              type="text"
              value={form.date_time_label}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, date_time_label: e.target.value }))
              }
              className="w-full rounded-lg bg-[#0c1d16] border border-[#c7a052]/35 px-3 py-2 text-sm text-[#f4ebda]"
            />
          </div>

          <div>
            <label
              htmlFor="studio-inv-dress"
              className="block text-[11px] uppercase tracking-wider text-[#e2c27a] mb-1"
            >
              Dress Code (Optional)
            </label>
            <input
              id="studio-inv-dress"
              type="text"
              value={form.dress_code}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, dress_code: e.target.value }))
              }
              className="w-full rounded-lg bg-[#0c1d16] border border-[#c7a052]/35 px-3 py-2 text-sm text-[#f4ebda]"
            />
          </div>

          <div>
            <label
              htmlFor="studio-inv-venue"
              className="block text-[11px] uppercase tracking-wider text-[#e2c27a] mb-1"
            >
              Place / Venue Name
            </label>
            <input
              id="studio-inv-venue"
              type="text"
              value={form.venue_name}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, venue_name: e.target.value }))
              }
              className="w-full rounded-lg bg-[#0c1d16] border border-[#c7a052]/35 px-3 py-2 text-sm text-[#f4ebda]"
            />
          </div>

          <div>
            <label
              htmlFor="studio-inv-address"
              className="block text-[11px] uppercase tracking-wider text-[#e2c27a] mb-1"
            >
              Address / Directions
            </label>
            <input
              id="studio-inv-address"
              type="text"
              value={form.venue_address}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, venue_address: e.target.value }))
              }
              className="w-full rounded-lg bg-[#0c1d16] border border-[#c7a052]/35 px-3 py-2 text-sm text-[#f4ebda]"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="studio-inv-message"
              className="block text-[11px] uppercase tracking-wider text-[#e2c27a] mb-1"
            >
              Romantic Message
            </label>
            <textarea
              id="studio-inv-message"
              rows={5}
              value={form.romantic_message}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  romantic_message: e.target.value,
                }))
              }
              className="w-full rounded-lg bg-[#0c1d16] border border-[#c7a052]/35 px-3 py-2 text-sm text-[#f4ebda]"
            />
          </div>
        </div>

        {/* Private Picture Upload (PNG/JPEG/WebP only — No Video) */}
        <div className="rounded-lg bg-[#0c1d16] border border-[#c7a052]/25 p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#f4ebda]">
                Attached Private Picture (PNG / JPEG / WebP)
              </p>
              <p className="text-[11px] text-[#e2c27a]/75">
                Stored privately in Supabase Storage; inaccessible to Mie until
                the Sanctuary is unsealed.
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#1c3d2d] border border-[#c7a052]/45 px-3 py-1.5 text-xs font-semibold text-[#f4ebda] hover:bg-[#244e3a] cursor-pointer shrink-0">
              <Upload className="w-3.5 h-3.5" />
              <span>{busy === 'upload' ? 'Uploading…' : 'Upload Picture'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleUploadPicture}
                className="hidden"
              />
            </label>
          </div>

          {form.image_storage_path && (
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#c7a052] pt-1">
              <span className="truncate font-mono">{form.image_storage_path}</span>
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({ ...prev, image_storage_path: null }))
                }
                className="inline-flex items-center gap-1 text-[#f39c9c] hover:underline cursor-pointer shrink-0"
              >
                <Trash2 className="w-3 h-3" />
                Remove
              </button>
            </div>
          )}
        </div>

        {/* Draft + Distinct Release Controls */}
        <div className="pt-2 border-t border-[#c7a052]/25 space-y-3">
          <div className="flex flex-wrap gap-2">
            <button
              id="studio-save-invitation-draft-btn"
              type="button"
              disabled={busy !== null}
              onClick={() => void handleSaveDraft()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1c3d2d] border border-[#c7a052]/45 px-3.5 py-2 text-xs font-semibold text-[#f4ebda] hover:bg-[#244e3a] cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {busy === 'draft' ? 'Saving Draft…' : 'Save Invitation Draft'}
            </button>

            <button
              id="studio-save-sealed-invitation-btn"
              type="button"
              disabled={busy !== null}
              onClick={() => void handlePublish(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#c7a052]/40 px-3.5 py-2 text-xs font-semibold text-[#e2c27a] hover:bg-[#193226] cursor-pointer disabled:opacity-50"
            >
              <Lock className="w-3.5 h-3.5" />
              {busy === 'seal' ? 'Saving…' : 'Publish & Keep Sealed'}
            </button>

            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#c7a052]/30 px-3 py-2 text-xs text-[#f4ebda]/85 hover:bg-[#152c21] cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              {showPreview ? 'Hide Preview' : 'Show Preview'}
            </button>
          </div>

          <div className="rounded-lg bg-[#2a1215]/70 border border-[#d97b82]/45 p-3.5 space-y-2.5">
            <p className="text-xs font-semibold text-[#ffd9dc]">
              Distinct Sanctuary Release Confirmation
            </p>
            <label className="flex items-start gap-2 text-xs text-[#f4ebda]/90 cursor-pointer">
              <input
                id="studio-confirm-release-invitation"
                type="checkbox"
                checked={confirmRelease}
                onChange={(e) => setConfirmRelease(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I explicitly confirm releasing this{' '}
                <strong>
                  {mode === 'real' ? 'REAL private' : 'fictional DEMO'}
                </strong>{' '}
                invitation so Mie can unseal it after completing all 12 trials,
                all 3 map fragments, and map assembly.
              </span>
            </label>

            <button
              id="studio-release-invitation-btn"
              type="button"
              disabled={!confirmRelease || busy !== null}
              onClick={() => void handlePublish(true)}
              className="w-full rounded-lg bg-gradient-to-r from-[#c79844] via-[#e2b969] to-[#c79844] text-[#171007] font-semibold text-xs uppercase tracking-wider py-2.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {busy === 'release'
                ? 'Releasing Invitation…'
                : mode === 'real'
                  ? 'Confirm & Release Real Invitation to Sanctuary'
                  : 'Confirm & Release Fictional Demo Invitation'}
            </button>
          </div>
        </div>
      </div>

      {/* Right Column: Live Isolated Owner Preview (Reuses Exact Player Frame) */}
      {showPreview && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs uppercase tracking-wider text-[#e2c27a] font-semibold">
              Live Owner Preview (Isolated — Does Not Unlock for Mie)
            </span>
          </div>
          <FinalInvitationCard
            invitation={{ ...form, invitation_mode: mode }}
            previewMode
            previewImageUrl={effectivePreviewUrl}
          />
        </div>
      )}
    </div>
  );
}
