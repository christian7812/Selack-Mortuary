import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, Bed, Download, Users } from "lucide-react";
import { api, downloadBlob } from "../lib/api";
import type { ReportData } from "../types";
import { ErrorState, Field, Metric, PageTitle, Panel, Table, useToast } from "../components/ui";

export function Reports() {
  const [range, setRange] = useState({ from: "", to: "" });
  const [downloading, setDownloading] = useState<string | null>(null);
  const { notify } = useToast();
  const params = new URLSearchParams(Object.fromEntries(Object.entries(range).filter(([, v]) => v)));
  const q = useQuery({
    queryKey: ["reports", range],
    queryFn: () => api<ReportData>(`/reports?${params}`),
  });

  async function handleDownload(url: string, filename: string, key: string) {
    setDownloading(key);
    try {
      const blob = await api<Blob>(url);
      downloadBlob(blob, filename);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Download failed", "error");
    } finally {
      setDownloading(null);
    }
  }

  if (q.error) {
    return (
      <>
        <PageTitle
          title="Reports & statistics"
          description="Operational reporting derived from live facility records."
        />
        <ErrorState error={q.error} />
      </>
    );
  }

  return (
    <>
      <PageTitle
        title="Reports & statistics"
        description="Operational reporting derived from live facility records."
        action={
          <div className="inline-actions">
            <button
              type="button"
              className="secondary link-button"
              disabled={downloading !== null}
              onClick={() => handleDownload(`/reports.pdf?${params}`, "morguedesk-operational-report.pdf", "report-pdf")}
            >
              <Download size={15} />
              {downloading === "report-pdf" ? "Downloading…" : "Download PDF"}
            </button>
            <button
              type="button"
              className="secondary link-button"
              disabled={downloading !== null}
              onClick={() => handleDownload("/records.pdf", "morguedesk-all-records.pdf", "records-pdf")}
            >
              <Download size={15} />
              {downloading === "records-pdf" ? "Downloading…" : "Download all records PDF"}
            </button>
            <button
              type="button"
              className="secondary link-button"
              disabled={downloading !== null}
              onClick={() => handleDownload(`/reports.csv?${params}`, "morguedesk-report.csv", "report-csv")}
            >
              {downloading === "report-csv" ? "Downloading…" : "Download CSV"}
            </button>
          </div>
        }
      />
      <Panel title="Filter reporting period">
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setRange({ from: String(f.get("from")), to: String(f.get("to")) });
          }}
        >
          <Field label="From" name="from" type="date" />
          <Field label="To" name="to" type="date" />
          <button className="primary">Apply filter</button>
          <button type="button" className="secondary" onClick={() => window.print()}>
            Print
          </button>
        </form>
      </Panel>
      {q.isLoading ? (
        <div className="loading">Loading report…</div>
      ) : (
        q.data && (
          <>
            <div className="metric-grid">
              <Metric label="Admissions in period" value={q.data.admissions} icon={Users} />
              <Metric label="Currently stored" value={q.data.stored} icon={Bed} />
              <Metric label="Released" value={q.data.released} icon={BadgeCheck} />
              <Metric label="VIP category assignments" value={q.data.vipAssignments} icon={Bed} />
              <Metric label="Standard category assignments" value={q.data.standardAssignments} icon={Bed} />
              <Metric label="Completed releases" value={q.data.completedReleases} icon={BadgeCheck} />
            </div>
            <Panel title="Admissions">
              <Table columns={["mortuaryId", "fullName", "admissionAt", "status"]} rows={q.data.records} />
            </Panel>
          </>
        )
      )}
    </>
  );
}
