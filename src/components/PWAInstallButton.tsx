import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'menu' | 'compact';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'menu' }) => {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isInIframe,
    isOfflineCached,
    cachingInProgress,
    install,
    cacheOfflineAssets,
  } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handlePrimaryClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    setShowGuideModal(true);
  };

  const appUrl = typeof window !== 'undefined' ? window.location.href : '';

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard denied
    }
  };

  return (
    <>
      {variant === 'menu' ? (
        <button
          type="button"
          onClick={handlePrimaryClick}
          className="flex items-center justify-between px-5 py-3 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 border border-emerald-400/50 text-white font-display text-base font-semibold tracking-wide transition-colors shadow-lg"
        >
          <span>DOWNLOAD / INSTALL GAME</span>
          <Download className="w-4 h-4" />
        </button>
      ) : (
        <button
          type="button"
          onClick={handlePrimaryClick}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600/85 hover:bg-emerald-500 border border-emerald-400/40 text-white text-xs font-semibold transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download / Install App</span>
        </button>
      )}

      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md rounded-2xl border border-stone-700 bg-stone-950 text-stone-100 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-stone-800">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-emerald-400" />
                <h3 className="font-display text-lg font-bold text-white">
                  Download & Install Nagar Five
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs sm:text-sm">
              {/* Step 1: Cache offline inside browser */}
              <div className="rounded-xl border border-stone-800 bg-stone-900/90 p-3.5 space-y-2.5">
                <div className="font-semibold text-white">
                  1. Save Offline Game Cache in Browser
                </div>
                <p className="text-xs text-stone-400">
                  Store the 3D assets, icons, and Pune Dhayari artwork in your device cache for fast offline play.
                </p>
                <button
                  type="button"
                  onClick={cacheOfflineAssets}
                  disabled={cachingInProgress}
                  className={`w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs font-bold transition-colors ${
                    isOfflineCached
                      ? 'bg-emerald-500 text-stone-950'
                      : 'bg-amber-500 hover:bg-amber-400 text-stone-950'
                  }`}
                >
                  {isOfflineCached ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Offline Cache Saved</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>{cachingInProgress ? 'Caching Assets...' : 'Save Offline Cache Now'}</span>
                    </>
                  )}
                </button>
              </div>

              {/* Step 2: Install onto Home Screen / Desktop */}
              <div className="rounded-xl border border-stone-800 bg-stone-900/90 p-3.5 space-y-2.5">
                <div className="font-semibold text-white">
                  2. Install onto Phone or Desktop
                </div>

                {isInIframe && (
                  <p className="text-xs text-amber-300">
                    Inside a preview frame, browsers pause the direct Install button. Open or copy the app link into Chrome or Safari to install onto your Home Screen:
                  </p>
                )}

                {isIOS ? (
                  <ol className="list-decimal list-inside space-y-1 text-xs text-stone-300">
                    <li>Open this game link directly in Safari.</li>
                    <li>Tap the <strong>Share</strong> icon in the Safari toolbar.</li>
                    <li>Tap <strong>Add to Home Screen</strong> to install as a full-screen game.</li>
                  </ol>
                ) : (
                  <ol className="list-decimal list-inside space-y-1 text-xs text-stone-300">
                    <li>Open this game link in Chrome or Edge (outside preview frame).</li>
                    <li>Tap browser menu <strong>⋮</strong> &rarr; <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                  </ol>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={copyLink}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-100 text-xs font-semibold transition-colors"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Link Copied' : 'Copy Game Link'}</span>
                  </button>
                  <a
                    href={appUrl}
                    target="_top"
                    rel="noreferrer"
                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Full Tab</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-lg border border-amber-400/50 bg-stone-950/95 px-3 py-1.5 text-xs font-semibold text-amber-300 shadow-lg">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline Mode · Cached Game Active</span>
    </div>
  );
};
