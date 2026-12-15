import Menu from "@/components/painel/Menu";
import { exigirEstabelecimento } from "@/lib/auth";

export default async function LayoutLogado({ children }: { children: React.ReactNode }) {
  const { banco } = await exigirEstabelecimento();
  const { data, error } = await banco.from("estabelecimentos").select("nome, slug").single();
  if (error) throw error;

  return (
    <>
      <Menu nome={data.nome} slug={data.slug} />
      <main>{children}</main>
    </>
  );
}
