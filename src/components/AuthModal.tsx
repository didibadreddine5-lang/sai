import React, { useState } from "react";
import {
  CheckCircle2,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
  X,
} from "lucide-react";
import {
  GoogleAuthProvider,
  OAuthProvider,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from "firebase/auth";
import { auth } from "../lib/firebase";
import { SiaMark } from "./SiaMark";

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  isGuestMode: boolean;
  onClearGuestSession: () => void;
  onEmailVerifiedRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: "info" | "success" | "error") => void;
}

function getProviderLabel(user: User): string {
  const pid = user.providerData?.[0]?.providerId || "password";
  if (pid === "google.com") return "Google";
  if (pid === "apple.com") return "Apple";
  if (pid === "microsoft.com") return "Microsoft";
  return "Email";
}

function mapAuthError(err: unknown, providerName?: string): string {
  const code = (err as { code?: string })?.code || "";
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
    return "Sign-in window was canceled.";
  }
  if (code === "auth/popup-blocked") {
    return "Your browser blocked the sign-in popup. Allow popups and try again.";
  }
  if (code === "auth/operation-not-allowed") {
    return `Sign-in with ${providerName || "this provider"} is not enabled yet in Firebase Authentication. Enable it in Firebase Console or use Google for now.`;
  }
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
    return "Incorrect email address or password.";
  }
  if (code === "auth/email-already-in-use") {
    return 'This email is already registered — switch to "Sign in".';
  }
  if (code === "auth/weak-password") {
    return "Choose a password of at least 6 characters.";
  }
  if (code === "auth/invalid-email") {
    return "Please enter a valid email address.";
  }
  if (code === "auth/network-request-failed") {
    return "Network error. Check your internet connection and try again.";
  }
  return "Unable to sign in right now. Please try again.";
}

export function AuthModal({
  open,
  onClose,
  user,
  isGuestMode,
  onClearGuestSession,
  onEmailVerifiedRefresh,
  onNotify,
}: AuthModalProps) {
  const [authTab, setAuthTab] = useState<"signin" | "signup">("signin");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busyProvider, setBusyProvider] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [infoMsg, setInfoMsg] = useState("");

  if (!open) return null;

  const handleOAuthPopup = async (providerKey: "google" | "apple" | "microsoft") => {
    setErrorMsg("");
    setInfoMsg("");
    setBusyProvider(providerKey);
    const label =
      providerKey === "google" ? "Google" : providerKey === "apple" ? "Apple" : "Microsoft";
    try {
      const provider =
        providerKey === "google"
          ? new GoogleAuthProvider()
          : providerKey === "apple"
            ? new OAuthProvider("apple.com")
            : new OAuthProvider("microsoft.com");
      if (provider instanceof GoogleAuthProvider) {
        provider.setCustomParameters({ prompt: "select_account" });
      }
      await signInWithPopup(auth, provider);
      onNotify(`Signed in with ${label} — your data is now private`, "success");
      onClose();
    } catch (err) {
      setErrorMsg(mapAuthError(err, label));
    } finally {
      setBusyProvider(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setInfoMsg("");
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMsg("Enter your email and password.");
      return;
    }
    setBusyProvider("email");
    try {
      if (authTab === "signup") {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        if (displayName.trim()) {
          await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 80) });
        }
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Non-fatal if sending fails temporarily
        }
        setInfoMsg(
          'Account created! We sent a verification link to your email. Click it, then tap "I verified my email" to enable permanent private saving.',
        );
        onNotify("Account created — please verify your email", "success");
      } else {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
        onNotify("Signed in — welcome back", "success");
        onClose();
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err, "Email"));
    } finally {
      setBusyProvider(null);
    }
  };

  const handleResetPassword = async () => {
    setErrorMsg("");
    setInfoMsg("");
    if (!email.trim()) {
      setErrorMsg('Enter your email first, then click "Forgot password?".');
      return;
    }
    setBusyProvider("reset");
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setInfoMsg("A password reset link has been sent to your email.");
    } catch (err) {
      setErrorMsg(mapAuthError(err, "Email"));
    } finally {
      setBusyProvider(null);
    }
  };

  const handleSignOut = async () => {
    setBusyProvider("signout");
    try {
      await signOut(auth);
      onNotify("Signed out and cleared local view — now in temporary guest mode", "info");
      onClose();
    } catch {
      setErrorMsg("Unable to sign out right now.");
    } finally {
      setBusyProvider(null);
    }
  };

  const handleResendVerification = async () => {
    if (!user) return;
    setBusyProvider("verify");
    setErrorMsg("");
    try {
      await sendEmailVerification(user);
      setInfoMsg("We resent the verification link to your email.");
    } catch {
      setErrorMsg("Could not send verification email right now. Wait a moment and try again.");
    } finally {
      setBusyProvider(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="SIA account and privacy"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-[3px] sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <SiaMark size="md" />
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {user ? "Your account & privacy" : "Keep your data private with SIA"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                {user
                  ? `Signed in with ${getProviderLabel(user)}`
                  : "Guests can use SIA right away — data is forgotten when you leave"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {user ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-slate-50 p-4 dark:border-zinc-800 dark:bg-zinc-800/50">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || "Account avatar"}
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 rounded-full object-cover ring-2 ring-emerald-500/30"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-900">
                  <UserIcon className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold text-slate-900 dark:text-white">
                  {user.displayName || "SIA User"}
                </div>
                <div className="truncate text-xs text-slate-500 dark:text-zinc-400" dir="ltr">
                  {user.email || "Linked account"}
                </div>
              </div>
              {user.emailVerified ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
              ) : null}
            </div>

            {user.emailVerified ? (
              <div className="flex items-start gap-2.5 rounded-2xl bg-emerald-50 p-3.5 text-xs leading-relaxed text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                <ShieldCheck className="mt-0.5 h-4.5 w-4.5 shrink-0" />
                <span>
                  Your chats, games, images, and memory are stored privately under your account only — no one else can see them on this device or any other.
                </span>
              </div>
            ) : (
              <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
                <p>
                  <strong>Please verify your email:</strong> For full privacy, click the link sent to your inbox so your data saves permanently to your account (current data stays temporary until verified).
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyProvider !== null}
                    onClick={async () => {
                      setBusyProvider("refresh");
                      await onEmailVerifiedRefresh();
                      setBusyProvider(null);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-amber-600 px-3.5 py-2 font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${busyProvider === "refresh" ? "animate-spin" : ""}`} />
                    <span>I verified my email</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyProvider !== null}
                    onClick={handleResendVerification}
                    className="inline-flex items-center gap-1.5 rounded-full border border-amber-400 bg-white px-3.5 py-2 font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60 dark:border-amber-700 dark:bg-zinc-900 dark:text-amber-200"
                  >
                    <span>Resend link</span>
                  </button>
                </div>
              </div>
            )}

            {errorMsg && (
              <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
                {errorMsg}
              </p>
            )}
            {infoMsg && (
              <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                {infoMsg}
              </p>
            )}

            <button
              type="button"
              disabled={busyProvider !== null}
              onClick={handleSignOut}
              className="flex w-full items-center justify-center gap-2 rounded-full border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-950/70"
            >
              {busyProvider === "signout" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogOut className="h-4 w-4" />
              )}
              <span>Sign out and hide my data on this device</span>
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {/* Guest Ephemeral Notice */}
            <div className="flex items-start gap-2.5 rounded-2xl border border-slate-200/90 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700 dark:border-zinc-800 dark:bg-zinc-800/60 dark:text-zinc-200">
              <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 dark:text-zinc-400" />
              <span>
                <strong>Guest mode:</strong> You can use SIA right away without an account, and it <strong>forgets your chats and memory as soon as you leave</strong> to protect your privacy. Sign in to save data privately.
              </span>
            </div>

            {/* Social / Electronic Accounts */}
            <div className="space-y-2">
              <button
                type="button"
                disabled={busyProvider !== null}
                onClick={() => void handleOAuthPopup("google")}
                className="flex w-full items-center justify-center gap-2.5 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white dark:hover:bg-zinc-700"
              >
                {busyProvider === "google" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <svg className="h-4.5 w-4.5" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                )}
                <span>Continue with Google</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busyProvider !== null}
                  onClick={() => void handleOAuthPopup("apple")}
                  className="flex items-center justify-center gap-2 rounded-full bg-slate-900 px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
                >
                  {busyProvider === "apple" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
                    </svg>
                  )}
                  <span>Apple</span>
                </button>

                <button
                  type="button"
                  disabled={busyProvider !== null}
                  onClick={() => void handleOAuthPopup("microsoft")}
                  className="flex items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white dark:hover:bg-zinc-700"
                >
                  {busyProvider === "microsoft" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <svg className="h-4 w-4" viewBox="0 0 23 23" aria-hidden="true">
                      <path fill="#f35325" d="M1 1h10v10H1z" />
                      <path fill="#81bc06" d="M12 1h10v10H12z" />
                      <path fill="#05a6f0" d="M1 12h10v10H1z" />
                      <path fill="#ffba08" d="M12 12h10v10H12z" />
                    </svg>
                  )}
                  <span>Microsoft</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3 text-[11px] text-slate-400 dark:text-zinc-500">
              <span className="h-px flex-1 bg-slate-200 dark:bg-zinc-800" />
              <span>Or use any email</span>
              <span className="h-px flex-1 bg-slate-200 dark:bg-zinc-800" />
            </div>

            {/* Email / Password Toggle */}
            <div className="grid grid-cols-2 rounded-full bg-slate-100 p-1 text-xs font-semibold dark:bg-zinc-800">
              <button
                type="button"
                onClick={() => {
                  setAuthTab("signin");
                  setErrorMsg("");
                }}
                className={`rounded-full py-1.5 transition-colors ${
                  authTab === "signin"
                    ? "bg-white text-slate-900 shadow-xs dark:bg-zinc-900 dark:text-white"
                    : "text-slate-500 dark:text-zinc-400"
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab("signup");
                  setErrorMsg("");
                }}
                className={`rounded-full py-1.5 transition-colors ${
                  authTab === "signup"
                    ? "bg-white text-slate-900 shadow-xs dark:bg-zinc-900 dark:text-white"
                    : "text-slate-500 dark:text-zinc-400"
                }`}
              >
                Create account
              </button>
            </div>

            <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-2.5">
              {authTab === "signup" && (
                <div className="relative">
                  <UserIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Name (optional)"
                    maxLength={80}
                    className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-white dark:focus:border-zinc-400 sm:text-sm"
                  />
                </div>
              )}

              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  dir="ltr"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-left text-base text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-white dark:focus:border-zinc-400 sm:text-sm"
                />
              </div>

              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  dir="ltr"
                  autoComplete={authTab === "signup" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (6+ characters)"
                  className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-left text-base text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-white dark:focus:border-zinc-400 sm:text-sm"
                />
              </div>

              {authTab === "signin" && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => void handleResetPassword()}
                    className="text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              {errorMsg && (
                <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium leading-relaxed text-red-700 dark:bg-red-950/50 dark:text-red-300">
                  {errorMsg}
                </p>
              )}
              {infoMsg && (
                <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium leading-relaxed text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                  {infoMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={busyProvider !== null}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-violet-700 disabled:opacity-60"
              >
                {busyProvider === "email" && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{authTab === "signup" ? "Create private account" : "Sign in to my account"}</span>
              </button>
            </form>

            {isGuestMode && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white"
                >
                  Continue as guest
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearGuestSession();
                    onClose();
                  }}
                  className="text-xs font-semibold text-red-600 hover:text-red-700 dark:text-red-400"
                >
                  Forget my session now
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
