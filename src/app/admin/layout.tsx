import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { CreditCard, Globe, LogOut } from "lucide-react";
import { logout } from "@/app/login/actions";
import { adminContext } from "@/features/admin/access";
import { isPosHost, SITE_HOST } from "@/lib/hosts";
import { LocationSelect, Nav, type NavGroup } from "@/features/admin/nav";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const ctx = await adminContext();
  const website = isPosHost((await headers()).get("host") ?? "") ? `https://${SITE_HOST}/` : "/";
  const owner: NavGroup["items"] = [
    { href: "/admin/locations", label: "Locations", icon: "locations" },
    { href: "/admin/team", label: "Logins", icon: "team" },
    { href: "/admin/settings", label: "Tax and receipts", icon: "settings" },
    { href: "/admin/import", label: "Import data", icon: "import" },
  ];
  const financials: NavGroup["items"] = [{ href: "/admin/financials", label: "Financials", icon: "financials" }];
  const groups: NavGroup[] = [
    {
      label: "Studio",
      items: [
        { href: "/admin", label: "Overview", icon: "overview" },
        { href: "/admin/bookings", label: "Bookings", icon: "bookings" },
        { href: "/admin/customers", label: "Customers", icon: "customers" },
      ],
    },
    {
      label: "Money",
      items: [
        ...(ctx.isOwner ? financials : []),
        { href: "/admin/sales", label: "Sales", icon: "sales" },
        { href: "/admin/shifts", label: "Shifts", icon: "shifts" },
      ],
    },
    {
      label: "Set up",
      items: [
        { href: "/admin/services", label: "Services", icon: "services" },
        { href: "/admin/products", label: "Products", icon: "products" },
        { href: "/admin/staff", label: "Staff", icon: "staff" },
        ...(ctx.isOwner ? owner : []),
      ],
    },
  ];
  return (
    <div className="min-h-dvh bg-paper text-ink lg:flex">
      <aside className="border-b border-line bg-surface p-4 pb-2 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-60 lg:shrink-0 lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-r lg:pb-4 print:hidden">
        <div className="mb-3 flex items-center justify-between gap-3 lg:mb-5 lg:block">
          <Link href="/admin" className="flex items-center gap-2.5 px-1 font-semibold">
            <span aria-hidden className="grid size-8 place-items-center rounded-xl bg-straw font-bold">M</span> Mugiwara
          </Link>
          <div className="w-44 lg:mt-5 lg:w-full">
            {ctx.allowed.length > 1 ? (
              <LocationSelect options={ctx.allowed.map((l) => ({ id: l.id, name: l.name }))} value={ctx.selected?.id ?? "all"} />
            ) : (
              <p className="text-right text-sm text-ink-soft lg:px-3 lg:text-left">{ctx.allowed[0]?.name ?? "No location yet"}</p>
            )}
          </div>
        </div>
        <Nav groups={groups} />
        <div className="mt-2 flex items-center gap-4 border-t border-line pt-2 text-sm text-ink-soft lg:mt-auto lg:block lg:space-y-1 lg:pt-3">
          <Link href="/pos" prefetch={false} className="flex min-h-9 items-center gap-2.5 rounded-xl font-medium text-ink hover:bg-ink/5 lg:px-3"><CreditCard className="size-[18px]" strokeWidth={1.75} aria-hidden />Open POS</Link>
          <Link href={website} prefetch={false} className="flex min-h-9 items-center gap-2.5 rounded-xl hover:bg-ink/5 hover:text-ink lg:px-3"><Globe className="size-[18px]" strokeWidth={1.75} aria-hidden />Website</Link>
          <form action={logout} className="ml-auto lg:ml-0"><button className="flex min-h-9 w-full items-center gap-2.5 rounded-xl hover:bg-ink/5 hover:text-ink lg:px-3"><LogOut className="size-[18px]" strokeWidth={1.75} aria-hidden />Sign out<span className="sr-only"> {ctx.session.name}</span></button></form>
        </div>
      </aside>
      <main className="mx-auto min-w-0 max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
