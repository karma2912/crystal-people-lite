import { describe, expect, it } from "vitest";

import { buildReviewsCsv, csvCell, exportFilename, UTF8_BOM } from "@/lib/csv-export";
import type { Review } from "@/lib/types";

const team = [
  { id: "a", name: "Sanjay Yadav", designation: "Forklift Operator" },
  { id: "b", name: "Arijit Banerjee", designation: "Quality Checker" },
];

function review(employee_id: string, overrides: Partial<Review> = {}): Review {
  return {
    id: crypto.randomUUID(), employee_id, manager_id: "m", review_month: "2026-12-01",
    output_quality: 3, attendance: 1, teamwork: 3, overall: 2.33, comment: "Missed 6 shifts.",
    ai_assisted: false, employee_ack_at: null, employee_response: null, created_at: "", updated_at: "",
    ...overrides,
  };
}

const lines = (csv: string) => csv.slice(UTF8_BOM.length).split("\r\n");

describe("csvCell", () => {
  it("leaves plain values alone", () => {
    expect(csvCell("Sanjay Yadav")).toBe("Sanjay Yadav");
    expect(csvCell(4)).toBe("4");
    expect(csvCell(null)).toBe("");
  });
  it("quotes commas, quotes and line breaks, doubling quotes", () => {
    expect(csvCell("Good, careful work")).toBe('"Good, careful work"');
    expect(csvCell('He said "on time"')).toBe('"He said ""on time"""');
    expect(csvCell("Line one\nLine two")).toBe('"Line one\nLine two"');
    expect(csvCell("a\r\nb")).toBe('"a\r\nb"');
  });
  it("stops spreadsheet formulas in free text", () => {
    expect(csvCell("=HYPERLINK(\"http://x\")")).toBe('"\'=HYPERLINK(""http://x"")"');
    expect(csvCell("+91 98300")).toBe("'+91 98300");
    expect(csvCell("-1 for lateness")).toBe("'-1 for lateness");
    expect(csvCell("@admin")).toBe("'@admin");
  });
  it("keeps Hindi and Bengali text as is", () => {
    expect(csvCell("धन्यवाद, ठीक है")).toBe('"धन्यवाद, ठीक है"');
    expect(csvCell("ধন্যবাদ")).toBe("ধন্যবাদ");
  });
});

describe("buildReviewsCsv", () => {
  it("starts with a UTF-8 BOM and the header row, CRLF line endings", () => {
    const csv = buildReviewsCsv(team, [], "2026-12-01");
    expect(csv.startsWith(UTF8_BOM)).toBe(true);
    expect(lines(csv)).toEqual([
      "Employee,Designation,Month,Output Quality,Attendance,Teamwork,Overall,Comment,AI-assisted,Acknowledged on,Employee response",
      "",
    ]);
  });

  it("writes one row per review of the month, sorted by name", () => {
    const csv = buildReviewsCsv(
      team,
      [
        review("a", {
          ai_assisted: true,
          comment: "Careful handling.\nGoals for next month:\n- Be on time",
          employee_ack_at: "2026-12-31T20:00:00Z", // already 1 Jan in Kolkata
          employee_response: "Sorry, I will \"inform\" the shift lead.",
        }),
        review("b", { output_quality: 4, attendance: 4, teamwork: 5, overall: 4.33, comment: "Strong month" }),
        review("a", { review_month: "2026-11-01" }), // other month: left out
        review("zzz"), // not on this team: left out
      ],
      "2026-12-01",
    );
    const [header, ...rest] = csv.slice(UTF8_BOM.length).split(/\r\n(?=[A-Z]|$)/);
    expect(header.startsWith("Employee,")).toBe(true);
    expect(rest.filter(Boolean)).toEqual([
      "Arijit Banerjee,Quality Checker,Dec 2026,4,4,5,4.33,Strong month,No,,",
      'Sanjay Yadav,Forklift Operator,Dec 2026,3,1,3,2.33,"Careful handling.\nGoals for next month:\n- Be on time",Yes,2027-01-01,"Sorry, I will ""inform"" the shift lead."',
    ]);
  });

  it("names the file by month", () => {
    expect(exportFilename("2026-12-01")).toBe("crystal-people-2026-12.csv");
  });
});
