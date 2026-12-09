import React, { createContext, useCallback, useContext, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, AlertCircle, CheckCircle2, ClipboardList, Info, X } from "lucide-react";
import { api } from "../lib/api";
import type { Item } from "../types";
import { displayValue, fieldLabel } from "../utils/format";

type ToastKind = "success" | "error" | "info";
type Toast = { id: number; kind: ToastKind; message: string };
type ToastContextValue = {
  notify: (message: string, kind?: ToastKind) => void;
};

const ToastContext = createContext<ToastContextValue>({
  notify: () => undefined,
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, kind: ToastKind = "info") => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-3), { id, kind, message }]);
      window.setTimeout(() => dismiss(id), 4200);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      {toasts.length > 0 && (
        <div className="toast-stack" role="region" aria-label="Notifications" aria-live="polite">
          {toasts.map((toast) => (
            <div key={toast.id} className={`toast toast-${toast.kind}`} role={toast.kind === "error" ? "alert" : "status"}>
              <span className="toast-icon">
                {toast.kind === "success" ? (
                  <CheckCircle2 size={16} />
                ) : toast.kind === "error" ? (
                  <AlertCircle size={16} />
                ) : (
                  <Info size={16} />
                )}
              </span>
              <span className="toast-message">{toast.message}</span>
              <button
                type="button"
                className="toast-close"
                aria-label="Dismiss notification"
                onClick={() => dismiss(toast.id)}
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={() => { if (!busy) onCancel(); }}>
      <div
        className="modal confirm-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <p className="eyebrow">CONFIRMATION</p>
            <h2 id="confirm-modal-title">{title}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onCancel} aria-label="Close confirmation" disabled={busy}>
            <X size={16} />
          </button>
        </div>
        <p className="confirm-message">{message}</p>
        <div className="modal-actions">
          <button type="button" className="secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className={danger ? "primary danger-button" : "primary"}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function useAction() {
  const qc = useQueryClient();
  const { notify } = useToast();
  return useMutation({
    mutationFn: async ({
      url,
      body,
      method = "POST",
    }: {
      url: string;
      body?: unknown;
      method?: string;
      successMessage?: string;
    }) =>
      api(url, {
        method,
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({
        predicate: (query) => !["me", "facility", "login-slides"].includes(String(query.queryKey[0])),
      });
      if (variables.successMessage) notify(variables.successMessage, "success");
    },
    onError: (e) => notify(e instanceof Error ? e.message : "Action failed", "error"),
  });
}

export function useData<T>(key: string, url: string) {
  return useQuery({ queryKey: [key], queryFn: () => api<T>(url) });
}

export function PageTitle({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="page-title">
      <div>
        <p className="eyebrow">MORGUE DESK</p>
        <h1>{title}</h1>
        <p className="muted">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function Panel({
  title,
  children,
  action,
}: {
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Metric({
  label,
  value,
  note,
  icon: Icon,
}: {
  label: string;
  value: React.ReactNode;
  note?: string;
  icon: typeof Activity;
}) {
  return (
    <article className="metric">
      <div className="metric-top">
        <span>{label}</span>
        <span className="metric-icon">
          <Icon size={18} />
        </span>
      </div>
      <strong>{value}</strong>
      {note && <small>{note}</small>}
    </article>
  );
}

export function Status({ value }: { value: string }) {
  return <span className={`status ${value.toLowerCase()}`}>{value}</span>;
}

export function Table({
  columns,
  rows,
  empty = "No records found.",
}: {
  columns: string[];
  rows: Item[];
  empty?: string;
}) {
  return (
    <div className="table-wrap">
      {rows.length ? (
        <table>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c}>{fieldLabel(c)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={String(row.id ?? row.mortuaryId ?? i)}>
                {columns.map((c) => {
                  const val = row[c] ?? row[c.replace(/ /g, "")];
                  if (c === "daysInCare" && typeof val === "number") {
                    return <td key={c}>{`${val} days`}</td>;
                  }
                  if (c === "status" && typeof val === "string") {
                    return (
                      <td key={c}>
                        <Status value={val} />
                      </td>
                    );
                  }
                  return <td key={c}>{displayValue(val, c)}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="empty">
          <ClipboardList size={23} />
          <span>{empty}</span>
        </div>
      )}
    </div>
  );
}

export function Occupancy({
  label,
  data,
}: {
  label: string;
  data: { occupied: number; capacity: number };
}) {
  const percent = data.capacity ? Math.round((data.occupied / data.capacity) * 100) : 0;
  return (
    <div className="occupancy-item">
      <div>
        <b>{label}</b>
        <span>
          {data.occupied} / {data.capacity} occupied
        </span>
      </div>
      <div className="progress">
        <i style={{ width: `${percent}%` }} />
      </div>
      <small>{percent}% utilized</small>
    </div>
  );
}

export function ErrorState({ error }: { error: unknown }) {
  return (
    <div className="error-box" role="alert">
      Could not load data. {error instanceof Error ? error.message : "Please try again."}
    </div>
  );
}

export function Field({
  label,
  name,
  type = "text",
  required = false,
  options,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  options?: string[];
}) {
  return (
    <label>
      {label}
      {options ? (
        <select name={name} required={required}>
          <option value="">Select…</option>
          {options.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      ) : (
        <input name={name} type={type} required={required} />
      )}
    </label>
  );
}

export function PrintableTable({
  title,
  rows,
  fields,
}: {
  title: string;
  rows: Item[];
  fields: string[];
}) {
  return (
    <section className="record-print-section">
      <h2>{title}</h2>
      {rows.length ? (
        rows.map((row, index) => (
          <article className="record-print-entry" key={String(row.id ?? index)}>
            <p>Entry {index + 1}</p>
            <dl className="record-print-details">
              {fields.map((field) => (
                <div key={field}>
                  <dt>{fieldLabel(field)}</dt>
                  <dd>{displayValue(row[field], field)}</dd>
                </div>
              ))}
            </dl>
          </article>
        ))
      ) : (
        <p>None recorded.</p>
      )}
    </section>
  );
}

export function printRecordPdf(mortuaryId: string) {
  const originalTitle = document.title;
  document.title = `Selack-Mortuary-${mortuaryId}-Record`;
  document.body.classList.add("printing-record");
  window.addEventListener(
    "afterprint",
    () => {
      document.title = originalTitle;
      document.body.classList.remove("printing-record");
    },
    { once: true }
  );
  window.print();
}
