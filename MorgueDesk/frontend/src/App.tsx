import { useState } from "react";
import { NavLink, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  BadgeCheck,
  Bed,
  ClipboardList,
  FileText,
  Home,
  LogOut,
  Menu,
  Plus,
  Settings,
  Shield,
  Users,
  X,
} from "lucide-react";
import { ApiError, api } from "./lib/api";
import type { Facility, User } from "./types";
import { ErrorState, ToastProvider, useToast } from "./components/ui";
import { Login } from "./components/Login";
import { Dashboard } from "./pages/Dashboard";
import { Deceased, DeceasedForm } from "./pages/Deceased";
import { Storage } from "./pages/Storage";
import { Releases } from "./pages/Releases";
import { Reports } from "./pages/Reports";
import { Documents } from "./pages/Documents";
import { Audit, Employees, SettingsPage } from "./pages/AdminPages";
import "./login.css";

const links = [
  ["Dashboard", "/", Home, "all"],
  ["Deceased Persons", "/deceased", Users, "all"],
  ["New Registration", "/register", Plus, "all"],
  ["Storage Management", "/storage", Bed, "all"],
  ["Body Releases", "/releases", BadgeCheck, "all"],
  ["Reports", "/reports", ClipboardList, "Administrator"],
  ["Employees", "/employees", Users, "Administrator"],
  ["Audit Logs", "/audit", Shield, "Administrator"],
  ["Documents", "/documents", FileText, "all"],
  ["Settings", "/settings", Settings, "Administrator"],
] as const;

function AdminRoute({ role, children }: { role: User["role"]; children: JSX.Element }) {
  return role === "Administrator" ? children : <Navigate to="/" replace />;
}

function AppShell() {
  const [refresh, setRefresh] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { notify } = useToast();

  const { data: session, isLoading, error: sessionError } = useQuery({
    queryKey: ["me", refresh],
    queryFn: async () => {
      try {
        return (await api<{ user: User }>("/me")).user;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    retry: false,
  });

  const { data: facility } = useQuery({
    queryKey: ["facility"],
    queryFn: () => api<Facility>("/facility"),
    retry: false,
  });

  const navigate = useNavigate();

  async function logout() {
    try {
      await api("/auth/sign-out", { method: "POST" });
      setRefresh((x) => x + 1);
      navigate("/");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Sign out failed", "error");
    }
  }

  if (isLoading) return <div className="loading-screen">Loading secure workspace…</div>;
  if (sessionError) {
    return (
      <main className="login-page">
        <div>
          <ErrorState error={sessionError} />
          <button className="primary" onClick={() => setRefresh((x) => x + 1)}>
            Try again
          </button>
        </div>
      </main>
    );
  }
  if (!session) return <Login facility={facility} onLogin={() => setRefresh((x) => x + 1)} />;

  const visible = links.filter((x) => x[3] === "all" || x[3] === session.role);

  return (
    <div className="shell">
      <aside className={`sidebar ${mobileOpen ? "open" : ""}`}>
        <div className="brand">
          <div className="brand-mark small-mark">{facility?.logo ? <img src={facility.logo} alt="" /> : "M"}</div>
          <div>
            <strong>MorgueDesk</strong>
            <small>{facility?.name ?? "Selack Mortuary"}</small>
          </div>
          <button className="mobile-close" onClick={() => setMobileOpen(false)} aria-label="Close navigation">
            <X size={18} />
          </button>
        </div>
        <nav>
          {visible.map(([label, to, Icon]) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
            >
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <span className="role-pill">{session.role}</span>
          <button className="nav-link logout" onClick={logout}>
            <LogOut size={18} /> Sign out
          </button>
        </div>
      </aside>
      <div className="main-area">
        <header className="topbar">
          <button className="menu-button" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
            <Menu />
          </button>
          <div>
            <span className="eyebrow">FACILITY OPERATIONS</span>
            <strong>{facility?.name ?? "Selack Mortuary"}</strong>
          </div>
          <div className="user-chip">
            <div className="avatar">{session.name.slice(0, 1).toUpperCase()}</div>
            <span>{session.name}</span>
          </div>
        </header>
        <main className="page">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/register" element={<DeceasedForm />} />
            <Route path="/deceased" element={<Deceased />} />
            <Route path="/storage" element={<Storage role={session.role} />} />
            <Route path="/releases" element={<Releases />} />
            <Route
              path="/reports"
              element={
                <AdminRoute role={session.role}>
                  <Reports />
                </AdminRoute>
              }
            />
            <Route path="/documents" element={<Documents />} />
            <Route
              path="/employees"
              element={
                <AdminRoute role={session.role}>
                  <Employees />
                </AdminRoute>
              }
            />
            <Route
              path="/audit"
              element={
                <AdminRoute role={session.role}>
                  <Audit />
                </AdminRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <AdminRoute role={session.role}>
                  <SettingsPage />
                </AdminRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AppShell />
    </ToastProvider>
  );
}
