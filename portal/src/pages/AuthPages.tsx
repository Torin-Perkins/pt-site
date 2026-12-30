import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router";
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from "firebase/auth";
import { auth, call, errorMessage } from "../firebase";
import { useAuth } from "../auth";
import { Button, ErrorNote, TextInput } from "../components/ui";

function AuthShell({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <div className="auth-page">
      <div className="auth-card">
        <a href="/" className="auth-logo" aria-label="Toro Fitness home">
          <span className="toro-logo">TORO<span>FITNESS</span></span>
        </a>
        <h1>{title}</h1>
        {intro && <p className="muted">{intro}</p>}
        {children}
      </div>
    </div>
  );
}

function useAfterLogin() {
  const location = useLocation();
  return (location.state as { from?: string } | null)?.from ?? "/";
}

export function SignIn() {
  const { user } = useAuth();
  const next = useAfterLogin();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={next} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      navigate(next, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Welcome back" intro="Sign in to see your workouts, sessions and plan.">
      <form onSubmit={submit} className="stack">
        <TextInput label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextInput
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <ErrorNote>{error}</ErrorNote>}
        <Button type="submit" busy={busy} className="btn-block">Sign in</Button>
      </form>
      <p className="auth-links">
        <Link to="/reset">Forgot password?</Link>
        <span>New here? <Link to="/signup">Create an account</Link></span>
      </p>
    </AuthShell>
  );
}

export function SignUp() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (user && !busy) return <Navigate to="/" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (name.trim()) {
        await updateProfile(cred.user, { displayName: name.trim() });
        await call("ensureProfile"); // copies the name onto the profile
      }
      navigate("/", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Create your account" intro="For Toro Fitness coaching clients. Your coach will see your logs, check-ins and sessions.">
      <form onSubmit={submit} className="stack">
        <TextInput label="Your name" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} />
        <TextInput label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextInput
          label="Password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          hint="At least 8 characters."
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <ErrorNote>{error}</ErrorNote>}
        <Button type="submit" busy={busy} className="btn-block">Create account</Button>
      </form>
      <p className="auth-links">
        <span>Already have an account? <Link to="/signin">Sign in</Link></span>
      </p>
    </AuthShell>
  );
}

export function ResetPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Reset your password">
      {sent ? (
        <p>If there's an account for <strong>{email}</strong>, we've emailed a link to reset the password.</p>
      ) : (
        <form onSubmit={submit} className="stack">
          <TextInput label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && <ErrorNote>{error}</ErrorNote>}
          <Button type="submit" busy={busy} className="btn-block">Send reset link</Button>
        </form>
      )}
      <p className="auth-links">
        <Link to="/signin">Back to sign in</Link>
      </p>
    </AuthShell>
  );
}

type InviteInfo =
  | { status: "ok"; email: string; name: string }
  | { status: "used"; email: string }
  | { status: "invalid" | "replaced" | "expired" };

/** /invite/:token — a client a coach invited chooses their password. */
export function AcceptInvite() {
  const { token = "" } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    call<InviteInfo>("getInvite", { token })
      .then(setInfo)
      .catch((err) => setError(errorMessage(err)));
  }, [token]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      setError("The passwords don't match.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (user) await signOut(auth);
      const { email } = await call<{ email: string }>("acceptInvite", { token, password });
      await signInWithEmailAndPassword(auth, email, password);
      navigate("/onboarding", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  if (!info && !error) {
    return <AuthShell title="Opening your invite…"><p className="muted">One moment.</p></AuthShell>;
  }
  if (!info || info.status !== "ok") {
    const why =
      info?.status === "used"
        ? <>You've already set up your account. Sign in with <strong>{info.email}</strong> and the password you chose.</>
        : info?.status === "expired"
          ? "This invite has expired. Ask your coach to send you a new one."
          : info?.status === "replaced"
            ? "Your coach sent a newer invite. Please use the link in the most recent email."
            : error ?? "This invite link isn't valid. Check you copied the whole link, or ask your coach for a new one.";
    return (
      <AuthShell title={info?.status === "used" ? "You're all set" : "Invite link not working"}>
        <p>{why}</p>
        <p className="auth-links"><Link to="/signin">Go to sign in</Link><Link to="/reset">Forgot password?</Link></p>
      </AuthShell>
    );
  }

  const first = info.name.split(" ")[0];
  return (
    <AuthShell title={first ? `Welcome, ${first}!` : "Welcome!"} intro="Your coach has set up your Toro Fitness client portal. Choose a password to finish creating your account.">
      <form onSubmit={submit} className="stack">
        <TextInput label="Email" type="email" value={info.email} readOnly autoComplete="username" hint="You'll sign in with this email." />
        <TextInput label="Choose a password" type="password" autoComplete="new-password" minLength={8} required hint="At least 8 characters." value={password} onChange={(e) => setPassword(e.target.value)} />
        <TextInput label="Type it again" type="password" autoComplete="new-password" minLength={8} required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        {error && <ErrorNote>{error}</ErrorNote>}
        <Button type="submit" busy={busy} className="btn-block">Create my account</Button>
      </form>
    </AuthShell>
  );
}
