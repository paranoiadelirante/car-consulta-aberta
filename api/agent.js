export default (req,res)=>{
  const host=req.headers['x-forwarded-host']||req.headers.host||'localhost';
  const proto=req.headers['x-forwarded-proto']||'https';
  const b=`${proto}://${host}`;
  res.setHeader('Access-Control-Allow-Origin','*');
  res.status(200).json({
    nome:'CAR Consulta Aberta',descricao:'Consulta pontual, em linguagem simples e auditável, sobre dados públicos do Cadastro Ambiental Rural (SICAR). Somente leitura; sem dados pessoais de proprietários.',
    endpoints:[
      {metodo:'GET',url:`${b}/api/imoveis?q=&status=AT|PE|SU|CA&minArea=&maxArea=`,descricao:'Busca imóveis do recorte com filtros'},
      {metodo:'GET',url:`${b}/api/imovel?cod=`,descricao:'Ficha do imóvel em linguagem simples + sinais de consistência'},
      {metodo:'GET',url:`${b}/api/pergunta?q=&cod=`,descricao:'Agente determinístico em PT; resposta cita consulta, fonte e hash'},
      {metodo:'GET',url:`${b}/api/resumo`,descricao:'Resumo do recorte'},
      {metodo:'GET',url:`${b}/api/export?format=csv|geojson`,descricao:'Exporta só o recorte filtrado'},
      {metodo:'GET',url:`${b}/api/ao-vivo?cod=`,descricao:'Tenta consultar o WFS oficial do SICAR em tempo real pelo código do imóvel'},
    ],
    seguranca:'Sem autenticação neste MVP; somente dados públicos; nenhum dado pessoal; sinais são indicativos de triagem, não julgamento de regularidade.',
  });
};
