"use client";

export function PrintButton() {
  return (
    <div className="no-print" style={{ display: "flex", gap: 8 }}>
      <a className="btn" href="/supply" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>
        Back
      </a>
      <button type="button" className="btn btn-primary" onClick={() => window.print()}>
        Print or save as PDF
      </button>
    </div>
  );
}
