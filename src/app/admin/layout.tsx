import type { Metadata } from "next";
import Link from "next/link";
import { logout } from "@/app/login/actions";
import { adminContext } from "@/features/admin/access";
import { LocationSelect, Nav, type NavGroup } from "@/features/admin/nav";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const ctx = await adminContext();
  const groups: NavGroup[] = [
    { label: "Studio", items: [{ href: "/admin", label: "Overview" }, { href: "/admin/bookings", label: "Bookings" }, { href: "/admin/customers", label: "Customers" }] },
    { label: "Money", items: [...(ctx.isOwner ? [{ href: "/admin/financials", label: "Financials" }] : []), { href: "/admin/sales", label: "Sales" }, { href: "/admin/shifts", label: "Shifts" }] },
    { label: "Set up", items: [{ href: "/admin/services", label: "Services" }, { href: "/admin/products", label: "Products" }, { href: "/admin/staff", label: "Staff" }, ...(ctx.isOwner ? [{ href: "/admin/locations", label: "Locations" }, { href: "/admin/team", label: "Logins" }, { href: "/admin/settings", label: "Tax and receipts" }, { href: "/admin/import", label: "Import data" }] : [])] },
  ];
  return (
    <div className="min-h-dvh bg-paper text-ink lg:flex">
      <aside className="bg-ink p-4 text-white lg:sticky lg:top-0 lg:h-dvh lg:w-60 lg:shrink-0 lg:overflow-y-auto print:hidden">
        <div className="mb-4 flex items-center justify-between gap-3 lg:block">
          <Link href="/admin" className="font-semibold">Mugiwara Admin</Link>
          <div className="w-44 text-ink lg:mt-4 lg:w-full">
            {ctx.allowed.length > 1 ? (
              <LocationSelect options={ctx.allowed.map((l) => ({ id: l.id, name: l.name }))} value={ctx.selected?.id ?? "all"} />
            ) : (
              <p className="text-sm text-white/85">{ctx.allowed[0]?.name ?? "No location yet"}</p>
            )}
          </div>
        </div>
        <Nav groups={groups} />
        <div className="mt-4 flex gap-4 border-t border-white/20 pt-4 text-sm lg:block lg:space-y-2 lg:px-3">
          <Link href="/pos" className="block text-white/85 hover:text-white">Open POS</Link>
          <Link href="/" className="block text-white/85 hover:text-white">View website</Link>
          <form action={logout} className="ml-auto lg:ml-0"><button className="text-left text-white/65 hover:text-white">Sign out {ctx.session.name}</button></form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
