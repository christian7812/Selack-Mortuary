import { useState } from "react";
import type { DeceasedSummary, ReleaseRow } from "../types";
import { formatDateTime } from "../utils/format";
import {
  ConfirmModal,
  ErrorState,
  Field,
  PageTitle,
  Panel,
  Status,
  useAction,
  useData,
} from "../components/ui";

const RELEASE_STATUSES = ["All", "Completed", "Cancelled", "Rejected", "Pending", "Approved"] as const;
type ReleaseForm = {
  deceasedId: number;
  collectorName: string;
  relationship: string;
  phone: string;
  notes: string;
  mortuaryId: string;
  personName: string;
};

export function Releases() {
  const { data = [], isLoading, error } = useData<ReleaseRow[]>("releases", "/releases");
  const people = useData<DeceasedSummary[]>("deceased", "/deceased");
  const action = useAction();
  const [statusFilter, setStatusFilter] = useState<(typeof RELEASE_STATUSES)[number]>("All");
  const [confirmRelease, setConfirmRelease] = useState<ReleaseForm | null>(null);

  function prepareRelease(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const person = people.data?.find((row) => Number(row.id) === Number(values.deceasedId));
    if (!person) return;
    setConfirmRelease({
      deceasedId: Number(values.deceasedId),
      collectorName: String(values.collectorName),
      relationship: String(values.relationship),
      phone: String(values.phone),
      notes: String(values.notes),
      mortuaryId: String(person.mortuaryId),
      personName: String(person.fullName),
    });
  }

  if (error || people.error) {
    return (
      <>
        <PageTitle title="Body releases" description="Complete and record custody releases directly." />
        <ErrorState error={error ?? people.error} />
      </>
    );
  }

  const filtered = statusFilter === "All"
    ? data
    : data.filter((row) => row.release?.status === statusFilter);

  return (
    <>
      <PageTitle
        title="Body releases"
        description="Staff can complete a release directly without administrator approval or supporting documents."
      />
      <Panel title="Complete a release">
        <form id="release-form" className="form-grid" onSubmit={prepareRelease}>
          <label className="span-all">
            Deceased person
            <select name="deceasedId" required>
              <option value="">Select stored person…</option>
              {people.data
                ?.filter((person) => person.status === "Stored")
                .map((person) => (
                  <option key={String(person.id)} value={person.id}>
                    {person.mortuaryId} · {person.fullName}
                  </option>
                ))}
            </select>
          </label>
          <Field label="Collector full name" name="collectorName" required />
          <Field label="Relationship" name="relationship" required />
          <Field label="Collector phone" name="phone" required />
          <label className="span-all">
            Notes
            <textarea name="notes" />
          </label>
          <button className="primary span-all" disabled={action.isPending}>
            Review and complete release
          </button>
        </form>
      </Panel>
      <div className="toolbar-row">
        <div className="filter-pills" role="group" aria-label="Filter release records by status">
          {RELEASE_STATUSES.map((status) => (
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
        <div className="loading">Loading…</div>
      ) : (
        <Panel title={`Release records · ${filtered.length}`}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {["Person", "Mortuary ID", "Collector", "Relationship", "Phone", "Released", "Status", "Days in care"].map((label) => (
                    <th key={label}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => {
                  const release = row.release;
                  return (
                    <tr key={String(release.id)}>
                      <td>{String(row.person.fullName)}</td>
                      <td><strong className="id-text">{String(row.person.mortuaryId)}</strong></td>
                      <td>{String(release.collectorName)}</td>
                      <td>{String(release.relationship)}</td>
                      <td>{String(release.phone)}</td>
                      <td>{formatDateTime(release.completedAt ?? release.requestedAt)}</td>
                      <td><Status value={String(release.status)} /></td>
                      <td>{release.daysInCare == null ? "—" : `${release.daysInCare} days`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      <ConfirmModal
        open={Boolean(confirmRelease)}
        title="Complete custody release"
        message={`This will immediately mark ${confirmRelease?.personName ?? "this person"} (${confirmRelease?.mortuaryId ?? ""}) as released to ${confirmRelease?.collectorName ?? "the named collector"}. This action cannot be undone.`}
        confirmLabel="Complete release"
        danger
        busy={action.isPending}
        onCancel={() => setConfirmRelease(null)}
        onConfirm={() => {
          if (!confirmRelease) return;
          action.mutate({
            url: "/releases",
            body: {
              deceasedId: confirmRelease.deceasedId,
              collectorName: confirmRelease.collectorName,
              relationship: confirmRelease.relationship,
              phone: confirmRelease.phone,
              notes: confirmRelease.notes,
            },
            successMessage: "Custody release completed.",
          }, {
            onSuccess: () => {
              setConfirmRelease(null);
              document.querySelector<HTMLFormElement>("#release-form")?.reset();
            },
          });
        }}
      />
    </>
  );
}
