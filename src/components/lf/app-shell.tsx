import {ProfileAvatar} from "./profile-avatar";
import "@/styles/navigation-layouts.css";
import { reportSections, reportSection } from "@/lib/report-sections";
import { useLayoutPreference } from "@/lib/layout-preference";
import { roleLabel } from "@/lib/role-profiles";
import { FileUploadWorker } from "./file-upload-worker";
import { Mail } from "lucide-react";
import { ThemeToggle } from "./theme-provider";
import { LayoutPicker } from "./layout-picker";
import { ThemePicker } from "./theme-picker";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import {
  ShieldCheck,
  LayoutDashboard,
  FolderOpen,
  Users,
  CalendarDays,
  FileText,
  FilePenLine,
  Receipt,
  MessagesSquare,
  BarChart3,
  UserCog,
  Settings,
  Bell,
  Plus,
  Search,
  LogOut,
  PanelLeftClose,
  PanelLeft,
  Menu,
  Building2,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Palette,
  ArrowUpRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Avatar, Logo } from "./ui-bits";
import { canAccess, useMe, useStore, useVisibleCases } from "@/lib/store";
import { useUI } from "@/lib/ui-store";
import { can, canReadConversation } from "@/lib/access";
import { conversationUnread } from "@/lib/messaging";
import { CaseFormDialog } from "./case-form-dialog";
import { InvoiceDialog } from "./invoice-dialog";
import { ClientDialog } from "./client-dialog";
import { useOnboardingInbox } from "@/lib/use-onboarding-inbox";
import { FloatingMessenger, useOfficeUnread, usePropertyUnread } from "./messenger";
import { cn } from "@/lib/utils";
declare const __HIDE_TASK_BOARD__: boolean;

const navigation = [
  { to: "/task-board",label:"Task Board",icon:CalendarDays,key:"task-board",group:"Workspace" },
  {
    to: "/dashboard",
    label: "Overview",
    icon: LayoutDashboard,
    key: "dashboard",
    group: "Workspace",
  },
  { to: "/cases", label: "Case files", icon: FolderOpen, key: "cases", group: "Workspace" },
  { to: "/clients", label: "Customers", icon: Users, key: "clients", group: "Workspace" },
  { to: "/calendar", label: "Calendar", icon: CalendarDays, key: "calendar", group: "Workspace" },
  { to: "/documents", label: "File Manager", icon: FileText, key: "documents", group: "Workspace" },
  { to: "/email", label: "Email", icon: Mail, key: "email", group: "Workspace" },
  { to: "/invoices", label: "Invoices", icon: Receipt, key: "invoices", group: "Workspace" },
  {
    to: "/communications",
    label: "Messages",
    icon: MessagesSquare,
    key: "communications",
    group: "Workspace",
  },
  { to: "/manage-onboarding", label: "Manage Onboarding", icon: ShieldCheck, key: "manage-onboarding", group: "Workspace" },
  {
    to: "/manage-connect",
    label: "Manage Connect",
    icon: ShieldCheck,
    key: "manage-connect",
    group: "Workspace",
  },
  {
    to: "/workspaces",
    label: "Workspaces",
    icon: FolderOpen,
    key: "workspaces",
    group: "Workspace",
  },
  {
    to: "/reports",
    label: "Reports & insights",
    icon: BarChart3,
    key: "reports",
    group: "Management",
  },
  {
    to: "/company-documents",
    label: "Company documents",
    icon: FileText,
    key: "company-documents",
    group: "Management",
  },
  { to: "/signing-requests", label: "Signing requests", icon: FilePenLine, key: "signing-requests", group: "Workspace" },
  { to: "/document-studio", label: "Document Studio", icon: FilePenLine, key: "document-studio", group: "Management" },
  { to: "/users", label: "People & access", icon: UserCog, key: "users", group: "Management" },
  {
    to: "/permissions",
    label: "Permissions",
    icon: UserCog,
    key: "permissions",
    group: "Management",
  },
  { to: "/security", label: "Security", icon: ShieldCheck, key: "security", group: "Management" },
  { to: "/settings", label: "Settings", icon: Settings, key: "settings", group: "Management" },
] as const;
const roles = {
  owner: "Workspace owner",
  manager: "Manager",
  staff: "Team member",
  customer: "Customer portal",
};
function availableNavigation(me: ReturnType<typeof useMe>) {
  const hideTaskBoard = typeof __HIDE_TASK_BOARD__ !== "undefined" && __HIDE_TASK_BOARD__;
  return navigation.filter(
    (item) =>
      (!hideTaskBoard || item.key !== "task-board") &&
      (item.key === "signing-requests" ? !!me : item.key === "document-studio" ? can(me, "document_studio.manage") : item.key === "security" ? (me?.role === "manager" || me?.role === "owner" && (!me.roleProfile || me.roleProfile === "super_admin")) : canAccess(me, item.key)) &&
      (item.key !== "users" || can(me, "users.manage")) &&
      (item.key !== "permissions" || can(me, "permissions.manage")),
  );
}
function TopNavigation({ onboardingPending }: { onboardingPending: number }) {
  const me = useMe(),
    s = useStore();
  const path = useRouterState({ select: (state) => state.location.pathname });
  const officeUnread=useOfficeUnread(),propertyUnread=usePropertyUnread();
  if (!me) return null;
  const allowed = availableNavigation(me);
  const primaryKeys = me.role === "crew" ? ["task-board"] : ["dashboard", "cases", "calendar", "documents", "invoices"];
  const active = (item: (typeof navigation)[number]) =>
    path === item.to || path.startsWith(item.to + "/");
  const unread = s.conversations
    .filter((c) => canReadConversation(me, c, s.users, s.cases))
    .reduce((n, c) => n + conversationUnread(c, me.id, s.chatRead ?? {}), (me.role==="crew"?officeUnread:0)+propertyUnread);
  function link(item: (typeof navigation)[number], menu = false) {
    const body = (
      <>
        <item.icon className="size-4 shrink-0" />
        <span>{me?.role === "crew" && item.key === "task-board" ? "My work" : item.label}</span>
        {item.key === "manage-onboarding" && onboardingPending > 0 && <span className="layout-top-count" aria-label={`${onboardingPending} onboarding submissions awaiting review`}>{onboardingPending}</span>}
        {item.key === "communications" && unread > 0 && (
          <span className="layout-top-count">{unread}</span>
        )}
      </>
    );
    const element = (
      <Link
        key={item.to}
        to={item.to}
        search={
          item.to === "/communications"
            ? { person: undefined }
            : item.to === "/invoices"
              ? { caseId: undefined }
              : undefined
        }
        aria-current={active(item) ? "page" : undefined}
        className={
          menu
            ? cn(
                "flex w-full items-center gap-2",
                active(item) && "bg-accent text-accent-foreground",
              )
            : "layout-top-link"
        }
      >
        {body}
      </Link>
    );
    return menu ? (
      <DropdownMenuItem asChild key={item.to}>
        {element}
      </DropdownMenuItem>
    ) : (
      element
    );
  }
  return (
    <nav className="layout-top-navigation" aria-label="Top navigation">
      {allowed.filter((item) => primaryKeys.includes(item.key)).map((item) => link(item))}
      {["Workspace", "Management"].map((group) => {
        const items = allowed.filter(
          (item) => item.group === group && !primaryKeys.includes(item.key),
        );
        if (!items.length) return null;
        const groupLabel = me.role === "customer" && group === "Workspace" ? "My account" : group;
        return (
          <DropdownMenu key={group}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className={cn("layout-top-menu", items.some(active) && "is-active")}
              >
                {group === "Workspace" ? "More" : group}
                {group === "Workspace" &&
                  items.some((item) => item.key === "communications") &&
                  unread > 0 && <span className="layout-top-count">{unread}</span>}
                {items.some((item) => item.key === "manage-onboarding") && onboardingPending > 0 && <span className="layout-top-count" aria-label={`${onboardingPending} onboarding submissions awaiting review`}>{onboardingPending}</span>}
                <ChevronDown className="size-3" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-60">
              <DropdownMenuLabel>{groupLabel}</DropdownMenuLabel>
              {items.map((item) => link(item, true))}
            </DropdownMenuContent>
          </DropdownMenu>
        );
      })}
    </nav>
  );
}
function Sidebar({ collapsed, onNavigate, onAppearance, onboardingPending }: {
  onboardingPending: number;
  collapsed: boolean;
  onNavigate?: () => void;
  onAppearance: () => void;
}) {
  const s = useStore(),
    me = useMe(),
    path = useRouterState({ select: (s) => s.location.pathname }),
    navigate = useNavigate();
  const [reportsOpen, setReportsOpen] = useState(path.startsWith("/reports"));
  const section = useRouterState({ select: (state) => reportSection((state.location.search as Record<string, unknown> | undefined)?.["section"]) });
  useEffect(() => { if (path.startsWith("/reports")) setReportsOpen(true); }, [path]);
  const officeUnread=useOfficeUnread(),propertyUnread=usePropertyUnread();
  if (!me) return null;
  const unread = s.conversations
    .filter((c) => canReadConversation(me, c, s.users, s.cases))
    .reduce((n, c) => n + conversationUnread(c, me.id, s.chatRead ?? {}), (me.role==="crew"?officeUnread:0)+propertyUnread);
  return (
    <div className="workspace-sidebar">
      <div className={cn("sidebar-brand", collapsed && "is-collapsed")}>
        <Logo compact={collapsed} />
      </div>
      {!collapsed && (
        <div className="sidebar-workspace">
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Building2 className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold">
              {me.role === "customer" ? "Customer portal" : me.role === "crew" ? "Crew workspace" : "relmm workspace"}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">{roleLabel(me)}</p>
          </div>
        </div>
      )}
      <nav className="sidebar-nav" aria-label="Main navigation">
        {["Workspace", "Management"].map((group) => {
          const items = availableNavigation(me).filter((n) => n.group === group);
          return (
            items.length > 0 && (
              <div key={group} className="mb-5">
                {!collapsed && <p className="sidebar-section-label">{me.role === "customer" && group === "Workspace" ? "My account" : group}</p>}
                {items.map((n) => {
                  if (n.key === "users" && !can(me, "users.manage")) return null;
                  if (n.key === "permissions" && !can(me, "permissions.manage")) return null;
                  const active = path === n.to || path.startsWith(n.to + "/");
                  if (n.key === "reports" && !collapsed) return (
                    <div key={n.to}>
                      <button type="button" className={cn("sidebar-link relative w-full", active && "is-active")}
                        aria-expanded={reportsOpen} onClick={() => setReportsOpen(!reportsOpen)}>
                        <span className="nav-color-icon" data-nav="reports"><BarChart3 className="size-[18px]" /></span>
                        <span className="flex-1 truncate text-left">{n.label}</span>
                        {reportsOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                      </button>
                      {reportsOpen && <div className="ml-5 border-l border-sidebar-border pl-3">
                        {reportSections.map(([id, label]) => <Link key={id} to="/reports" search={{ section: id }}
                          onClick={onNavigate} aria-current={active && section === id ? "page" : undefined}
                          className={cn("block rounded-lg px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground",
                            active && section === id && "bg-primary/10 text-primary")}>{label}</Link>)}
                      </div>}
                    </div>
                  );
                  return (
                    <Link
                      key={n.to}
                      to={n.to}
                      search={
                        n.to === "/communications"
                          ? { person: undefined }
                          : n.to === "/invoices"
                            ? { caseId: undefined }
                            : undefined
                      }
                      onClick={onNavigate}
                      title={n.key === "manage-onboarding" && onboardingPending > 0 ? `${n.label}: ${onboardingPending} awaiting review` : n.label}
                      aria-label={n.key === "manage-onboarding" && onboardingPending > 0 ? `${n.label}: ${onboardingPending} awaiting review` : n.label}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "sidebar-link relative",
                        active && "is-active",
                        collapsed && "is-collapsed",
                      )}
                    >
                      <span className="nav-color-icon" data-nav={n.key}>
                        <n.icon className="size-[18px] shrink-0" />
                      </span>
                      {collapsed && n.key === "communications" && unread > 0 && (
                        <span
                          className="absolute right-0 top-1 flex size-4 items-center justify-center rounded-full bg-primary text-[9px] text-primary-foreground"
                          aria-label={`${unread} unread messages`}
                        >
                          {unread > 9 ? "9+" : unread}
                        </span>
                      )}
                      {collapsed && n.key === "manage-onboarding" && onboardingPending > 0 && <span className="absolute right-0 top-1 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] text-primary-foreground">{onboardingPending > 9 ? "9+" : onboardingPending}</span>}
                      {!collapsed && (
                        <>
                          <span className="flex-1 truncate">{me.role === "crew" && n.key === "task-board" ? "My work" : n.label}</span>
                          {n.key === "communications" && unread > 0 && (
                            <span className="sidebar-count">{unread}</span>
                          )}
                          {n.key === "manage-onboarding" && onboardingPending > 0 && <span className="sidebar-count">{onboardingPending}</span>}
                          {active && n.key !== "communications" && !(n.key === "manage-onboarding" && onboardingPending > 0) && (
                            <span className="size-1.5 rounded-full bg-primary" />
                          )}
                        </>
                      )}
                    </Link>
                  );
                })}
              </div>
            )
          );
        })}
      </nav>
      {!collapsed && me?.role !== "crew" && (
        <div className="sidebar-note">
          <div className="mb-2 flex items-center gap-2 text-primary">
            <MessagesSquare className="size-4" />
            <span className="text-xs font-semibold">
              {me.role === "customer" ? "Your case team" : "A connected workspace"}
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            {me.role === "customer"
              ? "Your case details and conversations are easy to reach."
              : "Your case team is always within reach."}
          </p>
          <button
            onClick={() => {
              useUI.getState().openChat();
              onNavigate?.();
            }}
            className="mt-3 flex items-center gap-2 text-xs font-semibold text-primary"
          >
            Open messages <ArrowUpRight className="size-3.5" />
          </button>
        </div>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn("sidebar-profile", collapsed && "justify-center")}
          aria-label="Account menu"
        >
          <ProfileAvatar id={me.id} name={me.name} version={me.avatarVersion} className="size-9" />
          {!collapsed && (
            <>
              <div className="min-w-0 flex-1 text-left">
                <p className="truncate text-xs font-semibold">{me.name}</p>
                <p className="mt-0.5 truncate text-[10px] text-muted-foreground">{me.email}</p>
              </div>
              <ChevronDown className="size-3.5 text-muted-foreground" />
            </>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" className="w-64">
          <DropdownMenuLabel>{roleLabel(me)}</DropdownMenuLabel>
          <DropdownMenuItem onSelect={onAppearance}><Palette /> Appearance</DropdownMenuItem>
          {(canAccess(me, "settings") || me.role==="crew") && (
            <DropdownMenuItem onClick={() => navigate({ to: "/settings" })}>
              <Settings />
              Settings
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={async () => {
              await s.logout();
              navigate({ to: "/" });
            }}
          >
            <LogOut />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
export function AppShell({ children }: { children: ReactNode }) {
  const { layout, userId } = useLayoutPreference();
  const [sidebarOverride, setSidebarOverride] = useState<boolean | null>(null);
  const collapsed = sidebarOverride ?? layout === "compact";
  const setCollapsed = (value: boolean) => setSidebarOverride(value);
  useEffect(() => setSidebarOverride(null), [layout, userId]);
  useEffect(() => {
    const reset = (event: Event) => {
      if ((event as CustomEvent).detail === userId) setSidebarOverride(null);
    };
    window.addEventListener("legalflow-layout-applied", reset);
    return () => window.removeEventListener("legalflow-layout-applied", reset);
  }, [userId]);
  const [mobileOpen, setMobileOpen] = useState(false),
    [searchOpen, setSearchOpen] = useState(false),
    [appearanceOpen, setAppearanceOpen] = useState(false);
  function openAppearance() {
    setMobileOpen(false);
    setAppearanceOpen(true);
  }
  const s = useStore(),
    me = useMe(),
    navigate = useNavigate(),
    ui = useUI(),
    cases = useVisibleCases();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const section = navigation.find((n) => path === n.to || path.startsWith(n.to + "/"));
  const { pending: onboardingPending } = useOnboardingInbox(me);
  const notifications = s.notifications;
  const unreadNotifications = notifications.filter((n) => !n.read).length;
  const clients = s.clients.filter((c) =>
    me?.role === "owner"
      ? true
      : me?.role === "customer"
        ? c.id === me.clientId
        : cases.some((x) => x.clientId === c.id),
  );
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, []);
  useEffect(() => {
    ui.setChatOpen(false);
    ui.selectChat("");
  }, [me?.id]);
  if (!me) return null;
  return (
    <>
      {" "}
      <FileUploadWorker />
      <Dialog open={appearanceOpen} onOpenChange={setAppearanceOpen}>
        <DialogContent aria-describedby={undefined} className="max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-3xl gap-0 overflow-y-auto p-0 sm:max-w-3xl">
          <DialogTitle className="px-5 pt-5 pr-12">Appearance</DialogTitle>
          {appearanceOpen && <div key={me.id}><ThemePicker /><LayoutPicker /></div>}
        </DialogContent>
      </Dialog>
      <div className="workspace-app" data-layout={layout}>
        <aside
          hidden={layout === "top"}
          className={cn("desktop-sidebar", collapsed && "is-collapsed")}
        >
          <Sidebar onboardingPending={onboardingPending} collapsed={collapsed} onAppearance={openAppearance} />
        </aside>
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="workspace-mobile-nav w-[280px] border-0 p-0" aria-describedby={undefined}>
            <SheetTitle className="sr-only">Navigation menu</SheetTitle>
            <Sidebar onboardingPending={onboardingPending} collapsed={false} onNavigate={() => setMobileOpen(false)} onAppearance={openAppearance} />
          </SheetContent>
        </Sheet>
        <div className="min-w-0 flex-1">
          <header className="workspace-topbar">
            <div className="flex min-w-0 items-center gap-3">
              <Button
                className="md:hidden"
                variant="ghost"
                size="icon"
                aria-label="Open navigation"
                onClick={() => setMobileOpen(true)}
              >
                <Menu />
              </Button>
              {layout !== "top" && (
                <Button
                  className="hidden md:inline-flex"
                  variant="ghost"
                  size="icon"
                  aria-label="Toggle sidebar"
                  onClick={() => setCollapsed(!collapsed)}
                >
                  {collapsed ? <PanelLeft /> : <PanelLeftClose />}
                </Button>
              )}
              {layout === "top" && (
                <div className="top-layout-brand">
                  <Logo />
                </div>
              )}
              <span className="mobile-section-title">{section?.label ?? "Overview"}</span>
              <div className="layout-breadcrumb hidden items-center gap-2 text-xs sm:flex">
                <span className="text-muted-foreground">{me.role === "customer" ? "Customer portal" : "relmm"}</span>
                <ChevronRight className="size-3 text-muted-foreground/60" />
                <span className="font-semibold">{section?.label ?? "Overview"}</span>
              </div>
            </div>
            <div className="ml-auto flex items-center gap-2 sm:gap-3">
              <ThemeToggle />
              <button
                className="topbar-search"
                onClick={() => setSearchOpen(true)}
                aria-label={me.role === "customer" ? "Search cases and messages" : "Search workspace"}
              >
                <Search className="size-4" />
                <span className="hidden lg:inline">Search anything…</span>
                <kbd className="hidden rounded border bg-card px-1.5 py-0.5 text-[9px] lg:inline">
                  Ctrl K
                </kbd>
              </button>

              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Notifications, ${unreadNotifications} unread`}
                    className="relative"
                  >
                    <Bell className="size-[18px]" />
                    {unreadNotifications > 0 && (
                      <span aria-hidden="true" className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-5 text-white ring-2 ring-background">
                        {unreadNotifications > 99 ? "99+" : unreadNotifications}
                      </span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-80 p-0">
                  <div className="flex items-center justify-between border-b p-4">
                    <h2 className="text-sm font-semibold">Notifications</h2>
                    <button className="text-xs text-primary" onClick={s.markAllRead}>
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {notifications.slice(0, 8).map((n) => (
                      <button
                        key={n.id}
                        className="flex w-full gap-3 border-b p-4 text-left text-xs leading-relaxed hover:bg-muted"
                        onClick={() => {
                          s.markRead(n.id);
                          if (n.kind === "file-review" && n.link) {
                            const p = new URL(n.link, window.location.origin).searchParams;
                            navigate({
                              to: "/documents",
                              search: {
                                caseId: p.get("caseId") || undefined,
                                collectionId: p.get("collectionId") || undefined,
                                approval: "pending",
                              },
                            });
                          } else if (n.link) {
                            const target = new URL(n.link, window.location.origin);
                            if (target.origin === window.location.origin) window.location.assign(target.pathname + target.search + target.hash);
                          }
                        }}
                      >
                        <span
                          className={cn(
                            "mt-1 size-1.5 shrink-0 rounded-full",
                            n.read ? "bg-border" : "bg-primary",
                          )}
                        />
                        <span>
                          {n.text}
                          <span className="mt-1 block text-[10px] text-muted-foreground">
                            {new Date(n.at).toLocaleString()}
                          </span>
                        </span>
                      </button>
                    ))}
                    {!notifications.length && (
                      <p className="px-5 py-10 text-center text-sm text-muted-foreground">
                        You're all caught up.
                      </p>
                    )}
                  </div>
                </PopoverContent>
              </Popover>
              <div className="hidden h-6 border-l sm:block" />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    className="flex items-center gap-2 rounded-full p-1"
                    aria-label="Profile menu"
                  >
                    <ProfileAvatar id={me.id} name={me.name} version={me.avatarVersion} className="size-8" />
                    <ChevronDown className="hidden size-3 text-muted-foreground sm:block" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60">
                  <DropdownMenuLabel>
                    {me.name}
                    <p className="mt-1 text-xs font-normal text-muted-foreground">{me.email}</p>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {me.role === "crew" && (
                    <DropdownMenuItem onSelect={openAppearance}><Palette /> Appearance</DropdownMenuItem>
                  )}
                  {(canAccess(me, "settings") || me.role==="crew") && (
                    <DropdownMenuItem onClick={() => navigate({ to: "/settings" })}>
                      <Settings />
                      Settings
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => ui.openChat()}>
                    <MessagesSquare />
                    Messages
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={async () => {
                      await s.logout();
                      navigate({ to: "/" });
                    }}
                  >
                    <LogOut />
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              {me.role !== "customer" && me.role !== "crew" && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="sm" className="ml-1">
                      <Plus />
                      <span className="hidden sm:inline">Create new</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      disabled={!can(me, "cases.create")}
                      onClick={() => ui.openCase()}
                    >
                      <FolderOpen />
                      Case file (modal)
                    </DropdownMenuItem>
                    {can(me, "cases.create") && (
                      <DropdownMenuItem onClick={() => navigate({ to: "/cases/new" })}>
                        <FolderOpen />
                        Case file (full page)
                      </DropdownMenuItem>
                    )}
                    {me.role === "owner" && (
                      <DropdownMenuItem onClick={() => ui.openClient()}>
                        <Users />
                        Customer
                      </DropdownMenuItem>
                    )}
                    {can(me, "invoices.create") && (
                      <DropdownMenuItem onClick={() => ui.openInvoice()}>
                        <Receipt />
                        Invoice
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onClick={() => navigate({ to: "/calendar" })}>
                      <CalendarDays />
                      Calendar event
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </header>
          {layout === "top" && <TopNavigation onboardingPending={onboardingPending} />}
          {s.connectionError && (
            <div
              role="alert"
              className="border-b border-destructive/20 bg-destructive/10 p-3 text-center text-sm text-destructive"
            >
              {s.connectionError}{" "}
              <button className="underline" onClick={() => s.refresh()}>
                Retry
              </button>
            </div>
          )}
          <main className="app-main">
            <div className="workspace-content">{children}</div>
            <footer className="workspace-footer">
              <span>
                relmm <span className="mx-2 text-border">/</span> Built around your cases.
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-primary/60" />
                {me.role === "customer" ? "Customer portal" : "Your workspace"}
              </span>
            </footer>
          </main>
        </div>
        <CommandDialog open={searchOpen} onOpenChange={setSearchOpen}>
          <CommandInput placeholder="Search cases, customers or tenants…" />
          <CommandList>
            <CommandEmpty>No matching records.</CommandEmpty>
            <CommandGroup heading="Case files">
              {cases.slice(0, 40).map((c) => (
                <CommandItem
                  key={c.id}
                  value={`${c.number} ${c.ref} ${c.residentName} ${c.title}`}
                  onSelect={() => {
                    setSearchOpen(false);
                    navigate({ to: "/cases/$id", params: { id: c.id } });
                  }}
                >
                  <FolderOpen />
                  {c.number} · {c.residentName}
                </CommandItem>
              ))}
            </CommandGroup>
            {me.role !== "customer" && me.role !== "crew" && (
              <CommandGroup heading="Customers">
                {clients.map((c) => (
                  <CommandItem
                    key={c.id}
                    value={`${c.name} ${c.company}`}
                    onSelect={() => {
                      setSearchOpen(false);
                      navigate({ to: "/clients/$id", params: { id: c.id } });
                    }}
                  >
                    <Users />
                    {c.name} · {c.company}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </CommandDialog>
        <CaseFormDialog />
        <InvoiceDialog />
        <ClientDialog />
        {me.role !== "crew" && (!me.roleProfile || can(me, "chat.use")) && <FloatingMessenger key={me.id} />}
      </div>
    </>
  );
}
