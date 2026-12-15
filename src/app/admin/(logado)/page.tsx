import Link from "next/link";
import { exigirSuperadmin } from "@/lib/admin";
import { quando } from "@/lib/formato";
import { db } from "@/lib/supabase";

type Resumo = {
  id: string;
  slug: string;
  nome: string;
  ativo: boolean;
  clientes: number;
  carimbos_30d: number;
  acessos: number;
  ultimo_toque: string | null;
};

export default async function Restaurantes() {
  await exigirSuperadmin();
  const { data, error } = await db().rpc("admin_resumo");
  if (error) throw error;
  const lista = data as Resumo[];

  return (
    <>
      <h2>Restaurantes</h2>
      <p className="linha">
        <Link className="acao principal" href="/admin/novo">
          Novo restaurante
        </Link>
        <span className="suave">
          {lista.length} {lista.length === 1 ? "restaurante" : "restaurantes"}
        </span>
      </p>
      <div className="caixa rolagem">
        {lista.length === 0 ? (
          <p className="suave">Nenhum restaurante ainda.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Restaurante</th>
                <th>Situação</th>
                <th className="num">Clientes</th>
                <th className="num">Carimbos (30 dias)</th>
                <th className="num">Acessos</th>
                <th>Último toque</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link href={`/admin/r/${r.slug}`}>
                      <b>{r.nome}</b>
                    </Link>
                    <br />
                    <span className="suave">/e/{r.slug}</span>
                  </td>
                  <td>{r.ativo ? "No ar" : "Desativado"}</td>
                  <td className="num">{r.clientes}</td>
                  <td className="num">{r.carimbos_30d}</td>
                  <td className="num">{r.acessos}</td>
                  <td>{quando(r.ultimo_toque) || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
