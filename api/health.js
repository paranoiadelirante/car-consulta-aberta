import { datasetHash } from '../lib/core.js';
export default (req,res)=>res.status(200).json({ok:true,servico:'car-consulta-aberta',hash_dataset:datasetHash});
