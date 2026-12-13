import { porCodigo, ficha } from '../lib/core.js';
export default (req,res)=>{
  const i=porCodigo((req.query||{}).cod||'');
  if(!i) return res.status(404).json({erro:'Imóvel não encontrado neste recorte. O código pode existir no SICAR oficial — aqui só consta o recorte carregado.'});
  res.status(200).json(ficha(i));
};
