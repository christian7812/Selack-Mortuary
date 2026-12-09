import { useMemo } from "react";
import { Activity, Bed } from "lucide-react";
import type { DeceasedSummary, StorageOverview, User } from "../types";
import {
  ErrorState,
  Field,
  PageTitle,
  Panel,
  Metric,
  Table,
  useAction,
  useData,
} from "../components/ui";

export function Storage({ role }: { role: User["role"] }) {
  const { data, isLoading, error } = useData<StorageOverview>("storage", "/storage");
  const people = useData<DeceasedSummary[]>("deceased", "/deceased");
  const action = useAction();
  const currentCounts = useMemo(() => ({
    VIP: (data?.current ?? []).filter((row) => row.assignment.category === "VIP").length,
    Standard: (data?.current ?? []).filter((row) => row.assignment.category === "Standard").length,
  }), [data?.current]);

  function assign(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    action.mutate({
      url: "/storage/assign",
      body: { deceasedId: Number(body.deceasedId), category: body.category },
      successMessage: "Storage category assigned.",
    }, {
      onSuccess: () => form.reset(),
    });
  }

  if (error || people.error) {
    return (
      <>
        <PageTitle title="Storage management" description="Assign each stored person to the VIP or Standard category." />
        <ErrorState error={error ?? people.error} />
      </>
    );
  }

  return (
    <>
      <PageTitle
        title="Storage management"
        description="Assign each stored person to the VIP or Standard category."
      />
      <div className="metric-grid">
        <Metric label="VIP assignments" value={currentCounts.VIP} icon={Bed} />
        <Metric label="Standard assignments" value={currentCounts.Standard} icon={Bed} />
        <Metric label="Currently categorized" value={data?.current.length ?? 0} icon={Activity} />
      </div>
      {isLoading ? (
        <div className="loading">Loading storage…</div>
      ) : (
        <>
          <Panel title="Current assignments">
            <Table
              columns={["deceased", "category", "assignedAt"]}
              rows={(data?.current ?? []).map((row) => ({
                id: row.assignment.id,
                deceased: `${row.deceased.mortuaryId} — ${row.deceased.fullName}`,
                category: row.assignment.category,
                assignedAt: row.assignment.assignedAt,
              }))}
            />
          </Panel>
          <Panel title="Assignment history">
            <Table
              columns={["deceasedId", "category", "assignedAt", "releasedAt"]}
              rows={(data?.history ?? []).map((row) => ({
                ...row,
                deceasedId: row.mortuaryId,
              }))}
            />
          </Panel>
        </>
      )}
      {role === "Administrator" && (
        <Panel title="Assign storage category">
          <form onSubmit={assign} className="form-stack">
            <label>
              Deceased person
              <select name="deceasedId" required>
                <option value="">Choose stored person…</option>
                {people.data
                  ?.filter((person) => person.status === "Stored")
                  .map((person) => (
                    <option key={String(person.id)} value={person.id}>
                      {person.mortuaryId} · {person.fullName}
                    </option>
                  ))}
              </select>
            </label>
            <Field label="Category" name="category" options={["VIP", "Standard"]} required />
            <button className="primary" disabled={action.isPending}>
              Assign category
            </button>
          </form>
        </Panel>
      )}
    </>
  );
}
