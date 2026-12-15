import NovoRestaurante from "@/components/admin/NovoRestaurante";
import { exigirSuperadmin } from "@/lib/admin";

export default async function Novo() {
  await exigirSuperadmin();
  return <NovoRestaurante />;
}
