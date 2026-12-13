import { buscar, dataset } from '../lib/core.js';
export default (req,res)=>{
  const {q='',status='',minArea,maxArea}=req.query||{};
  const lista=buscar({q,status,minArea:minArea?Number(minArea):null,maxArea:maxArea?Number(maxArea):null});
  res.status(200).json({fonte:dataset.meta,total:lista.length,imoveis:lista});
};
