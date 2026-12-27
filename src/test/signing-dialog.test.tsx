import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi, beforeEach } from "vitest";
import { SendSigningDialog } from "../components/lf/send-signing-dialog";
import { api } from "../lib/api";
vi.mock("../lib/api", () => ({ api: vi.fn() }));
beforeEach(() => {
  vi.mocked(api)
    .mockReset()
    .mockImplementation(async (path) =>
      path.endsWith("/options")
        ? {
            users: [
              {
                id: "owner",
                name: "Business Owner",
                email: "owner@example.com",
                phone: "(212) 555-0123",
                role: "owner",
              },
            ],
            clients: [
              {
                id: "c",
                name: "Example Client",
                email: "client@example.com",
                phone: "415-555-0134",
              },
            ],
            delivery: { email: true, sms: true },
            cases: [
              { id: "case1", number: "CASE-001", clientId: "c" },
              { id: "case2", number: "CASE-002", clientId: "c" },
            ],
          }
        : { id: "request", sent: 2, failed: 0 },
    );
});
const go = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name: new RegExp("^" + name) }));
function Workspace({ hasSignature }: { hasSignature: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 80 }}>
      <button onClick={() => setOpen(true)}>Send for signature</button>
      <SendSigningDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Agreement"
        workspaceId="workspace"
        signatureFields={
          hasSignature
            ? [
                { name: "Owner signature", page: 1 },
                { name: "Client signature", page: 2 },
              ]
            : []
        }
        hasSignature={hasSignature}
        prepare={async () => new File(["pdf"], "Agreement.pdf", { type: "application/pdf" })}
      />
    </div>
  );
}
it("assigns two independently identified recipients to fields and submits ordered signing", async () => {
  render(<Workspace hasSignature />);
  fireEvent.click(screen.getByRole("button", { name: "Send for signature" }));
  expect(screen.getByRole("dialog").className).toContain("studio-dialog-content");
  await screen.findByRole("option", { name: /CASE-002/ });
  expect(screen.queryByLabelText("Select account")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Send to/ })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Find case"), { target: { value: "CASE-002" } });
  expect(screen.queryByRole("option", { name: /CASE-001/ })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Related case (optional)"), {
    target: { value: "case2" },
  });
  go("Signers");
  await screen.findByRole("option", { name: /Owner · Business Owner/ });
  fireEvent.change(screen.getByLabelText("Select account"), { target: { value: "owner" } });
  fireEvent.click(screen.getByRole("button", { name: "Add signer" }));
  fireEvent.change(screen.getAllByLabelText("Recipient type")[1], { target: { value: "email" } });
  fireEvent.change(screen.getAllByLabelText("Email address")[1], {
    target: { value: "client@example.com" },
  });
  go("Signing fields");
  const fields = [
    screen.getByLabelText("Assign Owner signature"),
    screen.getByLabelText("Assign Client signature"),
  ];
  const [owner, client] = Array.from(fields[0].querySelectorAll("option"))
    .slice(1)
    .map((o) => o.value);
  fireEvent.change(fields[0], { target: { value: owner } });
  fireEvent.change(fields[1], { target: { value: client } });
  go("Review & send");
  expect(screen.getByText("Agreement is ready to send.")).toBeInTheDocument();
  expect(screen.getByText("CASE-002 · Example Client")).toBeInTheDocument();
  expect(screen.getByText(/client@example.com · Email/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Send to 2 signer(s)" }));
  await waitFor(() => expect(api).toHaveBeenCalledWith("/document-studio/send", expect.anything()));
  const call = vi.mocked(api).mock.calls.find(([path]) => path === "/document-studio/send")!;
  expect(JSON.parse(String((call[1]?.body as FormData).get("request")))).toEqual({
    workspaceId: "workspace",
    title: "Agreement",
    caseId: "case2",
    ordered: true,
    expirationDays: 7,
    reminderDays: 0,
    notifyNext: true,
    notifyComplete: true,
    emailSubject: "",
    emailMessage: "",
    expirationWarningDays: 0,
    attachCompletedPdf: false,
    fieldRules: {},
    signers: [
      {
        userId: "owner",
        email: "owner@example.com",
        phone: "+12125550123",
        deliveryMethod: "email",
        smsConsent: false,
        fields: ["Owner signature"],
      },
      {
        email: "client@example.com",
        phone: "",
        deliveryMethod: "email",
        smsConsent: false,
        fields: ["Client signature"],
      },
    ],
  });
  expect(await screen.findByRole("status")).toHaveTextContent("2 recipient(s) accepted");
});
it("requires an unsigned signature field", async () => {
  render(<Workspace hasSignature={false} />);
  fireEvent.click(screen.getByRole("button", { name: "Send for signature" }));
  go("Signing fields");
  expect(screen.getByRole("alert")).toHaveTextContent("Place signature fields");
  go("Review & send");
  expect(screen.getByRole("button", { name: "Send to 1 signer(s)" })).toBeDisabled();
});

it("saves reusable role-based templates without requiring recipient identities or sending invitations", async () => {
  render(<Workspace hasSignature />);
  fireEvent.click(screen.getByRole("button", { name: "Send for signature" }));
  await screen.findByRole("option", { name: /CASE-001/ });
  fireEvent.change(screen.getByLabelText("Related case (optional)"), {
    target: { value: "case1" },
  });
  go("Signers");
  fireEvent.change(screen.getByLabelText("Role label (for templates)"), {
    target: { value: "Client" },
  });
  go("Delivery settings");
  fireEvent.change(screen.getByLabelText("Expires after (days)"), { target: { value: "14" } });
  fireEvent.change(screen.getByLabelText("Automatic reminders"), { target: { value: "3" } });
  fireEvent.change(screen.getByLabelText("Email subject"), { target: { value: "Please review" } });
  go("Review & send");
  expect(screen.getByRole("button", { name: "Send to 1 signer(s)" })).toBeDisabled();
  fireEvent.click(screen.getByLabelText("Save as reusable signing template"));
  fireEvent.change(screen.getByPlaceholderText("Template name"), {
    target: { value: "Service agreement" },
  });
  fireEvent.click(screen.getByRole("button", { name: /^Save$/ }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith("/document-studio/templates", expect.anything()),
  );
  const call = vi.mocked(api).mock.calls.find(([path]) => path === "/document-studio/templates")!;
  const data = JSON.parse(String((call[1]?.body as FormData).get("request")));
  expect(data).toMatchObject({
    name: "Service agreement",
    expirationDays: 14,
    reminderDays: 3,
    emailSubject: "Please review",
    roles: [{ name: "Client", fields: ["Owner signature", "Client signature"] }],
  });
  expect(data).not.toHaveProperty("caseId");
  expect(api).not.toHaveBeenCalledWith("/document-studio/send", expect.anything());
  expect(await screen.findByRole("status")).toHaveTextContent("Template saved");
});

it("resets the case for a new send and supports standalone agreements", async () => {
  render(<Workspace hasSignature />);
  fireEvent.click(screen.getByRole("button", { name: "Send for signature" }));
  await screen.findByRole("option", { name: /CASE-001/ });
  fireEvent.change(screen.getByLabelText("Related case (optional)"), {
    target: { value: "case1" },
  });
  fireEvent.click(screen.getByRole("button", { name: /^Close$/ }));
  fireEvent.click(screen.getByRole("button", { name: "Send for signature" }));
  await screen.findByRole("option", { name: /CASE-002/ });
  expect(screen.getByLabelText("Related case (optional)")).toHaveValue("");
  go("Signers");
  fireEvent.change(screen.getByLabelText("Select account"), { target: { value: "owner" } });
  go("Review & send");
  fireEvent.click(screen.getByRole("button", { name: "Send to 1 signer(s)" }));
  await waitFor(() => expect(api).toHaveBeenCalledWith("/document-studio/send", expect.anything()));
  const call = vi.mocked(api).mock.calls.find(([path]) => path === "/document-studio/send")!;
  expect(JSON.parse(String((call[1]?.body as FormData).get("request"))).caseId).toBeNull();
});

it("inherits configured options, required status and field sources from the PDF editor", async () => {
  const prepare = vi.fn(
    async () => new File(["pdf"], "Agreement.pdf", { type: "application/pdf" }),
  );
  render(
    <SendSigningDialog
      open
      onClose={() => {}}
      title="Choice agreement"
      workspaceId="workspace"
      hasSignature
      prepare={prepare}
      signatureFields={[
        { name: "Signature", page: 1, kind: "signature" },
        {
          name: "Service",
          page: 1,
          kind: "dropdown",
          rule: { required: true, label: "Service type", options: ["Lawn", "Cleanup"] },
        },
        {
          name: "Extras",
          page: 1,
          kind: "signerCheckbox",
          rule: { required: false, options: ["Windows", "Floors"] },
        },
        {
          name: "Company",
          page: 1,
          kind: "company",
          rule: { required: true, source: "client.company" },
        },
      ]}
    />,
  );
  go("Signers");
  await screen.findByRole("option", { name: /Owner · Business Owner/ });
  fireEvent.change(screen.getByLabelText("Select account"), { target: { value: "owner" } });
  go("Signing fields");
  expect(screen.queryByLabelText("Option 1")).not.toBeInTheDocument();
  for (const name of ["Service", "Extras", "Company"])
    fireEvent.click(screen.getByRole("button", { name: "Field properties: " + name }));
  expect(screen.getAllByLabelText("Option 1").map((v) => (v as HTMLInputElement).value)).toEqual([
    "Lawn",
    "Windows",
  ]);
  expect(screen.getByLabelText("Checkbox type")).toHaveValue("multiple");
  expect(screen.getByLabelText("Automatically populate from")).toHaveValue("client.company");
  go("Review & send");
  fireEvent.click(screen.getByRole("button", { name: "Send to 1 signer(s)" }));
  await waitFor(() => expect(api).toHaveBeenCalledWith("/document-studio/send", expect.anything()));
  const call = vi.mocked(api).mock.calls.find(([path]) => path === "/document-studio/send")!;
  const data = JSON.parse(String((call[1]?.body as FormData).get("request")));
  expect(data.fieldRules).toEqual({
    Service: { required: true, label: "Service type", options: ["Lawn", "Cleanup"] },
    Extras: { required: false, options: ["Windows", "Floors"] },
    Company: { required: true, source: "client.company" },
  });
  expect(prepare).toHaveBeenCalledWith(data.fieldRules);
});

it("allows jumping to incomplete review and correcting inputs without losing earlier changes", async () => {
  render(<Workspace hasSignature />);
  fireEvent.click(screen.getByRole("button", { name: "Send for signature" }));
  await screen.findByRole("option", { name: /CASE-001/ });
  go("Review & send");
  expect(screen.getByRole("button", { name: "Send to 1 signer(s)" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: /Check each signer’s account/ }));
  await screen.findByRole("option", { name: /Owner · Business Owner/ });
  fireEvent.change(screen.getByLabelText("Select account"), { target: { value: "owner" } });
  go("Delivery settings");
  fireEvent.change(screen.getByLabelText("Email subject"), {
    target: { value: "Please sign today" },
  });
  fireEvent.change(screen.getByLabelText("Expiration warning (days before)"), {
    target: { value: "15" },
  });
  go("Review & send");
  expect(screen.getByRole("button", { name: "Send to 1 signer(s)" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: /Check reminder and expiration values/ }));
  expect(screen.getByLabelText("Email subject")).toHaveValue("Please sign today");
  fireEvent.change(screen.getByLabelText("Expiration warning (days before)"), {
    target: { value: "2" },
  });
  fireEvent.change(screen.getByLabelText(/Schedule sending/), {
    target: { value: "2099-01-01T12:00" },
  });
  go("Signers");
  expect(screen.getByLabelText("Select account")).toHaveValue("owner");
  // Submission through Enter/submit outside review is ignored.
  fireEvent.submit(screen.getByRole("dialog").querySelector("form")!);
  expect(api).not.toHaveBeenCalledWith("/document-studio/send", expect.anything());
  go("Review & send");
  expect(screen.getByText("Please sign today")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Schedule agreement" }));
  await waitFor(() => expect(api).toHaveBeenCalledWith("/document-studio/send", expect.anything()));
  const data = JSON.parse(
    String(
      (
        vi.mocked(api).mock.calls.find(([path]) => path === "/document-studio/send")![1]
          ?.body as FormData
      ).get("request"),
    ),
  );
  expect(data).toMatchObject({
    scheduledAt: new Date("2099-01-01T12:00").toISOString(),
    expirationWarningDays: 2,
    emailSubject: "Please sign today",
    signers: [{ userId: "owner", fields: ["Owner signature", "Client signature"] }],
  });
});
it("edits an existing reusable template without sending or requiring actual signers", async () => {
  const template = {
    id: "t1",
    name: "Reusable contract",
    title: "Agreement",
    roles: [{ name: "Client", fields: ["Signature"] }],
    settings: {
      ordered: true,
      expirationDays: 7,
      reminderDays: 0,
      notifyNext: true,
      notifyComplete: true,
      emailSubject: "",
      emailMessage: "",
    },
    fields: [{ name: "Signature", page: 1, kind: "signature" as const }],
  };
  render(
    <SendSigningDialog
      open
      editTemplate
      template={template}
      onClose={() => {}}
      title="Agreement"
      workspaceId="workspace"
      hasSignature
      signatureFields={template.fields}
      prepare={async () => new File(["pdf"], "Agreement.pdf")}
    />,
  );
  fireEvent.change(screen.getByLabelText("Agreement title"), {
    target: { value: "Updated title" },
  });
  go("Signers");
  expect(screen.queryByLabelText("Select account")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Role label (for templates)")).toHaveValue("Client");
  go("Review template");
  expect(screen.getByText("Updated title", { selector: "p.font-medium" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Send to/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Save template" }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      "/document-studio/templates/t1",
      expect.objectContaining({ method: "PUT" }),
    ),
  );
  expect(api).not.toHaveBeenCalledWith("/document-studio/send", expect.anything());
  expect(await screen.findByRole("status")).toHaveTextContent("Template saved");
});

it("shows incomplete options and lets the sender fix them without leaving the setup", async () => {
  render(
    <SendSigningDialog
      open
      onClose={() => {}}
      title="Choice agreement"
      workspaceId="workspace"
      hasSignature
      prepare={async () => new File(["pdf"], "Agreement.pdf")}
      signatureFields={[
        { name: "Signature", page: 1, kind: "signature" },
        {
          name: "Choice",
          page: 1,
          kind: "radio",
          rule: { required: true, options: ["Accept", ""] },
        },
      ]}
    />,
  );
  go("Signers");
  await screen.findByRole("option", { name: /Owner · Business Owner/ });
  fireEvent.change(screen.getByLabelText("Select account"), { target: { value: "owner" } });
  go("Review & send");
  expect(screen.getByRole("button", { name: "Send to 1 signer(s)" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: /Finish configuring 1 field/ }));
  expect(screen.getByRole("button", { name: "Field properties: Choice" })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  fireEvent.change(screen.getByLabelText("Option 2"), { target: { value: "Decline" } });
  expect(screen.getByRole("button", { name: "Field properties: Choice" })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  go("Review & send");
  expect(screen.getByRole("button", { name: "Send to 1 signer(s)" })).toBeEnabled();
});

it("keeps field assignments tied to signer identities when signing order changes", async () => {
  render(<Workspace hasSignature />);
  fireEvent.click(screen.getByRole("button", { name: "Send for signature" }));
  go("Signers");
  await screen.findByRole("option", { name: /Owner · Business Owner/ });
  fireEvent.change(screen.getByLabelText("Select account"), { target: { value: "owner" } });
  fireEvent.click(screen.getByRole("button", { name: "Add signer" }));
  fireEvent.change(screen.getAllByLabelText("Recipient type")[1], { target: { value: "email" } });
  fireEvent.change(screen.getAllByLabelText("Email address")[1], {
    target: { value: "client@example.com" },
  });
  go("Signing fields");
  const select = screen.getByLabelText("Assign Owner signature");
  const [owner, client] = Array.from(select.querySelectorAll("option"))
    .slice(1)
    .map((o) => o.value);
  fireEvent.change(select, { target: { value: owner } });
  fireEvent.change(screen.getByLabelText("Assign Client signature"), { target: { value: client } });
  go("Signers");
  fireEvent.click(screen.getAllByRole("button", { name: "Move signer up" })[1]);
  go("Signing fields");
  expect(screen.getByLabelText("Assign Owner signature")).toHaveValue(owner);
  expect(screen.getByLabelText("Assign Client signature")).toHaveValue(client);
  go("Review & send");
  fireEvent.click(screen.getByRole("button", { name: "Send to 2 signer(s)" }));
  await waitFor(() => expect(api).toHaveBeenCalledWith("/document-studio/send", expect.anything()));
  const call = vi.mocked(api).mock.calls.find(([path]) => path === "/document-studio/send")!;
  const data = JSON.parse(String((call[1]?.body as FormData).get("request")));
  expect(data.signers).toEqual([
    {
      email: "client@example.com",
      phone: "",
      deliveryMethod: "email",
      smsConsent: false,
      fields: ["Client signature"],
    },
    {
      userId: "owner",
      email: "owner@example.com",
      phone: "+12125550123",
      deliveryMethod: "email",
      smsConsent: false,
      fields: ["Owner signature"],
    },
  ]);
});

it("prefills both account contacts, permits overrides and normalizes US numbers before sending", async () => {
  render(<Workspace hasSignature />);
  fireEvent.click(screen.getByRole("button", { name: "Send for signature" }));
  go("Signers");
  await screen.findByRole("option", { name: /Owner · Business Owner/ });
  fireEvent.change(screen.getByLabelText("Select account"), { target: { value: "owner" } });
  expect(screen.getByLabelText("Email address")).toHaveValue("owner@example.com");
  expect(screen.getByLabelText("Phone number (US)")).toHaveValue("+12125550123");
  fireEvent.change(screen.getByLabelText("Delivery method"), { target: { value: "both" } });
  fireEvent.change(screen.getByLabelText("Email address"), {
    target: { value: "alternate@example.com" },
  });
  fireEvent.change(screen.getByLabelText("Phone number (US)"), {
    target: { value: "+94771234567" },
  });
  go("Review & send");
  expect(screen.getByRole("button", { name: "Send to 1 signer(s)" })).toBeDisabled();
  go("Signers");
  fireEvent.change(screen.getByLabelText("Phone number (US)"), {
    target: { value: "(310) 555-0124" },
  });
  fireEvent.blur(screen.getByLabelText("Phone number (US)"));
  expect(screen.getByLabelText("Phone number (US)")).toHaveValue("+13105550124");
  go("Review & send");
  expect(screen.getByRole("button", { name: "Send to 1 signer(s)" })).toBeDisabled();
  go("Signers");
  fireEvent.click(screen.getByLabelText(/I confirm this recipient agreed/));
  go("Review & send");
  expect(
    screen.getByText(/Email \+ SMS · alternate@example.com · \+13105550124/),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Send to 1 signer(s)" }));
  await waitFor(() => expect(api).toHaveBeenCalledWith("/document-studio/send", expect.anything()));
  const call = vi.mocked(api).mock.calls.find(([path]) => path === "/document-studio/send")!;
  expect(JSON.parse(String((call[1]?.body as FormData).get("request"))).signers).toEqual([
    {
      userId: "owner",
      email: "alternate@example.com",
      phone: "+13105550124",
      deliveryMethod: "both",
      smsConsent: true,
      fields: ["Owner signature", "Client signature"],
    },
  ]);
});

it("can use linked client contact for an external SMS-only recipient without requiring email", async () => {
  render(<Workspace hasSignature />);
  fireEvent.click(screen.getByRole("button", { name: "Send for signature" }));
  await screen.findByRole("option", { name: /CASE-001/ });
  fireEvent.change(screen.getByLabelText("Related case (optional)"), {
    target: { value: "case1" },
  });
  go("Signers");
  fireEvent.change(screen.getByLabelText("Recipient type"), { target: { value: "email" } });
  fireEvent.click(screen.getByRole("button", { name: "Use linked client contact" }));
  expect(screen.getByLabelText("Phone number (US)")).toHaveValue("+14155550134");
  expect(screen.getByLabelText("Email address")).toHaveValue("client@example.com");
  fireEvent.change(screen.getByLabelText("Delivery method"), { target: { value: "sms" } });
  fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "" } });
  fireEvent.click(screen.getByLabelText(/I confirm this recipient agreed/));
  go("Review & send");
  expect(screen.getByRole("button", { name: "Send to 1 signer(s)" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Send to 1 signer(s)" }));
  await waitFor(() => expect(api).toHaveBeenCalledWith("/document-studio/send", expect.anything()));
  const call = vi.mocked(api).mock.calls.find(([path]) => path === "/document-studio/send")!;
  expect(JSON.parse(String((call[1]?.body as FormData).get("request"))).signers[0]).toMatchObject({
    name: "Example Client",
    email: "",
    phone: "+14155550134",
    deliveryMethod: "sms",
    smsConsent: true,
  });
});
