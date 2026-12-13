import { buscar, exportarCSV, exportarGeoJSON } from '../lib/core.js';
export default (req,res)=>{
  const {format='csv',q='',status=''}=req.query||{};
  const lista=buscar({q,status});
  if(format==='geojson'){res.setHeader('Content-Type','application/geo+json');return res.status(200).send(JSON.stringify(exportarGeoJSON(lista),null,2));}
  res.setHeader('Content-Type','text/csv; charset=utf-8');
  res.status(200).send(exportarCSV(lista));
};
