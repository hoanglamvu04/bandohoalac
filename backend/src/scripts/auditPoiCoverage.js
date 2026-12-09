import {pool} from '../database/pool.js';
import {getPoiCoverageAudit} from '../services/poiCoverage.service.js';
try{console.log(JSON.stringify(await getPoiCoverageAudit(),null,2));}
catch(error){console.error('POI audit failed:',String(error?.code||'AUDIT_FAILED'));process.exitCode=1;}
finally{await pool.end();}
