// Consulta em tempo real ao GeoServer público oficial do SICAR (WFS).
// Camada consulta_publica/iru filtrável por cod_imovel. Sem dados pessoais.
export default async (req,res)=>{
  const cod=((req.query||{}).cod||'').trim();
  if(!cod) return res.status(400).json({erro:'Informe ?cod= com o código do imóvel (formato UF-IBGE-HASH).'});
  const url='https://geoserver.car.gov.br/geoserver/consulta_publica/ows?service=WFS&version=2.0.0&request=GetFeature&typeNames=consulta_publica:iru&outputFormat=application/json&count=1&cql_filter='+encodeURIComponent(`cod_imovel='${cod.replace(/'/g,'')}'`);
  try{
    const r=await fetch(url,{signal:AbortSignal.timeout(20000),headers:{'User-Agent':'car-consulta-aberta-mvp (dados publicos SICAR)'}});
    const texto=await r.text();
    let dados=null; try{dados=JSON.parse(texto);}catch{}
    if(!r.ok||!dados) return res.status(502).json({erro:'O serviço oficial do SICAR não respondeu como esperado agora.',status_oficial:r.status,fonte:'geoserver.car.gov.br (WFS público oficial)'});
    const f=(dados.features||[])[0];
    if(!f) return res.status(404).json({erro:'Código não encontrado na camada pública oficial consultada.',fonte:'geoserver.car.gov.br (WFS público oficial)'});
    const p={...f.properties};
    for(const k of Object.keys(p)) if(/cpf|nome|propriet|possuidor/i.test(k)) delete p[k]; // nunca expor dado pessoal, mesmo se vier
    res.status(200).json({fonte:'SICAR — GeoServer público oficial (consulta_publica/iru), consultado em tempo real',consultado_em:new Date().toISOString(),propriedades:p,geometria_tipo:f.geometry?f.geometry.type:null});
  }catch(e){
    res.status(502).json({erro:'Não foi possível alcançar o serviço oficial do SICAR neste momento. Tente de novo mais tarde; o recorte de demonstração continua disponível.',detalhe:String(e&&e.message||e),fonte:'geoserver.car.gov.br (WFS público oficial)'});
  }
};
