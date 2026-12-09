import { Link } from "react-router-dom";
import { BadgeCheck, Bed, Plus, Users } from "lucide-react";
import type { DashboardData } from "../types";
import { ErrorState, Metric, PageTitle, Panel, Table, useData } from "../components/ui";

export function Dashboard() {
  const { data, isLoading, error } = useData<DashboardData>("dashboard", "/dashboard");
  if (isLoading) return <div className="loading">Loading dashboard…</div>;
  if (error || !data) return <ErrorState error={error} />;

  return (
    <>
      <PageTitle
        title="Dashboard"
        description={`Operational overview · ${new Date().toLocaleDateString(undefined, { dateStyle: "long" })}`}
        action={
          <Link className="primary link-button" to="/register">
            <Plus size={17} /> New registration
          </Link>
        }
      />
      <div className="metric-grid">
        <Metric label="Total admissions" value={data.totals.deceased} icon={Users} />
        <Metric label="Currently stored" value={data.totals.stored} icon={Bed} />
        <Metric label="Released" value={data.totals.released} icon={BadgeCheck} />
        <Metric label="VIP category" value={data.storage.vip} icon={Bed} />
        <Metric label="Standard category" value={data.storage.standard} icon={Bed} />
      </div>
      <div className="dashboard-grid">
        <Panel title="Recent registrations">
          <Table columns={["mortuaryId", "fullName", "admissionAt", "status"]} rows={data.recent} />
        </Panel>
        <Panel title="Recent operational activity">
          <Table columns={["action", "entity", "createdAt"]} rows={data.activity} />
        </Panel>
      </div>
    </>
  );
}
