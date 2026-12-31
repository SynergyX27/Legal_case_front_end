import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ManageOnboarding } from "@/components/taskboard/configurable-onboarding";
import { api } from "@/lib/api";
import { onboardingInboxChanged, useOnboardingInbox } from "@/lib/use-onboarding-inbox";
import type { User } from "@/lib/domain";

vi.mock("@/lib/api", () => ({ api: vi.fn() }));
const owner = { id: "owner", role: "owner", status: "Active", name: "Owner" } as User;
const questions = [
  { id: "q1", text: "First answer", section: "General" },
  { id: "q2", text: "Second answer", section: "General" },
  { id: "q3", text: "Third answer", section: "General" },
];
const original = {
  id: "item1",
  requirement_id: "req1",
  code: "APP 1",
  name: "Application",
  kind: "questions",
  required: true,
  questions,
  answers: { q1: "a", q2: "b", q3: "c" },
  decisions: {
    q1: { approved: true, reason: "" },
    q2: { approved: false, reason: "Old correction" },
  },
  status: "Submitted",
  note: "",
};
let item: typeof original;
let pending: number;
beforeEach(() => {
  item = structuredClone(original);
  pending = 1;
  vi.mocked(api).mockImplementation(async (path, options) => {
    const member = {
      member: "crew1",
      name: "Crew One",
      email: "one@test.invalid",
      color: "Green",
      approved: pending === 0 ? 1 : 0,
      total: 1,
      submitted: pending,
      mode: "automatic",
      items: [item],
      trainingRequirements: [],
      training: [],
      history: [],
    };
    if (path === "/onboarding/v2/requirements") return [];
    if (path === "/onboarding/v2/office")
      return [
        { ...member, items: undefined },
        { ...member, member: "crew2", name: "Crew Two", submitted: 0 },
      ];
    if (path === "/onboarding/v2/office/crew1") return member;
    if (path === "/onboarding/v2/items/item1/review" && options?.method === "POST") {
      item = {
        ...item,
        status: Object.values((options.body as any).decisions).every((d: any) => d.approved)
          ? "Approved"
          : "Changes requested",
        decisions: (options.body as any).decisions,
      };
      pending = 0;
      return { ok: true };
    }
    throw Error("Unexpected path " + path);
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
async function openReview() {
  render(<ManageOnboarding me={owner} />);
  fireEvent.click(await screen.findByRole("button", { name: /Crew One/ }));
  fireEvent.click(await screen.findByRole("button", { name: /APP 1.*Awaiting review/ }));
}
it("bulk toggle is reversible, preserves locked answers and submits only on Approve", async () => {
  await openReview();
  expect(screen.getByRole("button", { name: "Approve", exact: true })).toBeDisabled();
  expect(screen.getByLabelText("Review answer 2")).toHaveValue("");
  fireEvent.change(screen.getByLabelText("Review answer 2"), { target: { value: "reject" } });
  fireEvent.change(screen.getByLabelText("Correction reason for answer 2"), {
    target: { value: "Please clarify" },
  });
  const toggle = screen.getByRole("switch", { name: "Approve all answers" });
  fireEvent.click(toggle);
  expect(screen.getByRole("button", { name: "Approve", exact: true })).toBeEnabled();
  expect(api).not.toHaveBeenCalledWith("/onboarding/v2/items/item1/review", expect.anything());
  fireEvent.click(toggle);
  expect(screen.getByLabelText("Correction reason for answer 2")).toHaveValue("Please clarify");
  expect(screen.getByRole("button", { name: "Request corrections" })).toBeDisabled();
  fireEvent.click(toggle);
  fireEvent.click(screen.getByRole("button", { name: "Approve", exact: true }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith("/onboarding/v2/items/item1/review", {
      method: "POST",
      body: {
        decisions: {
          q1: { approved: true, reason: "" },
          q2: { approved: true, reason: "" },
          q3: { approved: true, reason: "" },
        },
      },
    }),
  );
  expect(await screen.findByRole("button", { name: /APP 1.*Approved/ })).toBeInTheDocument();
  await waitFor(() =>
    expect(screen.queryByLabelText("1 submissions awaiting review")).not.toBeInTheDocument(),
  );
});
it("requires reasons for corrections, keeps approved decisions and filters the queue", async () => {
  await openReview();
  fireEvent.click(screen.getByRole("button", { name: "Awaiting review", exact: true }));
  expect(screen.queryByRole("button", { name: /Crew Two/ })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Review answer 2"), { target: { value: "reject" } });
  fireEvent.change(screen.getByLabelText("Review answer 3"), { target: { value: "approve" } });
  expect(screen.getByRole("button", { name: "Request corrections" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Correction reason for answer 2"), {
    target: { value: "Update this answer" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Request corrections" }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith("/onboarding/v2/items/item1/review", {
      method: "POST",
      body: {
        decisions: {
          q1: { approved: true, reason: "" },
          q2: { approved: false, reason: "Update this answer" },
          q3: { approved: true, reason: "" },
        },
      },
    }),
  );
  expect(await screen.findByText("No submissions awaiting review.")).toBeInTheDocument();
});
it("refreshes pending submissions without leaving a review, and does not query for crew", async () => {
  function Probe({ me }: { me: User }) {
    const { pending } = useOnboardingInbox(me);
    return <output aria-label="pending count">{pending}</output>;
  }
  const view = render(<Probe me={owner} />);
  await waitFor(() => expect(screen.getByLabelText("pending count")).toHaveTextContent("1"));
  pending = 3;
  act(() => window.dispatchEvent(new Event(onboardingInboxChanged)));
  await waitFor(() => expect(screen.getByLabelText("pending count")).toHaveTextContent("3"));
  const calls = vi.mocked(api).mock.calls.length;
  view.rerender(<Probe me={{ ...owner, role: "crew", id: "crew1" }} />);
  expect(screen.getByLabelText("pending count")).toHaveTextContent("0");
  act(() => window.dispatchEvent(new Event(onboardingInboxChanged)));
  expect(api).toHaveBeenCalledTimes(calls);
});
