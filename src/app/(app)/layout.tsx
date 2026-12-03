import { requireSession, canAdmin } from "@/lib/auth";
import { Sidebar } from "@/components/sidebar";
import { logout } from "../(auth)/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSession();
  const groups = [
    ...[{
      title: "My School",
      icon: "/icons/my-school.svg",
      items: [
        { href: "/school", label: "Dashboard" },
        { href: "/school/students", label: "Students" },
        { href: "/school/enquiries", label: "Admissions" },
        { href: "/school/attendance", label: "Attendance" },
        { href: "/school/fees", label: "Fees" },
        { href: "/school/exams", label: "Exams & results" },
        { href: "/school/circulars", label: "Circulars" },
        ...(canAdmin(s.role) ? [{ href: "/school/setup", label: "School setup" }] : []),
      ],
    }],
    {
      title: "Settings",
      items: [
        { href: "/settings/profile", label: "Your profile" },
        { href: "/settings/team", label: "Team" },
        ...(canAdmin(s.role) ? [{ href: "/settings/activity", label: "Activity log" }] : []),
      ],
    },
  ];
  return (
    <div className="min-h-full lg:flex">
      <Sidebar groups={groups} orgName={s.org.name} userName={s.user.name} role={s.role} logoutAction={logout} />
      <main className="min-w-0 flex-1 px-4 py-7 sm:px-8 lg:px-10 lg:py-10">
        <div className="mx-auto max-w-[1200px]">{children}</div>
      </main>
    </div>
  );
}
