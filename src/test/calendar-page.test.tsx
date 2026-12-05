import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentType } from "react";
import { useStore } from "@/lib/store";
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: any) => ({ options }),
}));
import { Route } from "@/routes/_authenticated/calendar";
const Page = Route.options.component as ComponentType;
const now = new Date();
const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
beforeEach(() => {
  useStore.setState({
    sessionUserId: "owner",
    users: [{ id: "owner", role: "owner", name: "Owner", status: "Active" }] as any,
    clients: [],
    cases: Array.from({ length: 25 }, (_, i) => ({
      id: `case-${i}`,
      number: `CAL-${i}`,
      status: "Scheduled",
      residentName: `Tenant ${i}`,
      type: "Service",
      serviceDate: date,
      serviceTime: "09:00",
      staffId: "owner",
      managerId: "owner",
    })) as any,
    events: [
      {
        id: "meeting",
        title: "Office meeting",
        date,
        time: "15:00",
        staffId: "owner",
        location: "Office",
        notes: "",
      },
    ],
    upsertEvent: vi.fn(async () => true),
    deleteEvent: vi.fn(async () => true),
  });
});
afterEach(cleanup);
it("bounds a busy daily schedule and shows additional entries only on demand", () => {
  render(<Page />);
  const daily = screen.getByRole("complementary", { name: "Daily schedule" });
  expect(within(daily).getAllByRole("article")).toHaveLength(20);
  fireEvent.click(within(daily).getByRole("button", { name: /Show more/ }));
  expect(within(daily).getAllByRole("article")).toHaveLength(26);
});
it("filters team events, switches to agenda and navigates back to today", () => {
  render(<Page />);
  fireEvent.click(screen.getByRole("button", { name: "Team events" }));
  const daily = screen.getByRole("complementary", { name: "Daily schedule" });
  expect(within(daily).getAllByRole("article")).toHaveLength(1);
  expect(within(daily).getByText("Office meeting")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Agenda" }));
  expect(document.querySelector(".cal-agenda")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Next month" }));
  expect(screen.getByText("No matching items scheduled this month.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Today" }));
  expect(within(daily).getByText("Office meeting")).toBeInTheDocument();
});
it("saves an event through the existing store action", async () => {
  render(<Page />);
  fireEvent.click(screen.getByRole("button", { name: "Add event" }));
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Site visit" } });
  fireEvent.click(screen.getByRole("button", { name: "Save event" }));
  expect(useStore.getState().upsertEvent).toHaveBeenCalledWith(
    expect.objectContaining({ title: "Site visit", date }),
  );
});
