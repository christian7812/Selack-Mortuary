import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { api, downloadBlob } from "../lib/api";
import type { DeceasedSummary, DocumentRow, ReleaseRow } from "../types";
import { formatDateTime } from "../utils/format";
import { ConfirmModal, ErrorState, PageTitle, Panel, useData, useToast } from "../components/ui";

export function Documents() {
  const [chosen, setChosen] = useState<File | null>(null);
  const [person, setPerson] = useState("");
  const [release, setRelease] = useState("");
  const [mode, setMode] = useState("person");
  const [q, setQ] = useState("");
  const [confirmDoc, setConfirmDoc] = useState<DocumentRow | null>(null);
  const [busy, setBusy] = useState(false);

  const qc = useQueryClient();
  const { notify } = useToast();
  const records = useData<DocumentRow[]>("documents", "/documents");
  const people = useData<DeceasedSummary[]>("deceased", "/deceased");
  const releases = useData<ReleaseRow[]>("releases", "/releases");

  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!chosen) return;
    const form = e.currentTarget;
    const data = new FormData();
    data.append("file", chosen);
    if (mode === "release") data.append("releaseId", release);
    else data.append("deceasedId", person);
    setBusy(true);
    try {
      await api("/documents", { method: "POST", body: data });
      setChosen(null);
      form.reset();
      await qc.invalidateQueries({ queryKey: ["documents"] });
      notify("Document uploaded securely.", "success");
    } catch (x) {
      notify(x instanceof Error ? x.message : "Upload failed", "error");
    } finally {
      setBusy(false);
    }
  }

  async function deleteDoc() {
    if (!confirmDoc) return;
    setBusy(true);
    try {
      await api(`/documents/${confirmDoc.document.id}`, { method: "DELETE" });
      await qc.invalidateQueries({ queryKey: ["documents"] });
      notify(`Deleted ${confirmDoc.document.originalName}.`, "success");
      setConfirmDoc(null);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Delete failed", "error");
    } finally {
      setBusy(false);
    }
  }

  if (records.error || people.error || releases.error) {
    return (
      <>
        <PageTitle
          title="Documents"
          description="Restricted access to admission, identity, medical and release documents."
        />
        <ErrorState error={records.error ?? people.error ?? releases.error} />
      </>
    );
  }

  const term = q.trim().toLowerCase();
  const filtered = (records.data ?? []).filter((row) => {
    if (!term) return true;
    return (
      String(row.document.originalName).toLowerCase().includes(term) ||
      String(row.mortuaryId).toLowerCase().includes(term) ||
      String(row.personName).toLowerCase().includes(term)
    );
  });

  return (
    <>
      <PageTitle
        title="Documents"
        description="Restricted access to admission, identity, medical and release documents."
      />
      <Panel title="Secure upload">
        <form className="form-grid" onSubmit={upload}>
          <label>
            Associate with
            <select value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="person">Deceased person record</option>
              <option value="release">Release request</option>
            </select>
          </label>
          {mode === "person" ? (
            <label>
              Deceased person
              <select value={person} onChange={(e) => setPerson(e.target.value)} required>
                <option value="">Select record…</option>
                {people.data?.map((p) => (
                  <option key={String(p.id)} value={String(p.id)}>
                    {p.mortuaryId} · {p.fullName}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label>
              Release request
              <select value={release} onChange={(e) => setRelease(e.target.value)} required>
                <option value="">Select release request…</option>
                {releases.data?.map((r) => (
                  <option key={String(r.release.id)} value={String(r.release.id)}>
                    {r.person.mortuaryId} · {r.release.collectorName} · {r.release.status}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            File · PDF, JPEG, PNG · max 10 MB
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              onChange={(e) => setChosen(e.target.files?.[0] ?? null)}
              required
            />
          </label>
          <button
            className="primary"
            disabled={busy || !chosen || (mode === "person" ? !person : !release)}
          >
            {busy ? "Uploading…" : "Upload document"}
          </button>
        </form>
      </Panel>
      <div className="search-bar">
        <Search size={18} />
        <input
          placeholder="Filter by filename, Mortuary ID, or person…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <Panel title={`Stored documents · ${filtered.length}`}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {["Original name", "Mortuary ID", "Person name", "Mime type", "Uploaded", "Actions"].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
                <tr key={String(row.document.id)}>
                  <td>{row.document.originalName}</td>
                  <td>
                    <strong className="id-text">{row.mortuaryId}</strong>
                  </td>
                  <td>{row.personName}</td>
                  <td>{row.document.mimeType}</td>
                  <td>{formatDateTime(row.document.createdAt)}</td>
                  <td>
                    <div className="inline-actions">
                      <button
                        className="small-button"
                        onClick={async () => {
                          try {
                            const blob = await api<Blob>(`/documents/${row.document.id}/download`);
                            downloadBlob(blob, row.document.originalName);
                          } catch (error) {
                            notify(error instanceof Error ? error.message : "Download failed", "error");
                          }
                        }}
                      >
                        Download
                      </button>
                      <button className="small-button danger-text" onClick={() => setConfirmDoc(row)}>
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <ConfirmModal
        open={Boolean(confirmDoc)}
        title="Delete document"
        message={`Permanently delete ${confirmDoc?.document?.originalName ?? "this document"}?`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onCancel={() => setConfirmDoc(null)}
        onConfirm={deleteDoc}
      />
    </>
  );
}
