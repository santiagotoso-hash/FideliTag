import { voltarAoAdmin } from "@/app/admin/actions";
import Menu from "@/components/painel/Menu";
import { exigirEstabelecimento } from "@/lib/auth";
import { db } from "@/lib/supabase";

export default async function LayoutLogado({ children }: { children: React.ReactNode }) {
  const { banco, userId, estabelecimentoId } = await exigirEstabelecimento();
  const { data, error } = await banco.from("estabelecimentos").select("nome, slug").single();
  if (error) throw error;
  // Superadmin visitando o painel (o dono nunca tem registro aqui).
  const { data: visita } = await db().from("admin_visitas").select("user_id").eq("user_id", userId).eq("estabelecimento_id", estabelecimentoId).maybeSingle();

  return (
    <>
      {visita && (
        <form className="visita" action={voltarAoAdmin}>
          <span>Você está no painel de {data.nome} como superadmin: tudo o que mudar vale para o restaurante.</span>
          <button>Voltar ao admin</button>
        </form>
      )}
      <Menu nome={data.nome} slug={data.slug} />
      <main>{children}</main>
    </>
  );
}
