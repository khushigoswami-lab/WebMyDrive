import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import {
  autoMapFields,
  detectDelimiter,
  normalizeHeaderKey,
  parseCsvDatePreview,
  parseCsvRows,
  readCsvFileText,
} from "@/lib/csvUtils";
import CustomerCsvImportMappingModal, {
  CUSTOMER_CSV_FIELD_DEFINITIONS,
} from "@/components/admin/CustomerCsvImportMappingModal";

function makeCsvFile(content: string | Uint8Array, name = "customers.csv"): File {
  const bytes =
    typeof content === "string" ? new TextEncoder().encode(content) : content;
  const file = new File([bytes], name, { type: "text/csv" });
  if (typeof file.arrayBuffer !== "function") {
    Object.defineProperty(file, "arrayBuffer", {
      value: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    });
  }
  if (typeof file.text !== "function") {
    Object.defineProperty(file, "text", {
      value: async () =>
        typeof content === "string" ? content : new TextDecoder().decode(bytes),
    });
  }
  return file;
}

describe("csvUtils", () => {
  it("normalizes header keys and detects delimiters", () => {
    expect(normalizeHeaderKey("First Name ")).toBe("firstname");
    expect(normalizeHeaderKey("Invoice #")).toBe("invoice");
    expect(normalizeHeaderKey("GST_Number")).toBe("gstnumber");

    expect(detectDelimiter("Email;First Name;Renewal Date\n")).toBe(";");
    expect(detectDelimiter("Email\tFirst Name\tRenewal Date\n")).toBe("\t");
    expect(detectDelimiter("Email,First Name,Renewal Date\n")).toBe(",");
  });

  it("parses CRLF, semicolon delimiters, quoted fields, and escaped quotes", () => {
    const raw =
      '\uFEFF"Email";"Company Name";"Notes"\r\n' +
      '"alice@webmydrive.com";"Acme; ""East"" Pvt Ltd";"Line 1\r\nLine 2"\r\n' +
      '"bob";"Beta Corp";"Simple note"\r\n';

    const parsed = parseCsvRows(raw);
    expect(parsed.headers).toEqual(["Email", "Company Name", "Notes"]);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]).toEqual([
      "alice@webmydrive.com",
      'Acme; "East" Pvt Ltd',
      "Line 1\nLine 2",
    ]);
    expect(parsed.rows[1]).toEqual(["bob", "Beta Corp", "Simple note"]);
  });

  it("parses DD/MM/YY, DD/MM/YYYY, ISO, and DD-MMM-YY dates and flags invalid dates", () => {
    expect(parseCsvDatePreview("30/11/23")).toEqual({
      iso: "2023-11-30",
      display: "30 Nov 2023",
    });
    expect(parseCsvDatePreview("05/12/2024")).toEqual({
      iso: "2024-12-05",
      display: "05 Dec 2024",
    });
    expect(parseCsvDatePreview("2026-01-15")).toEqual({
      iso: "2026-01-15",
      display: "15 Jan 2026",
    });
    expect(parseCsvDatePreview("30-Nov-25")).toEqual({
      iso: "2025-11-30",
      display: "30 Nov 2025",
    });
    expect(parseCsvDatePreview("")).toEqual({ display: "—" });
    expect(parseCsvDatePreview("invalid-date")).toEqual({
      display: "invalid-date",
      invalid: true,
    });
  });

  it("reads UTF-8 BOM, UTF-16 LE BOM, and Windows-1252 CSV files", async () => {
    const utf8BomBytes = new Uint8Array([
      0xef, 0xbb, 0xbf,
      ...new TextEncoder().encode("Email,Name\njohn@webmydrive.com,John\n"),
    ]);
    expect(await readCsvFileText(makeCsvFile(utf8BomBytes))).toBe(
      "Email,Name\njohn@webmydrive.com,John\n"
    );

    const utf16Text = "Email,Name\njane@webmydrive.com,Jane\n";
    const utf16Bytes = new Uint8Array(2 + utf16Text.length * 2);
    utf16Bytes[0] = 0xff;
    utf16Bytes[1] = 0xfe;
    for (let i = 0; i < utf16Text.length; i++) {
      const code = utf16Text.charCodeAt(i);
      utf16Bytes[2 + i * 2] = code & 0xff;
      utf16Bytes[2 + i * 2 + 1] = code >> 8;
    }
    expect(await readCsvFileText(makeCsvFile(utf16Bytes))).toBe(utf16Text);

    // 0xE9 in Windows-1252 is 'é' (invalid standalone byte in UTF-8)
    const win1252Bytes = new Uint8Array([
      ...new TextEncoder().encode("Email,Name\nren"),
      0xe9,
      ...new TextEncoder().encode("@webmydrive.com,Ren"),
      0xe9,
      ...new TextEncoder().encode("\n"),
    ]);
    expect(await readCsvFileText(makeCsvFile(win1252Bytes))).toBe(
      "Email,Name\nrené@webmydrive.com,René\n"
    );
  });

  it("auto-maps customer headers and leaves absent fields as -1", () => {
    const headers = [
      "Email",
      "First Name",
      "Last Name",
      "Invoice No",
      "Renewal Date",
      "Total Amount",
    ];
    const map = autoMapFields(headers, CUSTOMER_CSV_FIELD_DEFINITIONS);
    expect(map.email).toBe(0);
    expect(map.firstName).toBe(1);
    expect(map.lastName).toBe(2);
    expect(map.invoiceNumber).toBe(3);
    expect(map.renewalDate).toBe(4);
    expect(map.totalAmount).toBe(5);
    expect(map.whatsapp).toBe(-1);
    expect(map.ou).toBe(-1);
  });
});

describe("CustomerCsvImportMappingModal", () => {
  it("renders auto-mapped fields, highlights required/renewal fields, shows warnings, and passes columnMap to onConfirm", async () => {
    const csv = [
      "Email;First Name;Last Name;Plan Name;Invoice Number;Total Amount;Renewal Date;Status",
      "john;John;Doe;Cloud Storage - 5 TB;INV-2026-001;4956;30/11/26;ACTIVE",
      ";Missing;Email;Cloud Storage - 1 TB;;1200;bad-date;SUSPENDED",
    ].join("\r\n");

    const file = makeCsvFile(csv, "bulk_customers.csv");
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    render(
      <CustomerCsvImportMappingModal
        open={true}
        file={file}
        onClose={onClose}
        onConfirm={onConfirm}
      />
    );

    await waitFor(() => {
      expect(screen.getByText("2 rows detected")).toBeInTheDocument();
    });

    expect(
      screen.getByText("Map Customer CSV Columns & Preview Import")
    ).toBeInTheDocument();
    expect(screen.getByText("8 of 27 fields mapped")).toBeInTheDocument();
    expect(screen.getByText("Required")).toBeInTheDocument();
    expect(screen.getByText("Verify Date")).toBeInTheDocument();

    // Preview table formatting & resolved email
    expect(screen.getByText("john@webmydrive.com")).toBeInTheDocument();
    expect(screen.getByText("John Doe")).toBeInTheDocument();
    expect(screen.getAllByText("INV-2026-001").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("30 Nov 2026").length).toBeGreaterThanOrEqual(1);

    // Row warnings banner and per-row issues
    expect(screen.getByText("Row warnings detected in CSV")).toBeInTheDocument();
    expect(screen.getByText(/Missing email; Invalid Renewal Date: "bad-date"/)).toBeInTheDocument();

    const importBtn = screen.getByRole("button", { name: "Import 2 Customers" });
    fireEvent.click(importBtn);

    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledTimes(1);
    });

    const [confirmedFile, confirmedMap] = onConfirm.mock.calls[0];
    expect(confirmedFile).toBe(file);
    expect(confirmedMap).toMatchObject({
      email: 0,
      firstName: 1,
      lastName: 2,
      planName: 3,
      invoiceNumber: 4,
      totalAmount: 5,
      renewalDate: 6,
      status: 7,
      whatsapp: -1,
      ou: -1,
    });
  });
});
