import Menu from "@/components/admin/Menu";
import { exigirSuperadmin } from "@/lib/admin";

export default async function LayoutLogado({ children }: { children: React.ReactNode }) {
  const { email } = await exigirSuperadmin();
  return (
    <>
      <Menu email={email} />
      <main>{children}</main>
    </>
  );
}
