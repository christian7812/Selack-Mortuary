import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { api } from "../lib/api";
import type { AuditRow, Employee, Facility } from "../types";
import { formatDateTime } from "../utils/format";
import { ConfirmModal, ErrorState, Field, PageTitle, Panel, Status, Table, useAction, useData, useToast } from "../components/ui";

export function Employees() {
  const { data = [], isLoading, error } = useData<Employee[]>("employees", "/employees");
  const [confirmDeactivate, setConfirmDeactivate] = useState<Employee | null>(null);
  const action = useAction();

  function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const b = Object.fromEntries(new FormData(form));
    action.mutate({ url: "/employees", body: b, successMessage: "Employee account created." }, {
      onSuccess: () => form.reset(),
    });
  }

  return (
    <>
      <PageTitle title="Employee management" description="Provision, update, and deactivate employee accounts." />
      <Panel title="Create employee account">
        <form className="form-grid" onSubmit={create}>
          <Field label="Full name" name="name" required />
          <Field label="Email" name="email" type="email" required />
          <Field label="Temporary password · 6+ characters" name="password" type="password" required />
          <Field label="Role" name="role" options={["Staff", "Administrator"]} required />
          <button className="primary span-all" disabled={action.isPending}>
            Create account
          </button>
        </form>
      </Panel>
      {error ? (
        <ErrorState error={error} />
      ) : isLoading ? (
        <div className="loading">Loading employees…</div>
      ) : (
        <Panel title="Employee directory">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {["Name", "Email", "Role", "Active", "Created", "Action"].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.map((x) => (
                  <tr key={String(x.id)}>
                    <td>{String(x.name)}</td>
                    <td>{String(x.email)}</td>
                    <td>
                      <select
                        value={String(x.role)}
                        onChange={(e) =>
                          action.mutate({
                            url: `/employees/${x.id}`,
                            method: "PATCH",
                            body: { role: e.target.value },
                            successMessage: `Updated role for ${x.name}.`,
                          })
                        }
                      >
                        <option>Administrator</option>
                        <option>Staff</option>
                      </select>
                    </td>
                    <td>
                      <Status value={x.active ? "Active" : "Inactive"} />
                    </td>
                    <td>{formatDateTime(x.createdAt)}</td>
                    <td>
                      <button
                        className="small-button"
                        onClick={() => {
                          if (x.active) {
                            setConfirmDeactivate(x);
                          } else {
                            action.mutate({
                              url: `/employees/${x.id}`,
                              method: "PATCH",
                              body: { active: true },
                              successMessage: `Reactivated ${x.name}.`,
                            });
                          }
                        }}
                      >
                        {x.active ? "Deactivate" : "Reactivate"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      <ConfirmModal
        open={Boolean(confirmDeactivate)}
        title="Deactivate employee account"
        message={`Deactivate ${confirmDeactivate?.name ?? "this employee"} (${confirmDeactivate?.email ?? ""})? They will immediately lose access to MorgueDesk.`}
        confirmLabel="Deactivate"
        danger
        busy={action.isPending}
        onCancel={() => setConfirmDeactivate(null)}
        onConfirm={() => {
          if (!confirmDeactivate) return;
          action.mutate(
            {
              url: `/employees/${confirmDeactivate.id}`,
              method: "PATCH",
              body: { active: false },
              successMessage: `Deactivated ${confirmDeactivate.name}.`,
            },
            { onSuccess: () => setConfirmDeactivate(null) }
          );
        }}
      />
    </>
  );
}

export function Audit() {
  const { data = [], isLoading, error } = useData<AuditRow[]>("audit", "/audit");
  const [q, setQ] = useState("");
  const term = q.trim().toLowerCase();

  const rows = data
    .filter((x) => {
      if (!term) return true;
      return (
        String(x.employee ?? "System").toLowerCase().includes(term) ||
        String(x.log.action).toLowerCase().includes(term) ||
        String(x.log.entity).toLowerCase().includes(term) ||
        String(x.log.entityId ?? "").toLowerCase().includes(term)
      );
    })
    .map((x) => ({
      id: x.log.id,
      employee: x.employee ?? "System",
      action: x.log.action,
      entity: `${x.log.entity} #${x.log.entityId ?? "—"}`,
      createdAt: x.log.createdAt,
    }));

  return (
    <>
      <PageTitle title="Audit logs" description="Read-only history of important system actions." />
      <div className="search-bar">
        <Search size={18} />
        <input
          placeholder="Filter by employee, action, or entity…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      {error ? (
        <ErrorState error={error} />
      ) : isLoading ? (
        <div className="loading">Loading audit history…</div>
      ) : (
        <Panel title={`Recent audit events · ${rows.length}`}>
          <Table columns={["employee", "action", "entity", "createdAt"]} rows={rows} />
        </Panel>
      )}
    </>
  );
}

export function SettingsPage() {
  const q = useData<Record<string, string>>("settings", "/settings");
  const action = useAction();
  const qc = useQueryClient();
  const { notify } = useToast();
  const [logoBusy, setLogoBusy] = useState(false);

  function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    action.mutate({
      url: "/settings",
      method: "PUT",
      body: Object.fromEntries(new FormData(e.currentTarget)),
      successMessage: "Settings saved.",
    });
  }

  async function uploadLogo(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const file = new FormData(form).get("logo") as File;
    if (!file) return;
    const data = new FormData();
    data.append("file", file);
    setLogoBusy(true);
    try {
      const result = await api<{ logo?: string }>("/settings/logo", { method: "POST", body: data });
      if (result.logo) {
        qc.setQueryData<Facility>(["facility"], (prev) => ({
          name: prev?.name ?? "Selack Mortuary",
          logo: `${result.logo}?v=${Date.now()}`,
        }));
      } else {
        await qc.invalidateQueries({ queryKey: ["facility"] });
      }
      form.reset();
      notify("Facility logo updated.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Logo upload failed", "error");
    } finally {
      setLogoBusy(false);
    }
  }

  if (q.error) {
    return (
      <>
        <PageTitle title="System settings" description="Manage facility identity and preferences." />
        <ErrorState error={q.error} />
      </>
    );
  }
  if (q.isLoading) {
    return (
      <>
        <PageTitle title="System settings" description="Manage facility identity and preferences." />
        <div className="loading">Loading settings…</div>
      </>
    );
  }

  return (
    <>
      <PageTitle title="System settings" description="Manage facility identity and preferences." />
      {q.data && (
        <>
          <Panel title="Facility information">
            <form onSubmit={save} className="form-stack">
              <label>
                Facility name
                <input name="facilityName" defaultValue={q.data.facilityName ?? "Selack Mortuary"} />
              </label>
              <label>
                Facility information
                <textarea name="facilityInfo" rows={4} defaultValue={q.data.facilityInfo ?? ""} />
              </label>
              <button className="primary" disabled={action.isPending}>
                Save settings
              </button>
            </form>
          </Panel>
          <Panel title="Facility logo">
            <form onSubmit={uploadLogo} className="form-stack">
              <p className="muted small">
                Logo is stored privately and served to users as part of the facility sign-in and navigation experience. PNG or JPEG, max 2 MB.
              </p>
              <input name="logo" type="file" accept="image/png,image/jpeg" required />
              <button className="primary" disabled={logoBusy}>
                {logoBusy ? "Uploading…" : "Upload logo"}
              </button>
            </form>
          </Panel>
        </>
      )}
    </>
  );
}

