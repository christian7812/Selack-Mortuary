import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Building2, Eye, EyeOff } from "lucide-react";
import { api } from "../lib/api";
import type { Facility, LoginSlide, User } from "../types";

const localLoginSlides: LoginSlide[] = [
  {
    id: 1,
    imagePath: "/login/covered-care.svg",
    altText: "Illustration of a fully covered person on a clean mortuary trolley in a calm care room.",
  },
  {
    id: 2,
    imagePath: "/login/remembrance.svg",
    altText: "Illustration of flowers and a candle arranged as a quiet memorial.",
  },
  {
    id: 3,
    imagePath: "/login/care-suite.svg",
    altText: "Illustration of a clean, organized mortuary care suite.",
  },
];

function LoginSlideshow() {
  const slidesQuery = useQuery({
    queryKey: ["login-slides"],
    queryFn: () => api<LoginSlide[]>("/login-slides"),
    retry: false,
    staleTime: 5 * 60_000,
  });
  const slides = slidesQuery.data?.length ? slidesQuery.data : localLoginSlides;
  const usingLocalSlides = !slidesQuery.data?.length;
  const [active, setActive] = useState(0);
  const activeIndex = slides.length ? active % slides.length : 0;
  const slide = slides[activeIndex];
  const showSlide = (index: number) => setActive((index + slides.length) % slides.length);

  useEffect(() => {
    if (slides.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setActive((index) => (index + 1) % slides.length), 6500);
    return () => window.clearInterval(timer);
  }, [slides.length]);

  if (!slide) {
    return (
      <section className="login-carousel login-carousel-unavailable" aria-label="Selack Mortuary scenes" aria-busy={slidesQuery.isLoading}>
        <p role={slidesQuery.isError ? "alert" : "status"}>
          {slidesQuery.isLoading ? "Loading scenes…" : slidesQuery.isError ? "Scenes are temporarily unavailable." : "No scenes are currently available."}
        </p>
      </section>
    );
  }

  return (
    <section className="login-carousel" aria-label="Selack Mortuary scenes">
      <div className="login-carousel-image" key={slide.imagePath}>
        <img src={slide.imagePath} alt={slide.altText} />
      </div>
      {usingLocalSlides && (slidesQuery.isError || slidesQuery.isSuccess) && (
        <p className="login-carousel-status" role="status">
          {slidesQuery.isError ? "Saved scenes unavailable; showing local illustrations." : "No saved scenes; showing local illustrations."}
        </p>
      )}
      {slides.length > 1 && (
        <div className="login-carousel-controls" role="group" aria-label="Select slideshow image">
          {slides.map((item, index) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Show image ${index + 1}`}
              aria-pressed={index === activeIndex}
              className={index === activeIndex ? "active" : ""}
              onClick={() => showSlide(index)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export function Login({ onLogin, facility }: { onLogin: () => void; facility?: Facility }) {
  const [mode, setMode] = useState<"Administrator" | "Staff">("Staff");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const result = await api<{ user?: User }>("/auth/sign-in/email", {
        method: "POST",
        body: JSON.stringify(data),
      });
      if (result.user?.role !== mode) {
        await api("/auth/sign-out", { method: "POST" });
        throw new Error(
          mode === "Administrator"
            ? "This account does not have administrator access. Choose Staff instead."
            : "This is an administrator account. Choose Admin instead."
        );
      }
      onLogin();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to sign in");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-layout">
        <aside className="login-story" aria-label="Selack Mortuary image slideshow">
          <LoginSlideshow />
          <div className="login-brand">
            <div className="login-brand-mark">{facility?.logo ? <img src={facility.logo} alt="" /> : <Building2 size={22} />}</div>
            <div>
              <strong>{facility?.name ?? "Selack Mortuary"}</strong>
              <span>MorgueDesk</span>
            </div>
          </div>
          <div className="login-story-footer">
            © {new Date().getFullYear()} {facility?.name ?? "Selack Mortuary"}
          </div>
        </aside>
        <section className="login-panel" aria-labelledby="login-heading">
          <div className="login-form-wrap">
            <div className="login-panel-heading">
              <h1 id="login-heading">Login</h1>
            </div>
            <div className="login-mode-switch" role="group" aria-label="Sign in as">
              <button
                type="button"
                aria-pressed={mode === "Administrator"}
                className={mode === "Administrator" ? "selected" : ""}
                onClick={() => {
                  setMode("Administrator");
                  setError("");
                }}
              >
                Admin
              </button>
              <button
                type="button"
                aria-pressed={mode === "Staff"}
                className={mode === "Staff" ? "selected" : ""}
                onClick={() => {
                  setMode("Staff");
                  setError("");
                }}
              >
                Staff
              </button>
            </div>
            <form onSubmit={submit} className="form-stack login-form" aria-busy={busy}>
              <label className="login-field">
                <span>Email</span>
                <input name="email" type="email" placeholder="Enter your email" required autoComplete="username" />
              </label>
              <label className="login-field">
                <span>Password</span>
                <span className="login-input-wrap">
                  <input
                    name="password"
                    type={show ? "text" : "password"}
                    placeholder="Enter your password"
                    required
                    autoComplete="current-password"
                  />
                  <button
                    className="login-password-toggle"
                    type="button"
                    aria-label={show ? "Hide password" : "Show password"}
                    aria-pressed={show}
                    onClick={() => setShow(!show)}
                  >
                    {show ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </span>
              </label>
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <button className="primary full login-submit" disabled={busy}>
                {busy ? (
                  <>
                    <span className="login-spinner" />
                    Signing in…
                  </>
                ) : (
                  "Sign in"
                )}
              </button>
            </form>
          </div>
          <div className="login-panel-footer">Authorized Personnel Only</div>
        </section>
      </section>
    </main>
  );
}
