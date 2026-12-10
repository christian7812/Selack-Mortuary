import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Plus, Search, Trash2, X } from "lucide-react";
import { api, downloadBlob } from "../lib/api";
import type { DeceasedDetail, DeceasedSummary, Item } from "../types";
import { displayValue, fieldLabel, formatDate } from "../utils/format";
import {
  ConfirmModal,
  ErrorState,
  Field,
  PageTitle,
  Panel,
  PrintableTable,
  Status,
  Table,
  useAction,
  useData,
  useToast,
} from "../components/ui";

export function DeceasedForm() {
  const action = useAction();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { notify } = useToast();
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const b = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    try {
      const result = await api<Item>("/deceased", { method: "POST", body: JSON.stringify(b) });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["deceased"] }),
        qc.invalidateQueries({ queryKey: ["storage"] }),
        qc.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
      notify(`Registered ${result.mortuaryId}`, "success");
      navigate("/deceased");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Unable to register", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageTitle
        title="New registration"
        description="Create a deceased person record. Mortuary ID is assigned automatically."
      />
      <form className="panel form-grid" onSubmit={submit}>
        <h2 className="span-all">Personal information</h2>
        <Field label="Full name" name="fullName" required />
        <Field label="Gender" name="gender" required options={["Female", "Male", "Other", "Unknown"]} />
        <Field label="Age" name="age" type="number" />
        <h2 className="span-all section-break">Death & admission information</h2>
        <Field label="Date of death" name="dateOfDeath" type="date" required />
        <Field label="Storage category" name="storageCategory" options={["VIP", "Standard"]} required />
        <Field label="Cause of death (if known)" name="causeOfDeath" />
        <Field label="Referring hospital / institution" name="referringInstitution" />
        <h2 className="span-all section-break">Next of kin</h2>
        <Field label="Name" name="nextOfKinName" />
        <Field label="Contact" name="nextOfKinContact" />
        <label className="span-all">
          Additional notes
          <textarea name="notes" rows={3} />
        </label>
        <div className="form-actions span-all">
          <button type="button" className="secondary" onClick={() => navigate("/deceased")}>
            Cancel
          </button>
          <button className="primary" disabled={busy || action.isPending}>
            {busy ? "Registering…" : "Register deceased person"}
          </button>
        </div>
      </form>
    </>
  );
}

export function Deceased({ role }: { role: string }) {
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | "Stored" | "Released">("All");
  const [selected, setSelected] = useState<number | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQ(q.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [q]);

  const { data = [], isLoading, error } = useQuery({
    queryKey: ["deceased", debouncedQ],
    queryFn: () => api<DeceasedSummary[]>(`/deceased?q=${encodeURIComponent(debouncedQ)}`),
  });

  const filtered = statusFilter === "All" ? data : data.filter((x) => x.status === statusFilter);

  if (error) {
    return (
      <>
        <PageTitle title="Deceased persons" description="Search and manage facility admission records." />
        <ErrorState error={error} />
      </>
    );
  }

  return (
    <>
      <PageTitle
        title="Deceased persons"
        description="Search and manage facility admission records."
        action={
          <Link to="/register" className="primary link-button">
            <Plus size={16} /> Register
          </Link>
        }
      />
      <div className="toolbar-row">
        <div className="search-bar">
          <Search size={18} />
          <input
            placeholder="Search by name or Mortuary ID…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="filter-pills" role="group" aria-label="Filter by status">
          {(["All", "Stored", "Released"] as const).map((status) => (
            <button
              key={status}
              type="button"
              className={`filter-pill ${statusFilter === status ? "active" : ""}`}
              onClick={() => setStatusFilter(status)}
            >
              {status}
            </button>
          ))}
        </div>
      </div>
      {isLoading ? (
        <div className="loading">Loading records…</div>
      ) : (
        <Panel title={`Records · ${filtered.length}`}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {["Mortuary ID", "Full name", "Gender", "Date of death", "Admission", "Days in care", "Status", ""].map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((x) => (
                  <tr key={String(x.id)}>
                    <td>
                      <strong className="id-text">{String(x.mortuaryId)}</strong>
                    </td>
                    <td>{String(x.fullName)}</td>
                    <td>{String(x.gender)}</td>
                    <td>{formatDate(x.dateOfDeath)}</td>
                    <td>{formatDate(x.admissionAt)}</td>
                    <td>{displayValue(x.daysInCare, "daysInCare")}</td>
                    <td>
                      <Status value={String(x.status)} />
                    </td>
                    <td>
                      <button className="small-button" onClick={() => setSelected(Number(x.id))}>
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      {selected && <PersonModal id={selected} role={role} close={() => setSelected(null)} />}
    </>
  );
}

function PersonModal({ id, role, close }: { id: number; role: string; close: () => void }) {
  const query = useData<DeceasedDetail>(`person-${id}`, `/deceased/${id}`);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const qc = useQueryClient();
  const { notify } = useToast();

  if (!query.data) {
    return (
      <div className="modal-backdrop" onClick={close}>
        <div className="modal" onClick={(e) => e.stopPropagation()}>
          {query.isLoading ? "Loading…" : <ErrorState error={query.error} />}
        </div>
      </div>
    );
  }

  const p = query.data;
  const profileFields = [
    "mortuaryId",
    "fullName",
    "gender",
    "age",
    "dateOfDeath",
    "causeOfDeath",
    "admissionAt",
    "broughtBy",
    "referringInstitution",
    "nextOfKinName",
    "nextOfKinContact",
    "receivedBy",
    "notes",
    "status",
    "daysInCare",
    "createdAt",
    "updatedAt",
  ] as const;

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await api(`/deceased/${id}`, { method: "PATCH", body: JSON.stringify(body) });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["deceased"] }),
        qc.invalidateQueries({ queryKey: [`person-${id}`] }),
        qc.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
      notify("Record updated.", "success");
      setEditing(false);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to update record", "error");
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await api(`/deceased/${id}`, { method: "DELETE" });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["deceased"] }),
        qc.invalidateQueries({ queryKey: ["storage"] }),
        qc.invalidateQueries({ queryKey: ["releases"] }),
        qc.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
      notify("Record deleted.", "success");
      setConfirmDelete(false);
      close();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to delete record", "error");
    } finally {
      setDeleting(false);
    }
  }

  async function downloadPdf() {
    setDownloadingPdf(true);
    try {
      const blob = await api<Blob>(`/deceased/${id}/pdf`);
      downloadBlob(blob, `morguedesk-${p.mortuaryId}.pdf`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to download PDF", "error");
    } finally {
      setDownloadingPdf(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <p className="eyebrow">PERSON PROFILE</p>
            <h2>{String(p.fullName)}</h2>
            <span className="id-text">{String(p.mortuaryId)}</span>
          </div>
          <div className="modal-head-actions">
            {!editing && (
              <button className="secondary pdf-export-button" onClick={downloadPdf} disabled={downloadingPdf}>
                <Download size={15} />
                {downloadingPdf ? "Downloading…" : "Download PDF"}
              </button>
            )}
            <button className="icon-button" onClick={close} aria-label="Close record">
              <X />
            </button>
          </div>
        </div>

        <div className="record-printout">
          <header className="record-print-header">
            <p>SELACK MORTUARY · CONFIDENTIAL RECORD</p>
            <h1>{String(p.fullName)}</h1>
            <strong>{String(p.mortuaryId)}</strong>
            <small>Generated {new Date().toLocaleString()}</small>
          </header>
          <section className="record-print-section">
            <h2>Case details</h2>
            <dl className="record-print-details">
              {profileFields.map((field) => (
                <div key={field}>
                  <dt>{fieldLabel(field)}</dt>
                  <dd>{displayValue(p[field], field)}</dd>
                </div>
              ))}
            </dl>
          </section>
          <PrintableTable
            title="Storage history"
            rows={p.assignments as Item[]}
            fields={["category", "assignedBy", "assignedAt", "releasedAt"]}
          />
          <PrintableTable
            title="Release history"
            rows={p.releases as Item[]}
            fields={[
              "collectorName",
              "relationship",
              "phone",
              "requestedAt",
              "notes",
              "status",
              "completedAt",
              "daysInCare",
              "createdAt",
            ]}
          />
        </div>

        {editing ? (
          <form className="form-grid" onSubmit={save}>
            <label>
              Full name
              <input name="fullName" defaultValue={p.fullName} required />
            </label>
            <label>
              Gender
              <select name="gender" defaultValue={p.gender}>
                <option>Female</option>
                <option>Male</option>
                <option>Other</option>
                <option>Unknown</option>
              </select>
            </label>
            <label>
              Age
              <input name="age" type="number" defaultValue={p.age ?? ""} />
            </label>
            <label>
              Date of death
              <input name="dateOfDeath" type="date" defaultValue={p.dateOfDeath} required />
            </label>
            <label>
              Cause of death
              <input name="causeOfDeath" defaultValue={p.causeOfDeath ?? ""} />
            </label>
            <label>
              Brought by
              <input name="broughtBy" defaultValue={p.broughtBy ?? ""} />
            </label>
            <label>
              Referring institution
              <input name="referringInstitution" defaultValue={p.referringInstitution ?? ""} />
            </label>
            <label>
              Next of kin name
              <input name="nextOfKinName" defaultValue={p.nextOfKinName ?? ""} />
            </label>
            <label>
              Next of kin contact
              <input name="nextOfKinContact" defaultValue={p.nextOfKinContact ?? ""} />
            </label>
            <label className="span-all">
              Notes
              <textarea name="notes" defaultValue={p.notes ?? ""} />
            </label>
            <div className="form-actions span-all">
              <button type="button" className="secondary" onClick={() => setEditing(false)}>
                Cancel edit
              </button>
              <button className="primary">Save changes</button>
            </div>
          </form>
        ) : (
          <>
            <div className="details-grid">
              {([
                "gender",
                "age",
                "dateOfDeath",
                "causeOfDeath",
                "admissionAt",
                "broughtBy",
                "referringInstitution",
                "nextOfKinName",
                "nextOfKinContact",
                "status",
                "daysInCare",
                "notes",
              ] as const).map((k) => (
                <div key={k}>
                  <small>{k.replace(/[A-Z]/g, (x) => ` ${x}`).toUpperCase()}</small>
                  <b>{displayValue(p[k], k)}</b>
                </div>
              ))}
            </div>
            <div className="modal-actions">
              {role === "Administrator" && (
                <button type="button" className="primary danger-button" onClick={() => setConfirmDelete(true)}>
                  <Trash2 size={15} />
                  Delete record
                </button>
              )}
              <button className="secondary" onClick={() => setEditing(true)}>
                Edit record
              </button>
              <button className="secondary" onClick={close}>
                Close
              </button>
            </div>
          </>
        )}

        <Panel title="Storage history">
          <Table columns={["category", "assignedAt", "releasedAt"]} rows={p.assignments as Item[]} />
        </Panel>
        <Panel title="Release history">
          <Table columns={["collectorName", "status", "requestedAt", "completedAt", "daysInCare"]} rows={p.releases as Item[]} />
        </Panel>
      </div>
      <ConfirmModal
        open={confirmDelete}
        title="Delete deceased record"
        message={`Delete ${p.fullName} (${p.mortuaryId})? This will permanently remove the record and its associated history.`}
        confirmLabel="Delete record"
        danger
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
