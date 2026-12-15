import Administradores from "@/components/admin/Administradores";
import { emailsDe, exigirSuperadmin } from "@/lib/admin";
import { db } from "@/lib/supabase";

export default async function PaginaAdministradores() {
  const { userId } = await exigirSuperadmin();
  const { data, error } = await db().from("superadmins").select("user_id").order("criado_em");
  if (error) throw error;
  const emails = await emailsDe(data.map((a) => a.user_id));
  return (
    <Administradores
      admins={data.map((a) => ({ id: a.user_id, eu: a.user_id === userId, ...emails.get(a.user_id)! }))}
    />
  );
}
