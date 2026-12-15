-- Dados de exemplo (bar fictício). Só para desenvolvimento local.
insert into public.estabelecimentos
  (id, slug, nome, slogan, instagram, whatsapp, link_avaliacao, meta_fidelidade, premio, cardapio)
values (
  '00000000-0000-0000-0000-000000000001',
  'boteco-ventania',
  'Boteco Ventania',
  'Chope gelado e petisco de verdade desde 1998.',
  'botecoventania',
  '5511999999999',
  'https://search.google.com/local/writereview?placeid=COLOQUE_O_PLACE_ID',
  10,
  'um chope 300 ml por nossa conta',
  '[
    {"cat":"Petiscos","itens":[["Bolinho de bacalhau","6 unidades",38],["Torresmo de rolo","Com limão e molho da casa",34],["Pastel de queijo","8 unidades",29],["Batata frita","Porção grande",27]]},
    {"cat":"Pratos","itens":[["Picanha na chapa","Arroz, farofa e vinagrete · serve 2",119],["Parmegiana de frango","Arroz e fritas",58],["Feijoada","Só aos sábados",62]]},
    {"cat":"Chope","itens":[["Chope pilsen","300 ml",12],["Chope pilsen","500 ml",18],["Chope escuro","300 ml",14]]},
    {"cat":"Sem álcool","itens":[["Refrigerante","Lata",7],["Suco natural","Laranja, limão ou abacaxi",11],["Água","Com ou sem gás",5]]}
  ]'::jsonb
);

-- UIDs inventados. Troque pelo UID real de cada tag.
insert into public.tags (estabelecimento_id, tipo, mesa_numero, uid, codigo_curto) values
  ('00000000-0000-0000-0000-000000000001', 'balcao', null, '04A1B2C3D4E5F0', 'balcao01'),
  ('00000000-0000-0000-0000-000000000001', 'mesa',   1,    '04A1B2C3D4E5F1', 'mesa0001'),
  ('00000000-0000-0000-0000-000000000001', 'mesa',   7,    '04A1B2C3D4E5F7', 'mesa0007');

-- Garçom de exemplo (PIN 1234) com o chaveiro G01.
insert into public.garcons (id, estabelecimento_id, nome, pin_hash) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000001', 'João',
   '0011223344556677:a60d332f19a402796d53de5e12c360dc6811d4d3da1637ab28c53ebcf49cb5c3');
insert into public.tags (estabelecimento_id, tipo, rotulo, garcom_id) values
  ('00000000-0000-0000-0000-000000000001', 'carimbo', 'G01', '00000000-0000-0000-0000-0000000000a1');
