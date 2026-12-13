import { perguntar } from '../lib/core.js';
export default (req,res)=>{
  const q=(req.query||{}).q||(req.body&&req.body.q)||'';
  const cod=(req.query||{}).cod||(req.body&&req.body.cod)||null;
  if(!q) return res.status(400).json({erro:'Informe a pergunta em ?q='});
  res.status(200).json({pergunta:q,...perguntar(q,cod),respondido_em:new Date().toISOString()});
};
